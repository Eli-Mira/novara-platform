-- Novara Migration 0005: Unbiased Multi-Model Review Loop Security & Integrity Fixes
-- Addresses verified Round 1 audit findings:
-- 1. Unifies PostgreSQL task_points() with the exact client multi-factor formula (cap 65, difficulty/effort/uniqueness/GitHub proof)
-- 2. Enforces one hackathon submission per student per sprint (UNIQUE sprint_id, author_id)
-- 3. Prevents infinite roadmap point farming via step-level `awarded` flag + atomic FOR UPDATE RPC

-- 1. Unify multi-factor task scoring formula between PostgreSQL and TypeScript (cap 65)
create or replace function public.task_points_v2(
  p public.task_priority,
  p_difficulty smallint,
  p_effort smallint,
  p_uniqueness smallint,
  has_evidence boolean,
  has_github_proof boolean,
  on_time boolean
)
returns integer language sql immutable as $$
  select least(
    65,
    (case p when 'urgent' then 20 when 'high' then 15 when 'medium' then 10 else 5 end)
    + case when p_difficulty is not null then greatest(0, least(4, p_difficulty - 1)) * 3 else 0 end
    + case when p_effort is not null then greatest(0, least(4, p_effort - 1)) * 2 else 0 end
    + case when p_uniqueness is not null then greatest(0, least(4, p_uniqueness - 1)) * 3 else 0 end
    + case when has_evidence then 3 else 0 end
    + case when has_github_proof then 4 else 0 end
    + case when on_time then 5 else 0 end
    + 3
  );
$$;

create or replace function public.log_task_completion()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  granted integer;
  has_gh boolean;
begin
  if new.status = 'done' and old.status is distinct from 'done' and new.assignee_id is not null then
    if exists (select 1 from public.score_events where task_id = new.id and action = 'task_completed' and delta > 0) then
      insert into public.score_events (team_id, subject_id, actor_id, action, delta, reason, task_id)
      values (
        new.team_id, new.assignee_id, auth.uid(), 'task_completed', 0,
        'Re-completed after review · no duplicate points', new.id
      );
    else
      has_gh := coalesce(new.github_repo_url, '') ~* '^https?://(www\.)?github\.com/';
      granted := public.task_points_v2(
        new.priority,
        new.difficulty,
        new.effort,
        new.uniqueness,
        new.evidence is not null and char_length(btrim(new.evidence)) > 0,
        has_gh,
        new.due_date is null or new.due_date >= current_date
      );
      insert into public.score_events (team_id, subject_id, actor_id, action, delta, reason, task_id)
      values (
        new.team_id, new.assignee_id, auth.uid(), 'task_completed', granted,
        'Task approved · ' || new.title || ' · multi-factor verified (cap 65)', new.id
      );
      insert into public.notifications (user_id, title, body, kind)
      values (new.assignee_id, 'Task approved: +' || granted || ' points', new.title, 'score');
    end if;
  end if;

  if new.status <> 'done' and old.status = 'done' and new.assignee_id is not null then
    insert into public.score_events (team_id, subject_id, actor_id, action, delta, reason, task_id)
    values (
      new.team_id, new.assignee_id, auth.uid(), 'task_reopened', 0,
      'Reopened · prior points remain in the ledger', new.id
    );
  end if;

  return new;
end;
$$;

-- 2. Prevent duplicate hackathon submissions per student per sprint
-- Safely remove any legacy duplicate unreviewed rows before enforcing uniqueness
delete from public.sprint_submissions s
using (
  select id,
         row_number() over (
           partition by sprint_id, author_id
           order by (exists (select 1 from public.sprint_reviews r where r.submission_id = sprint_submissions.id)) desc,
                    created_at asc
         ) as rn
  from public.sprint_submissions
) dup
where s.id = dup.id and dup.rn > 1;

create unique index if not exists sprint_submissions_unique_author_idx
  on public.sprint_submissions (sprint_id, author_id);

-- 3. Prevent infinite roadmap point farming (award +5 once per roadmap step atomically)
alter table public.roadmap_steps
  add column if not exists awarded boolean not null default false;

-- Lock done/awarded/completed_at against direct client PostgREST updates (must go through toggle_roadmap_step RPC)
revoke update on public.roadmap_steps from authenticated;
grant update (title, hours, resource, position) on public.roadmap_steps to authenticated;

create or replace function public.toggle_roadmap_step(p_step_id uuid)
returns public.roadmap_steps
language plpgsql
security definer
set search_path = public
as $$
declare
  v_step public.roadmap_steps;
  v_roadmap public.roadmaps;
  v_team_id uuid;
  v_completing boolean;
  v_should_award boolean;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_step from public.roadmap_steps where id = p_step_id for update;
  if not found then
    raise exception 'Roadmap step not found.';
  end if;

  select * into v_roadmap from public.roadmaps where id = v_step.roadmap_id;
  if not found or v_roadmap.owner_id <> auth.uid() then
    raise exception 'Not authorized to update this roadmap step.';
  end if;

  v_completing := not v_step.done;
  v_should_award := v_completing and not v_step.awarded;

  update public.roadmap_steps
  set
    done = v_completing,
    awarded = v_step.awarded or v_should_award,
    completed_at = case when v_completing then now() else null end
  where id = p_step_id
  returning * into v_step;

  if v_should_award then
    select team_id into v_team_id from public.profiles where id = auth.uid();
    if v_team_id is not null then
      insert into public.score_events (team_id, subject_id, actor_id, action, delta, reason)
      values (
        v_team_id,
        auth.uid(),
        auth.uid(),
        'roadmap_milestone',
        5,
        v_roadmap.track || ' · completed "' || v_step.title || '"'
      );
    end if;
  end if;

  return v_step;
end;
$$;

grant execute on function public.toggle_roadmap_step(uuid) to authenticated;
