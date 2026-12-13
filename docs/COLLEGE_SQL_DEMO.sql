-- Novara SQL Showcase (DDL + DML Queries)
-- Covers entities, PK/FK, CHECK/UNIQUE constraints, INSERT, UPDATE, DELETE,
-- SELECT, JOIN, GROUP BY, HAVING, and ORDER BY.

-- 1. DDL reference
-- Full schema migrations live in supabase/migrations/0001_init.sql through 0005_review_loop_fixes.sql.

-- 2. DML: INSERT - add a team and pitch a project idea
INSERT INTO public.teams (name)
VALUES ('Orbit Studio')
RETURNING id, name, invite_code;

INSERT INTO public.ideas (author_id, title, body, category, major, skills)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'Campus Shuttle Radar',
  'Predicts shuttle delays using student check-ins and live routes.',
  'Hackathon MVPs',
  'Computer Science',
  ARRAY['TypeScript', 'SQL', 'React']
);

-- 3. DML: SELECT + INNER JOIN + WHERE + ORDER BY - open high-difficulty tasks
SELECT
  tk.title,
  p.full_name AS student_name,
  p.major,
  tk.priority,
  tk.difficulty,
  tk.effort,
  tk.uniqueness,
  tk.due_date
FROM public.tasks tk
INNER JOIN public.profiles p ON tk.assignee_id = p.id
WHERE tk.status <> 'done'
  AND tk.difficulty >= 4
ORDER BY tk.due_date ASC NULLS LAST;

-- 4. DML: LEFT JOIN + GROUP BY + Aggregate Functions (SUM, COUNT, AVG) + HAVING
-- Computes the public competitive leaderboard directly from the append-only ledger
SELECT
  p.full_name,
  p.major,
  p.github_handle,
  COALESCE(SUM(se.delta), 0) AS total_points,
  COUNT(DISTINCT tk.id) FILTER (WHERE tk.status = 'done') AS shipped_tasks,
  ROUND(AVG(tk.uniqueness) FILTER (WHERE tk.status = 'done'), 2) AS avg_uniqueness
FROM public.profiles p
LEFT JOIN public.score_events se ON se.subject_id = p.id
LEFT JOIN public.tasks tk ON tk.assignee_id = p.id
GROUP BY p.id, p.full_name, p.major, p.github_handle
HAVING COALESCE(SUM(se.delta), 0) >= 0
ORDER BY total_points DESC, avg_uniqueness DESC NULLS LAST;

-- 5. DML: M:N junction query - ideas with applicant counts
SELECT
  i.title,
  i.major,
  i.vote_count,
  COUNT(ia.id) AS total_applicants
FROM public.ideas i
LEFT JOIN public.idea_applications ia ON ia.idea_id = i.id
GROUP BY i.id, i.title, i.major, i.vote_count
ORDER BY i.vote_count DESC, total_applicants DESC;

-- 6. DML: UPDATE - accept a student's project application
UPDATE public.idea_applications
SET status = 'accepted'
WHERE id = '00000000-0000-0000-0000-000000000002'
  AND status = 'pending';

-- 7. DML: DELETE - remove an unfinished draft task (audit ledger stays intact)
DELETE FROM public.tasks
WHERE status = 'todo'
  AND completed_at IS NULL
  AND id = '00000000-0000-0000-0000-000000000003';
