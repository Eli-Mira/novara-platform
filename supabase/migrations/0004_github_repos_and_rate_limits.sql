-- Novara Migration 0004: Live GitHub Repo Submissions, Auto-Sync, & Fair 3-Tier Rate Limiting
-- Security invariants:
-- 1. rate_limit_buckets has RLS enabled with ZERO client policies (service-role / RPC only).
-- 2. consume_rate_limit uses row-level locking (FOR UPDATE) to prevent TOCTOU burst bypass.
-- 3. Fair shared-WiFi model: strict per-user bucket + generous salted-IP-hash burst cushion + signed device cookie bucket.
-- 4. Anti-farming idempotency: re-judging the same commit SHA never awards duplicate leaderboard points.

alter type public.score_action add value if not exists 'repo_judged';

create table if not exists public.github_repo_submissions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  repo_full_name text not null check (repo_full_name ~ '^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?/[a-zA-Z0-9._-]{1,100}$'),
  repo_name text not null,
  html_url text not null check (html_url ~ '^https://github\.com/'),
  homepage text check (homepage is null or homepage ~ '^https?://'),
  description text not null default '',
  language text not null default 'Multi',
  stars integer not null default 0 check (stars >= 0),
  forks integer not null default 0 check (forks >= 0),
  topics text[] not null default '{}',
  pushed_at timestamptz not null default now(),
  last_synced_at timestamptz not null default now(),
  latest_commit_sha text,
  judged_commit_sha text,
  has_pending_update boolean not null default false,
  verdict jsonb not null default '{}'::jsonb,
  points_awarded integer not null default 0 check (points_awarded between 0 and 45),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, repo_full_name)
);

create index if not exists github_repo_submissions_owner_idx
  on public.github_repo_submissions (owner_id, pushed_at desc);

create trigger github_repo_submissions_touch before update on public.github_repo_submissions
  for each row execute function public.touch_updated_at();

alter table public.github_repo_submissions enable row level security;

-- Publicly readable across authenticated network so student profiles & leaderboard show verified repo proof
drop policy if exists "repo submissions read all" on public.github_repo_submissions;
create policy "repo submissions read all" on public.github_repo_submissions
  for select to authenticated
  using (true);

-- Direct client writes are blocked; submissions & scores must go through verified server Edge Function / RPC
revoke insert, update, delete on public.github_repo_submissions from authenticated;

-- Per-user webhook secrets (service-role only, never readable by other students)
create table if not exists public.github_webhook_secrets (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  secret text not null check (char_length(secret) >= 24),
  updated_at timestamptz not null default now()
);
alter table public.github_webhook_secrets enable row level security;
revoke all on public.github_webhook_secrets from anon, authenticated;

-- Atomic rate-limit bucket table (salted hashes only — never stores raw IP addresses or MAC addresses)
create table if not exists public.rate_limit_buckets (
  bucket_key text primary key,
  window_start timestamptz not null default now(),
  hit_count integer not null default 1 check (hit_count >= 0),
  updated_at timestamptz not null default now()
);

alter table public.rate_limit_buckets enable row level security;
revoke all on public.rate_limit_buckets from anon, authenticated;

-- Atomic TOCTOU-safe rate-limit check using SELECT ... FOR UPDATE
create or replace function public.consume_rate_limit(
  p_bucket_key text,
  p_max_hits integer,
  p_window_seconds integer
)
returns table (allowed boolean, remaining integer, retry_after_seconds integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_row public.rate_limit_buckets;
  v_elapsed integer;
begin
  if p_max_hits < 1 or p_window_seconds < 1 then
    raise exception 'Invalid rate-limit window parameters.';
  end if;

  insert into public.rate_limit_buckets (bucket_key, window_start, hit_count, updated_at)
  values (p_bucket_key, v_now, 0, v_now)
  on conflict (bucket_key) do nothing;

  select * into v_row
  from public.rate_limit_buckets
  where bucket_key = p_bucket_key
  for update;

  v_elapsed := extract(epoch from (v_now - v_row.window_start))::integer;

  if v_elapsed >= p_window_seconds then
    update public.rate_limit_buckets
    set window_start = v_now, hit_count = 1, updated_at = v_now
    where bucket_key = p_bucket_key;
    return query select true, greatest(0, p_max_hits - 1), 0;
    return;
  end if;

  if v_row.hit_count >= p_max_hits then
    return query select false, 0, greatest(1, p_window_seconds - v_elapsed);
    return;
  end if;

  update public.rate_limit_buckets
  set hit_count = v_row.hit_count + 1, updated_at = v_now
  where bucket_key = p_bucket_key;

  return query select true, greatest(0, p_max_hits - (v_row.hit_count + 1)), 0;
end;
$$;

revoke execute on function public.consume_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;

-- Anti-farming atomic repo score upsert (service-role Edge Judge only)
create or replace function public.record_judged_repo(
  p_owner_id uuid,
  p_repo_full_name text,
  p_repo_name text,
  p_html_url text,
  p_homepage text,
  p_description text,
  p_language text,
  p_stars integer,
  p_forks integer,
  p_topics text[],
  p_pushed_at timestamptz,
  p_commit_sha text,
  p_verdict jsonb,
  p_points integer
)
returns public.github_repo_submissions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.github_repo_submissions;
  v_saved public.github_repo_submissions;
  v_team_id uuid;
  v_clamped integer := greatest(0, least(45, p_points));
  v_delta integer := 0;
begin
  select team_id into v_team_id from public.profiles where id = p_owner_id;

  select * into v_existing
  from public.github_repo_submissions
  where owner_id = p_owner_id and repo_full_name = p_repo_full_name
  for update;

  if found then
    -- Only award positive upgrade delta when a genuinely new commit improves the score
    if v_existing.judged_commit_sha is distinct from p_commit_sha and v_clamped > v_existing.points_awarded then
      v_delta := v_clamped - v_existing.points_awarded;
    end if;

    update public.github_repo_submissions
    set
      homepage = case when coalesce(p_pushed_at, now()) >= v_existing.pushed_at then p_homepage else v_existing.homepage end,
      description = case when coalesce(p_pushed_at, now()) >= v_existing.pushed_at then coalesce(p_description, '') else v_existing.description end,
      language = coalesce(p_language, v_existing.language),
      stars = greatest(0, coalesce(p_stars, v_existing.stars)),
      forks = greatest(0, coalesce(p_forks, v_existing.forks)),
      topics = coalesce(p_topics, v_existing.topics),
      pushed_at = greatest(v_existing.pushed_at, coalesce(p_pushed_at, v_existing.pushed_at)),
      last_synced_at = now(),
      latest_commit_sha = case
        when v_existing.latest_commit_sha is null or coalesce(p_pushed_at, now()) >= v_existing.pushed_at then coalesce(p_commit_sha, v_existing.latest_commit_sha)
        else v_existing.latest_commit_sha
      end,
      judged_commit_sha = coalesce(p_commit_sha, v_existing.judged_commit_sha),
      has_pending_update = (v_existing.pushed_at > coalesce(p_pushed_at, now())),
      verdict = coalesce(p_verdict, '{}'::jsonb),
      points_awarded = greatest(v_existing.points_awarded, v_clamped)
    where id = v_existing.id
    returning * into v_saved;
  else
    v_delta := v_clamped;
    insert into public.github_repo_submissions (
      owner_id, repo_full_name, repo_name, html_url, homepage, description,
      language, stars, forks, topics, pushed_at, last_synced_at,
      latest_commit_sha, judged_commit_sha, has_pending_update, verdict, points_awarded
    )
    values (
      p_owner_id, p_repo_full_name, p_repo_name, p_html_url, p_homepage,
      coalesce(p_description, ''), coalesce(p_language, 'Multi'),
      greatest(0, coalesce(p_stars, 0)), greatest(0, coalesce(p_forks, 0)),
      coalesce(p_topics, '{}'), coalesce(p_pushed_at, now()), now(),
      p_commit_sha, p_commit_sha, false, coalesce(p_verdict, '{}'::jsonb), v_clamped
    )
    returning * into v_saved;
  end if;

  if v_delta > 0 and v_team_id is not null then
    insert into public.score_events (team_id, subject_id, actor_id, action, delta, reason)
    values (
      v_team_id,
      p_owner_id,
      p_owner_id,
      'repo_judged',
      v_delta,
      'GitHub repo verified: ' || p_repo_full_name || ' (' || coalesce(p_commit_sha, 'head') || ')'
    );
  end if;

  return v_saved;
end;
$$;

revoke execute on function public.record_judged_repo(uuid, text, text, text, text, text, text, integer, integer, text[], timestamptz, text, jsonb, integer) from public, anon, authenticated;
grant execute on function public.record_judged_repo(uuid, text, text, text, text, text, text, integer, integer, text[], timestamptz, text, jsonb, integer) to service_role;
