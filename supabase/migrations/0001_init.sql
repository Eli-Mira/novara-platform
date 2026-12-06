-- Novara core schema (Supabase / PostgreSQL 15+)
-- Scores are derived from an append-only ledger. No trigger removes a student
-- for a low score, and every manual point change carries a written reason.

create extension if not exists "pgcrypto";

create type public.user_role as enum ('admin', 'lead', 'member');
create type public.task_status as enum ('todo', 'in_progress', 'review', 'done', 'blocked');
create type public.task_priority as enum ('low', 'medium', 'high', 'urgent');
create type public.recurrence as enum ('none', 'daily', 'weekly', 'monthly');
create type public.idea_status as enum ('new', 'exploring', 'planned', 'parked');
create type public.sprint_status as enum ('upcoming', 'live', 'review', 'closed');
create type public.review_confidence as enum ('low', 'medium', 'high');
create type public.announcement_tier as enum ('info', 'action', 'celebration');
create type public.mentorship_status as enum ('proposed', 'active', 'done');
create type public.score_action as enum (
  'task_completed', 'task_reopened', 'kudos', 'check_in',
  'score_adjustment', 'retro_action', 'roadmap_milestone', 'sprint_review'
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  invite_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
  owner_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '' check (char_length(full_name) <= 80),
  role public.user_role not null default 'member',
  team_id uuid references public.teams(id) on delete set null,
  major text,
  headline text check (char_length(headline) <= 160),
  skills text[] not null default '{}',
  goals text check (char_length(goals) <= 800),
  avatar_url text,
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_team_idx on public.profiles (team_id);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  description text not null default '',
  owner_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, 'member'), '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

create or replace function public.join_team(code text)
returns public.profiles language plpgsql security definer set search_path = public as $$
declare target public.teams; me public.profiles;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  select * into target from public.teams where invite_code = upper(btrim(code));
  if not found then raise exception 'That invite code is not active.'; end if;
  select * into me from public.profiles where id = auth.uid();
  if me.team_id is not null and me.team_id <> target.id and me.role <> 'admin' then
    raise exception 'Ask a lead before joining another team.';
  end if;
  update public.profiles set team_id = target.id where id = auth.uid() returning * into me;
  return me;
end;
$$;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  description text not null default '' check (char_length(description) <= 1200),
  status public.task_status not null default 'todo',
  priority public.task_priority not null default 'medium',
  assignee_id uuid references public.profiles(id) on delete set null,
  created_by uuid not null references public.profiles(id) on delete cascade,
  due_date date,
  tags text[] not null default '{}' check (array_length(tags, 1) is null or array_length(tags, 1) <= 8),
  recurrence public.recurrence not null default 'none',
  evidence text check (evidence is null or char_length(evidence) <= 600),
  recurrence_parent uuid references public.tasks(id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_team_status_idx on public.tasks (team_id, status);
create index tasks_assignee_idx on public.tasks (assignee_id, status);
create index tasks_due_idx on public.tasks (due_date) where status <> 'done';
create trigger tasks_touch before update on public.tasks
  for each row execute function public.touch_updated_at();

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create table public.ideas (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete set null,
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 4 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  category text not null default 'General',
  major text not null default 'All majors',
  skills text[] not null default '{}',
  status public.idea_status not null default 'new',
  vote_count integer not null default 0 check (vote_count >= 0),
  created_at timestamptz not null default now()
);
create index ideas_votes_idx on public.ideas (vote_count desc);

create table public.idea_votes (
  idea_id uuid not null references public.ideas(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (idea_id, user_id)
);

create table public.sprints (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 3 and 120),
  theme text not null check (char_length(btrim(theme)) between 3 and 240),
  start_at date not null,
  end_at date not null,
  status public.sprint_status not null default 'upcoming',
  join_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  run_mode boolean not null default false,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (end_at >= start_at)
);

create table public.sprint_submissions (
  id uuid primary key default gen_random_uuid(),
  sprint_id uuid not null references public.sprints(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  summary text not null check (char_length(btrim(summary)) between 20 and 600),
  evidence text not null check (char_length(btrim(evidence)) between 3 and 600),
  demo_url text check (demo_url is null or demo_url ~ '^https?://'),
  created_at timestamptz not null default now()
);

create table public.sprint_reviews (
  submission_id uuid primary key references public.sprint_submissions(id) on delete cascade,
  total integer not null check (total between 0 and 100),
  confidence public.review_confidence not null default 'medium',
  lines jsonb not null default '[]'::jsonb,
  strengths text[] not null default '{}',
  focus_next text[] not null default '{}',
  reviewed_by uuid not null references public.profiles(id) on delete cascade,
  published_at timestamptz not null default now()
);

create table public.roadmaps (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  track text not null,
  goal text not null default '',
  created_at timestamptz not null default now(),
  unique (owner_id, track)
);

create table public.roadmap_steps (
  id uuid primary key default gen_random_uuid(),
  roadmap_id uuid not null references public.roadmaps(id) on delete cascade,
  title text not null,
  hours numeric(4, 1) not null default 2 check (hours > 0 and hours <= 40),
  resource text,
  done boolean not null default false,
  completed_at timestamptz,
  position integer not null default 0
);

create table public.retros (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  sprint_id uuid references public.sprints(id) on delete set null,
  keep text not null check (char_length(btrim(keep)) between 3 and 600),
  drop text not null check (char_length(btrim(drop)) between 3 and 600),
  try text not null check (char_length(btrim(try)) between 3 and 600),
  created_at timestamptz not null default now()
);

create table public.retro_actions (
  id uuid primary key default gen_random_uuid(),
  retro_id uuid not null references public.retros(id) on delete cascade,
  text text not null,
  owner_id uuid references public.profiles(id) on delete set null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.mentorship_notes (
  id uuid primary key default gen_random_uuid(),
  mentor_id uuid not null references public.profiles(id) on delete cascade,
  mentee_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 3 and 1000),
  status public.mentorship_status not null default 'proposed',
  created_at timestamptz not null default now(),
  check (mentor_id <> mentee_id)
);

create table public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  summary text not null,
  skills text[] not null default '{}',
  link text check (link is null or link ~ '^https?://'),
  source_sprint_id uuid references public.sprints(id) on delete set null,
  approved_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null default '',
  kind text not null default 'system' check (kind in ('review', 'score', 'support', 'system')),
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 140),
  body text not null default '',
  tier public.announcement_tier not null default 'info',
  created_at timestamptz not null default now()
);

create table public.score_events (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  subject_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action public.score_action not null,
  delta integer not null check (delta between -100 and 100),
  reason text not null check (char_length(btrim(reason)) >= 5),
  task_id uuid references public.tasks(id) on delete set null,
  created_at timestamptz not null default now()
);
create index score_events_subject_idx on public.score_events (subject_id, created_at desc);

create table public.kudos (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  giver_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  message text not null default '',
  created_at timestamptz not null default now(),
  check (giver_id <> receiver_id)
);

create or replace function public.current_role() returns public.user_role
language sql stable security definer set search_path = public
as $$ select role from public.profiles where id = auth.uid(); $$;

create or replace function public.current_team() returns uuid
language sql stable security definer set search_path = public
as $$ select team_id from public.profiles where id = auth.uid(); $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false); $$;

create or replace function public.is_lead() returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce((select role in ('lead', 'admin') from public.profiles where id = auth.uid()), false); $$;

create or replace function public.enforce_task_transitions()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' and old.status is distinct from 'done' then
    if not public.is_lead() then
      raise exception 'A lead reviews work before it is marked done.';
    end if;
    if new.assignee_id = auth.uid() then
 raise exception 'Another lead or admin must approve this work.';
 end if;
 end if;
 if new.assignee_id is not null and new.assignee_id <> old.assignee_id and not public.is_lead() then
    raise exception 'Only a lead can reassign work.';
  end if;
  if new.team_id <> old.team_id or new.project_id <> old.project_id or new.created_by <> old.created_by then
    raise exception 'Team, project, and creator are immutable on a task.';
  end if;
  if new.status = 'done' and old.status is distinct from 'done' then new.completed_at := coalesce(new.completed_at, now()); end if;
  if new.status <> 'done' then new.completed_at := null; end if;
  return new;
end;
$$;

create trigger tasks_transition before update on public.tasks
  for each row execute function public.enforce_task_transitions();

create or replace function public.task_points(p public.task_priority, has_evidence boolean, on_time boolean)
returns integer language sql immutable as $$
  select case p when 'urgent' then 20 when 'high' then 15 when 'medium' then 10 else 5 end
    + case when has_evidence then 3 else 0 end
    + case when on_time then 5 else 0 end
 + 3;
$$;

create or replace function public.log_task_completion()
returns trigger language plpgsql security definer set search_path = public as $$
declare granted integer;
begin
  if new.status = 'done' and old.status is distinct from 'done' and new.assignee_id is not null then
    if exists (select 1 from public.score_events where task_id = new.id and action = 'task_completed' and delta > 0) then
      insert into public.score_events (team_id, subject_id, actor_id, action, delta, reason, task_id)
      values (new.team_id, new.assignee_id, auth.uid(), 'task_completed', 0,
        'Re-completed after review · no duplicate points', new.id);
    else
      granted := public.task_points(new.priority, new.evidence is not null, new.due_date is null or new.due_date >= current_date);
      insert into public.score_events (team_id, subject_id, actor_id, action, delta, reason, task_id)
      values (new.team_id, new.assignee_id, auth.uid(), 'task_completed', granted,
        'Task approved · ' || new.title || ' · base + evidence + timeliness', new.id);
      insert into public.notifications (user_id, title, body, kind)
      values (new.assignee_id, 'Task approved: +' || granted || ' points', new.title, 'score');
    end if;
  end if;
  if new.status <> 'done' and old.status = 'done' and new.assignee_id is not null then
    insert into public.score_events (team_id, subject_id, actor_id, action, delta, reason, task_id)
    values (new.team_id, new.assignee_id, auth.uid(), 'task_reopened', 0,
      'Reopened · prior points remain in the ledger', new.id);
  end if;
  return new;
end;
$$;

create trigger tasks_score after update on public.tasks
  for each row execute function public.log_task_completion();

create or replace function public.spawn_recurring_task()
returns trigger language plpgsql security definer set search_path = public as $$
declare next_due date;
begin
  if new.status = 'done' and old.status is distinct from 'done' and new.recurrence <> 'none' then
    next_due := case new.recurrence
      when 'daily' then coalesce(new.due_date, current_date) + 1
      when 'weekly' then coalesce(new.due_date, current_date) + 7
      else (date_trunc('month', coalesce(new.due_date, current_date)) + interval '1 month'
        + (least(extract(day from coalesce(new.due_date, current_date))::int,
          extract(day from (date_trunc('month', coalesce(new.due_date, current_date)) + interval '2 month' - interval '1 day'))::int) - 1) * interval '1 day')::date
    end;
    insert into public.tasks (project_id, team_id, title, description, status, priority, assignee_id, created_by, due_date, tags, recurrence, recurrence_parent)
    values (new.project_id, new.team_id, new.title, new.description, 'todo', new.priority, new.assignee_id, new.created_by, next_due, new.tags, new.recurrence, new.id);
  end if;
  return new;
end;
$$;

create trigger tasks_recurrence after update on public.tasks
  for each row execute function public.spawn_recurring_task();

create or replace function public.protect_score_events()
returns trigger language plpgsql as $$
begin
  raise exception 'The score ledger is append-only. Add a new audited event instead.';
end;
$$;

create trigger score_events_immutable before update or delete on public.score_events
  for each row execute function public.protect_score_events();

create or replace function public.adjust_score(target uuid, points integer, note text)
returns public.score_events language plpgsql security definer set search_path = public as $$
declare created public.score_events;
begin
  if not public.is_admin() then raise exception 'Only an admin can adjust a score.'; end if;
  if char_length(btrim(coalesce(note, ''))) < 5 then raise exception 'Write a reason for the adjustment.'; end if;
  if points = 0 or points > 100 or points < -100 then raise exception 'Use a non-zero adjustment within 100 points.'; end if;
  insert into public.score_events (team_id, subject_id, actor_id, action, delta, reason)
  select p.team_id, p.id, auth.uid(), 'score_adjustment', points, btrim(note)
  from public.profiles p where p.id = target and p.team_id = public.current_team()
  returning * into created;
  if created.id is null then raise exception 'Member not found in your workspace.'; end if;
  insert into public.notifications (user_id, title, body, kind)
  values (target, 'Score adjustment: ' || points || ' points', btrim(note), 'support');
  return created;
end;
$$;

create or replace function public.sync_idea_votes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.ideas set vote_count = (select count(*) from public.idea_votes where idea_id = coalesce(new.idea_id, old.idea_id))
  where id = coalesce(new.idea_id, old.idea_id);
  return coalesce(new, old);
end;
$$;

create trigger idea_votes_sync after insert or delete on public.idea_votes
  for each row execute function public.sync_idea_votes();

alter table public.teams enable row level security;
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.task_comments enable row level security;
alter table public.ideas enable row level security;
alter table public.idea_votes enable row level security;
alter table public.sprints enable row level security;
alter table public.sprint_submissions enable row level security;
alter table public.sprint_reviews enable row level security;
alter table public.roadmaps enable row level security;
alter table public.roadmap_steps enable row level security;
alter table public.retros enable row level security;
alter table public.retro_actions enable row level security;
alter table public.mentorship_notes enable row level security;
alter table public.portfolio_items enable row level security;
alter table public.notifications enable row level security;
alter table public.announcements enable row level security;
alter table public.score_events enable row level security;
alter table public.kudos enable row level security;

create policy "teams read own" on public.teams for select to authenticated
  using (id = public.current_team() or public.is_admin());
create policy "teams create" on public.teams for insert to authenticated
  with check (owner_id = auth.uid());
create policy "teams update lead" on public.teams for update to authenticated
  using (id = public.current_team() and public.is_lead()) with check (id = public.current_team());

create policy "profiles read team" on public.profiles for select to authenticated
  using (id = auth.uid() or team_id = public.current_team() or public.is_admin());
create policy "profiles update self" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles admin update" on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "projects read team" on public.projects for select to authenticated
  using (team_id = public.current_team() or public.is_admin());
create policy "projects write lead" on public.projects for insert to authenticated
  with check (team_id = public.current_team() and public.is_lead());

create policy "tasks read team" on public.tasks for select to authenticated
  using (team_id = public.current_team() or public.is_admin());
create policy "tasks create" on public.tasks for insert to authenticated
  with check (team_id = public.current_team() and created_by = auth.uid() and status <> 'done');
create policy "tasks update own or lead" on public.tasks for update to authenticated
  using (team_id = public.current_team() and (public.is_lead() or created_by = auth.uid() or assignee_id = auth.uid()))
  with check (team_id = public.current_team());
create policy "tasks delete lead" on public.tasks for delete to authenticated
  using (team_id = public.current_team() and public.is_lead());

create policy "comments read team" on public.task_comments for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id and (t.team_id = public.current_team() or public.is_admin())));
create policy "comments write team" on public.task_comments for insert to authenticated
  with check (author_id = auth.uid() and exists (select 1 from public.tasks t where t.id = task_id and t.team_id = public.current_team()));

-- Ideas are readable across the platform: discovery is open to every major.
revoke update on public.profiles from authenticated;
grant update (full_name, major, headline, skills, goals, avatar_url, onboarded) on public.profiles to authenticated;
revoke update on public.ideas from authenticated;
grant update (title, body, category, major, skills, status) on public.ideas to authenticated;
revoke insert on public.ideas from authenticated;
grant insert (project_id, author_id, title, body, category, major, skills, status) on public.ideas to authenticated;

create policy "ideas read all" on public.ideas for select to authenticated using (true);
create policy "ideas insert" on public.ideas for insert to authenticated with check (author_id = auth.uid());
create policy "ideas update own" on public.ideas for update to authenticated using (author_id = auth.uid() or public.is_admin());
create policy "ideas delete own" on public.ideas for delete to authenticated using (author_id = auth.uid() or public.is_admin());
create policy "votes read all" on public.idea_votes for select to authenticated using (true);
create policy "votes insert own" on public.idea_votes for insert to authenticated with check (user_id = auth.uid());
create policy "votes delete own" on public.idea_votes for delete to authenticated using (user_id = auth.uid());

create policy "sprints read team" on public.sprints for select to authenticated
  using (team_id = public.current_team() or public.is_admin());
create policy "sprints lead write" on public.sprints for insert to authenticated
  with check (team_id = public.current_team() and public.is_lead());
create policy "sprints lead update" on public.sprints for update to authenticated
  using (team_id = public.current_team() and public.is_lead());

create policy "submissions read team" on public.sprint_submissions for select to authenticated
  using (exists (select 1 from public.sprints s where s.id = sprint_id and (s.team_id = public.current_team() or public.is_admin())));
create policy "submissions insert own" on public.sprint_submissions for insert to authenticated
  with check (author_id = auth.uid() and exists (select 1 from public.sprints s where s.id = sprint_id and s.team_id = public.current_team()));

create policy "reviews read team" on public.sprint_reviews for select to authenticated
  using (exists (select 1 from public.sprint_submissions sub join public.sprints s on s.id = sub.sprint_id
    where sub.id = submission_id and s.team_id = public.current_team()));
create policy "reviews lead write" on public.sprint_reviews for insert to authenticated
  with check (public.is_lead() and reviewed_by = auth.uid()
    and exists (select 1 from public.sprint_submissions sub join public.sprints s on s.id = sub.sprint_id
      where sub.id = submission_id and s.team_id = public.current_team()));
create policy "reviews lead update" on public.sprint_reviews for update to authenticated
  using (public.is_lead() and exists (select 1 from public.sprint_submissions sub join public.sprints s on s.id = sub.sprint_id
    where sub.id = submission_id and s.team_id = public.current_team()))
  with check (public.is_lead() and exists (select 1 from public.sprint_submissions sub join public.sprints s on s.id = sub.sprint_id
    where sub.id = submission_id and s.team_id = public.current_team()));

create policy "roadmaps own" on public.roadmaps for all to authenticated
  using (owner_id = auth.uid() or public.is_admin()) with check (owner_id = auth.uid());
create policy "roadmap steps own" on public.roadmap_steps for all to authenticated
  using (exists (select 1 from public.roadmaps r where r.id = roadmap_id and (r.owner_id = auth.uid() or public.is_admin())))
  with check (exists (select 1 from public.roadmaps r where r.id = roadmap_id and r.owner_id = auth.uid()));

create policy "retros read team" on public.retros for select to authenticated
  using (team_id = public.current_team() or public.is_admin());
create policy "retros write own" on public.retros for insert to authenticated
  with check (author_id = auth.uid() and team_id = public.current_team());
create policy "retro actions read team" on public.retro_actions for select to authenticated
  using (exists (select 1 from public.retros r where r.id = retro_id and r.team_id = public.current_team()));
create policy "retro actions write team" on public.retro_actions for insert to authenticated
  with check (exists (select 1 from public.retros r where r.id = retro_id and r.team_id = public.current_team()));
create policy "retro actions update" on public.retro_actions for update to authenticated
  using (exists (select 1 from public.retros r where r.id = retro_id and r.team_id = public.current_team()));

create policy "mentorship participants" on public.mentorship_notes for select to authenticated
  using (mentor_id = auth.uid() or mentee_id = auth.uid() or public.is_lead());
create policy "mentorship write participants" on public.mentorship_notes for insert to authenticated
  with check ((mentor_id = auth.uid() or mentee_id = auth.uid()) and public.current_team() is not null);
create policy "mentorship update participants" on public.mentorship_notes for update to authenticated
  using (mentor_id = auth.uid() or mentee_id = auth.uid() or public.is_lead());

create policy "portfolio own and team" on public.portfolio_items for select to authenticated
  using (owner_id = auth.uid() or exists (select 1 from public.profiles p where p.id = owner_id and p.team_id = public.current_team()));
create policy "portfolio insert own" on public.portfolio_items for insert to authenticated with check (owner_id = auth.uid());
create policy "portfolio update own" on public.portfolio_items for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "notifications own" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "notifications mark own" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "announcements read team" on public.announcements for select to authenticated
  using (team_id = public.current_team() or public.is_admin());
create policy "announcements lead post" on public.announcements for insert to authenticated
  with check (team_id = public.current_team() and public.is_lead() and author_id = auth.uid());

create policy "score ledger read team" on public.score_events for select to authenticated
  using (team_id = public.current_team() or public.is_admin());

create policy "kudos read team" on public.kudos for select to authenticated using (team_id = public.current_team());
create policy "kudos give team" on public.kudos for insert to authenticated
  with check (giver_id = auth.uid() and team_id = public.current_team());

insert into storage.buckets (id, name, public) values ('evidence', 'evidence', false)
on conflict (id) do nothing;
create policy "evidence read team" on storage.objects for select to authenticated
  using (bucket_id = 'evidence' and (storage.foldername(name))[1] = public.current_team()::text);
create policy "evidence write team" on storage.objects for insert to authenticated
  with check (bucket_id = 'evidence' and (storage.foldername(name))[1] = public.current_team()::text);

alter publication supabase_realtime add table public.tasks;
alter publication supabase_realtime add table public.ideas;
alter publication supabase_realtime add table public.notifications;
alter publication supabase_realtime add table public.retros;
