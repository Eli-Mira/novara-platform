-- Novara Security Hardening & Anti-Tampering Migration (0003)
-- Enforces:
-- 1. IDOR / BOLA protection (RLS on idea_applications and support_cases, scoped by auth.uid())
-- 2. Mass Assignment defense (column grants + trigger blocking non-admin role/team changes)
-- 3. TOCTOU / Race Condition defense (atomic FOR UPDATE RPCs for votes, kudos, and sprint reviews)
-- 4. Self-review & replay prevention on sprint_reviews and score_events

-- 1. Column-level update whitelist on profiles (adds safe GitHub columns, keeps role/team_id locked)
revoke update on public.profiles from authenticated;
grant update (
  full_name,
  major,
  headline,
  skills,
  goals,
  avatar_url,
  onboarded,
  github_handle,
  github_connected_at,
  github_repos
) on public.profiles to authenticated;

-- Defense-in-depth trigger preventing non-admin role escalation even if privileges change
create or replace function public.protect_profile_privileges()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role then
      raise exception 'Role changes require an administrator.';
    end if;
    if new.id is distinct from old.id then
      raise exception 'Profile identity is immutable.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_privileges on public.profiles;
create trigger profiles_protect_privileges before update on public.profiles
  for each row execute function public.protect_profile_privileges();

-- 2. Enable RLS on idea_applications and support_cases (closes IDOR / BOLA gap)
alter table public.idea_applications enable row level security;
alter table public.support_cases enable row level security;

drop policy if exists "applications read participants" on public.idea_applications;
create policy "applications read participants" on public.idea_applications
  for select to authenticated
  using (
    applicant_id = auth.uid()
    or public.is_lead()
    or exists (select 1 from public.ideas i where i.id = idea_id and i.author_id = auth.uid())
  );

drop policy if exists "applications insert own" on public.idea_applications;
create policy "applications insert own" on public.idea_applications
  for insert to authenticated
  with check (applicant_id = auth.uid() and status = 'pending');

drop policy if exists "applications decide owner or lead" on public.idea_applications;
create policy "applications decide owner or lead" on public.idea_applications
  for update to authenticated
  using (
    public.is_lead()
    or exists (select 1 from public.ideas i where i.id = idea_id and i.author_id = auth.uid())
  )
  with check (
    public.is_lead()
    or exists (select 1 from public.ideas i where i.id = idea_id and i.author_id = auth.uid())
  );

drop policy if exists "support read own or admin" on public.support_cases;
create policy "support read own or admin" on public.support_cases
  for select to authenticated
  using (author_id = auth.uid() or public.is_admin());

drop policy if exists "support insert own" on public.support_cases;
create policy "support insert own" on public.support_cases
  for insert to authenticated
  with check (author_id = auth.uid() and status = 'open' and resolved_by is null);

drop policy if exists "support resolve admin" on public.support_cases;
create policy "support resolve admin" on public.support_cases
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Prevent non-admin users from overriding resolved columns on support_cases
revoke update on public.support_cases from authenticated;
grant update (status, resolution, resolved_by) on public.support_cases to authenticated;

-- 3. Block self-review on sprint_reviews at the RLS boundary
drop policy if exists "reviews lead write" on public.sprint_reviews;
create policy "reviews lead write" on public.sprint_reviews
  for insert to authenticated
  with check (
    public.is_lead()
    and reviewed_by = auth.uid()
    and exists (
      select 1
      from public.sprint_submissions sub
      join public.sprints s on s.id = sub.sprint_id
      where sub.id = submission_id
        and sub.author_id <> auth.uid()
        and s.team_id = public.current_team()
    )
  );

-- 4. Atomic TOCTOU-safe RPC: cast_idea_vote (locks idea row FOR UPDATE)
create or replace function public.cast_idea_vote(p_idea_id uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  -- Lock parent idea row to serialize concurrent vote toggles
  perform 1 from public.ideas where id = p_idea_id for update;
  if not found then
    raise exception 'Idea not found.';
  end if;

  if exists (select 1 from public.idea_votes where idea_id = p_idea_id and user_id = v_uid) then
    delete from public.idea_votes where idea_id = p_idea_id and user_id = v_uid;
  else
    insert into public.idea_votes (idea_id, user_id) values (p_idea_id, v_uid)
    on conflict (idea_id, user_id) do nothing;
  end if;

  select count(*)::int into v_count from public.idea_votes where idea_id = p_idea_id;
  update public.ideas set vote_count = v_count where id = p_idea_id;
  return v_count;
end;
$$;

-- 5. Atomic TOCTOU-safe RPC: give_kudos (locks giver row FOR UPDATE, enforces 4/week cap)
create or replace function public.give_kudos(p_receiver_id uuid, p_message text default '')
returns public.kudos language plpgsql security definer set search_path = public as $$
declare
  v_giver public.profiles;
  v_receiver public.profiles;
  v_recent integer;
  v_created public.kudos;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;
  if p_receiver_id = auth.uid() then
    raise exception 'Cannot give kudos to yourself.';
  end if;

  -- Lock giver profile row to eliminate parallel double-send race conditions
  select * into v_giver from public.profiles where id = auth.uid() for update;
  if not found or v_giver.team_id is null then
    raise exception 'Join a team before sending kudos.';
  end if;

  select * into v_receiver from public.profiles where id = p_receiver_id and team_id = v_giver.team_id;
  if not found then
    raise exception 'Teammate not found in your workspace.';
  end if;

  select count(*)::int into v_recent
  from public.kudos
  where giver_id = v_giver.id and created_at >= now() - interval '7 days';

  if v_recent >= 4 then
    raise exception 'Weekly kudos limit (4) reached.';
  end if;

  insert into public.kudos (team_id, giver_id, receiver_id, message)
  values (v_giver.team_id, v_giver.id, v_receiver.id, left(btrim(coalesce(p_message, '')), 240))
  returning * into v_created;

  insert into public.score_events (team_id, subject_id, actor_id, action, delta, reason)
  values (v_giver.team_id, v_receiver.id, v_giver.id, 'kudos', 2, 'Recognised by a teammate for visible help.');

  insert into public.notifications (user_id, title, body, kind)
  values (v_receiver.id, 'You received kudos +2', v_giver.full_name || ' recognised your help.', 'score');

  return v_created;
end;
$$;

-- 6. Atomic TOCTOU-safe RPC: publish_sprint_review (locks submission row, computes points server-side)
create or replace function public.publish_sprint_review(
  p_submission_id uuid,
  p_total integer,
  p_confidence public.review_confidence,
  p_lines jsonb,
  p_strengths text[],
  p_focus_next text[],
  p_study_notes text[]
)
returns public.sprint_reviews language plpgsql security definer set search_path = public as $$
declare
  v_sub public.sprint_submissions;
  v_sprint public.sprints;
  v_clamped integer;
  v_points integer;
  v_review public.sprint_reviews;
begin
  if auth.uid() is null or not public.is_lead() then
    raise exception 'Only a lead or admin can publish hackathon reviews.';
  end if;

  -- Lock submission row so two concurrent reviewers cannot double-award points
  select * into v_sub from public.sprint_submissions where id = p_submission_id for update;
  if not found then
    raise exception 'Submission not found.';
  end if;
  if v_sub.author_id = auth.uid() then
    raise exception 'Cannot review your own submission.';
  end if;

  select * into v_sprint from public.sprints where id = v_sub.sprint_id;
  if not found or (v_sprint.team_id <> public.current_team() and not public.is_admin()) then
    raise exception 'Submission is outside your workspace.';
  end if;

  if exists (select 1 from public.sprint_reviews where submission_id = p_submission_id) then
    raise exception 'Submission has already been reviewed.';
  end if;

  v_clamped := greatest(0, least(100, p_total));
  v_points := case v_sprint.format
    when 'deep' then least(45, round(v_clamped * 0.45)::int)
    when 'review' then least(30, round(v_clamped * 0.30)::int)
    else least(25, round(v_clamped * 0.25)::int)
  end;

  insert into public.sprint_reviews (
    submission_id, total, confidence, lines, strengths, focus_next, study_notes, points_awarded, reviewed_by
  )
  values (
    p_submission_id,
    v_clamped,
    coalesce(p_confidence, 'medium'),
    coalesce(p_lines, '[]'::jsonb),
    coalesce(p_strengths, '{}'),
    coalesce(p_focus_next, '{}'),
    coalesce(p_study_notes, '{}'),
    v_points,
    auth.uid()
  )
  returning * into v_review;

  insert into public.score_events (team_id, subject_id, actor_id, action, delta, reason)
  values (
    v_sprint.team_id,
    v_sub.author_id,
    auth.uid(),
    'sprint_review',
    v_points,
    v_sprint.name || ' (' || v_sprint.format::text || ') · ' || v_clamped || '/100'
  );

  insert into public.notifications (user_id, title, body, kind)
  values (
    v_sub.author_id,
    'Hackathon review published: +' || v_points || ' pts',
    v_sprint.name || ' · ' || v_clamped || '/100',
    'score'
  );

  return v_review;
end;
$$;

grant execute on function public.cast_idea_vote(uuid) to authenticated;
grant execute on function public.give_kudos(uuid, text) to authenticated;
grant execute on function public.publish_sprint_review(uuid, integer, public.review_confidence, jsonb, text[], text[], text[]) to authenticated;

-- 7. Anti-self-scoring trigger on tasks: neither members nor self-assigned leads/admins
-- can set or modify difficulty/effort/uniqueness on their own tasks.
create or replace function public.protect_task_ratings()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.difficulty is not null or new.effort is not null or new.uniqueness is not null then
      if not public.is_lead() or new.assignee_id = auth.uid() or new.assignee_id is null then
        raise exception 'Task difficulty, effort, and uniqueness can only be set by an independent reviewer.';
      end if;
    end if;
    return new;
  end if;

  if (
    new.difficulty is distinct from old.difficulty
    or new.effort is distinct from old.effort
    or new.uniqueness is distinct from old.uniqueness
  ) then
    if not public.is_lead() or old.assignee_id = auth.uid() or old.status = 'done' then
      raise exception 'Only an independent lead or admin reviewer can rate a task before approval.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists tasks_protect_ratings on public.tasks;
create trigger tasks_protect_ratings before insert or update on public.tasks
  for each row execute function public.protect_task_ratings();
