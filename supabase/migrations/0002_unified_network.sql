-- Novara unified network migration (DDL + Public Leaderboard View)
-- Adds GitHub profile linking, multi-factor task scoring (difficulty/effort/uniqueness),
-- local hackathon formats & session logs, idea applications, and support/score appeals.

create type public.sprint_format as enum ('light', 'deep', 'review');
create type public.application_status as enum ('pending', 'accepted', 'declined');
create type public.support_kind as enum ('help', 'score_appeal');
create type public.support_status as enum ('open', 'in_review', 'resolved');

-- 1. Profiles: student GitHub identity (distinct from creator link)
alter table public.profiles
  add column if not exists github_handle text check (github_handle is null or github_handle ~ '^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$'),
  add column if not exists github_connected_at timestamptz,
  add column if not exists github_repos text[] not null default '{}';

-- 2. Tasks: competitive scoring dimensions & verified GitHub repo proof
alter table public.tasks
  add column if not exists difficulty smallint check (difficulty is null or difficulty between 1 and 5),
  add column if not exists effort smallint check (effort is null or effort between 1 and 5),
  add column if not exists uniqueness smallint check (uniqueness is null or uniqueness between 1 and 5),
  add column if not exists github_repo_url text check (github_repo_url is null or github_repo_url ~ '^https?://(www\.)?github\.com/');

-- 3. Local Hackathons: format, DoD checklist, session log, and awarded points
alter table public.sprints
  add column if not exists format public.sprint_format not null default 'light',
  add column if not exists checklist jsonb not null default '[]'::jsonb;

alter table public.sprint_submissions
  add column if not exists github_url text check (github_url is null or github_url ~ '^https?://(www\.)?github\.com/'),
  add column if not exists outcome text check (outcome is null or char_length(outcome) <= 240),
  add column if not exists lessons text check (lessons is null or char_length(lessons) <= 240),
  add column if not exists next_action text check (next_action is null or char_length(next_action) <= 240),
  add column if not exists difficulty smallint check (difficulty is null or difficulty between 1 and 5),
  add column if not exists effort smallint check (effort is null or effort between 1 and 5),
  add column if not exists uniqueness smallint check (uniqueness is null or uniqueness between 1 and 5);

alter table public.sprint_reviews
  add column if not exists points_awarded integer not null default 0 check (points_awarded between 0 and 45),
  add column if not exists study_notes text[] not null default '{}';

-- 4. Idea Applications (M:N relationship between profiles and ideas)
create table if not exists public.idea_applications (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.ideas(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (char_length(btrim(role)) between 2 and 80),
  note text not null check (char_length(btrim(note)) between 15 and 600),
  status public.application_status not null default 'pending',
  created_at timestamptz not null default now(),
  unique (idea_id, applicant_id)
);
create index if not exists idea_applications_idea_idx on public.idea_applications (idea_id, status);

-- 5. Support & Score Appeals (transparent early-help & dispute resolution)
create table if not exists public.support_cases (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  kind public.support_kind not null default 'score_appeal',
  subject text not null check (char_length(btrim(subject)) between 4 and 140),
  details text not null check (char_length(btrim(details)) between 15 and 1200),
  status public.support_status not null default 'open',
  resolution text,
  resolved_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists support_cases_author_idx on public.support_cases (author_id, status);

-- 6. Public Competitive Leaderboard View (JOIN + GROUP BY + Aggregates)
create or replace view public.public_leaderboard as
select
  p.id as student_id,
  p.full_name,
  p.major,
  t.name as team_name,
  p.github_handle,
  coalesce(sum(se.delta), 0) as total_points,
  count(distinct tk.id) filter (where tk.status = 'done') as shipped_tasks,
  round(avg(tk.difficulty) filter (where tk.status = 'done'), 1) as avg_difficulty,
  round(avg(tk.effort) filter (where tk.status = 'done'), 1) as avg_effort,
  round(avg(tk.uniqueness) filter (where tk.status = 'done'), 1) as avg_uniqueness
from public.profiles p
left join public.teams t on t.id = p.team_id
left join public.score_events se on se.subject_id = p.id
left join public.tasks tk on tk.assignee_id = p.id
group by p.id, p.full_name, p.major, t.name, p.github_handle
order by total_points desc, avg_uniqueness desc nulls last, shipped_tasks desc;
