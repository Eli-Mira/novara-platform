# Novara — Supabase and Vercel Setup

This is the shortest safe path from the demo to a free hosted workspace.

## 1. Create the project

1. Create a project at supabase.com (free tier).
2. Copy Project URL and anon public key into .env.local:

~~~
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_ANON_KEY
~~~

Never put the service_role key in a Vite variable. Anything prefixed VITE_ is shipped to the browser.

## 2. Apply the schema

Open the SQL editor and run supabase/migrations/0001_init.sql in one pass. It creates:

- enums, teams, profiles, projects, tasks, comments;
- ideas and one-vote-per-user ballots;
- sprints, submissions, and published reviews;
- roadmaps, retros, mentorship, portfolio;
- notifications, announcements, kudos, score ledger;
- helper functions, recurrence, audit triggers, RLS policies, and the evidence bucket.

Or, with the Supabase CLI linked to the project:

~~~
supabase db push
~~~

If your project already has a storage bucket named evidence, remove the insert at the end of the migration before running.

## 3. Auth settings

1. Authentication → Providers → Email: enable.
2. For a fast pilot, turn off "Confirm email" so students can enter immediately. Turn it back on before public launch.
3. Authentication → URL Configuration:
   - Site URL: your Vercel production URL.
   - Redirect URLs: http://localhost:5173/** and https://YOUR-APP.vercel.app/**.
4. Set a minimum password length of 8 in Auth settings. The UI accepts 6+ for the local demo only.

The first user does not become an admin automatically. Promote a pilot admin deliberately:

~~~sql
update public.profiles
set role = 'admin'
where email = 'lead@your-school.edu';
~~~

Do this from the SQL editor with the service role, not from the browser.

## 4. Create the first team and project

The migration creates policies but not demo content. As the lead:

~~~sql
-- 1. Create a team owned by the signed-in lead.
insert into public.teams (name, owner_id)
values ('Timetable crew', auth.uid())
returning id;

-- 2. Join it.
update public.profiles
set team_id = 'TEAM_UUID', role = 'lead', onboarded = true
where id = auth.uid();

-- 3. Create the project every task belongs to.
insert into public.projects (team_id, name, description, owner_id)
values ('TEAM_UUID', 'Campus timetable', 'A calm timetable for first-year students', auth.uid());
~~~

Students join with the team invite code through the join_team RPC. The six-character code is visible to the lead in the demo; add a copy control when the backend is wired.

## 5. Verify RLS before inviting students

Run these checks in the SQL editor with the anon role (or use the Supabase client as two different users).

~~~sql
-- Should return only your team's profiles.
select id, full_name, role from public.profiles;

-- Should fail: a member cannot write the ledger.
insert into public.score_events (team_id, subject_id, action, delta, reason)
values ('TEAM_UUID', auth.uid(), 'score_adjustment', 50, 'test');

-- Should fail unless you are an admin.
select public.adjust_score(auth.uid(), 10, 'testing');
~~~

Expected: the select is filtered; both writes are rejected. The ledger is writable only through triggers and security-definer functions.

### Static verification (this checkout has no Supabase project linked)

Every table with RLS enabled in `0001_init.sql` (20 tables, 51 policies including the two storage policies) has at least one policy, and none is disabled. Current `tasks` / `task_comments` matrix:

| Action | Member | Lead |
|---|---|---|
| Read | own team | own team |
| Create | own team, `created_by = self`, not `done` | same |
| Update | own task or assigned to them | any task in team |
| Delete | — | any task in team |
| Comment | own team, `author_id = self` | own team |

Two policy fixes came out of that check:

- `tasks create` used to require `assignee_id = auth.uid()` for non-leads. That blocked the normal teammate-assignment flow the UI supports; the update policy already allowed reassignment. Create no longer has the self-assignee condition.
- `reviews lead write` / `reviews lead update` used to allow any lead to write on any team's submission. Both now require the submission's sprint to belong to the caller's team.

This is schema/static verification, not a live two-user test. Run the checks above against a real project before inviting students.

## 6. Storage

The migration creates a private bucket named evidence. Object keys must start with the team uuid, for example:

~~~
TEAM_UUID/task-id/screenshot.png
~~~

The storage policy checks that first path segment against the caller's team. Keep the bucket private. If a public portfolio needs an image, add a deliberate public bucket later; do not make evidence public.

## 7. Deploy to Vercel

1. Push the repository to GitHub.
2. Import it in Vercel.
3. Framework preset: Vite.
4. Build command: npm run build.
5. Output directory: dist.
6. Add the two VITE_ variables for Production and Preview.
7. Deploy.
8. Add the resulting URL to Supabase Auth redirect URLs.

The free plan is sufficient for a pilot. Keep functions and image optimization off unless a feature needs them.

## 8. Rate limiting in production

src/lib/rateLimit.ts is a local sliding-window limiter. It is honest for a demo but resets on server restart and is not shared across instances.

For public writes, put a small edge function in front of sign-up, idea creation, and invite joins, backed by one of:

- a Postgres table with a unique key and a timestamp window;
- Upstash Redis free tier;
- Supabase's built-in Auth rate limits plus a team-level write quota.

Return a generic retry message. Never reveal whether an email or invite code exists.

## 9. Connecting the remaining UI

AuthContext already selects Supabase when the env keys exist. The task, idea, sprint, roadmap, retro, and portfolio handlers currently write to the demo store.

To wire persistence without rewriting the UI:
1. Create src/data/repository.ts with typed methods such as listTasks, createTask, updateTask, listIdeas.
2. Implement SupabaseRepository with the anon client and the current user's JWT.
3. Keep DemoRepository as the fallback when env keys are absent.
4. Pass the repository into Dashboard; replace direct commit() calls one feature at a time.
5. Keep permission and validation checks on both sides of the boundary.

Do not remove the demo adapter. It is the evaluation path for reviewers without credentials.

## 10. Production checklist

- [ ] Migration applied cleanly; no RLS disabled tables.
- [ ] First admin promoted deliberately.
- [ ] Team, project, and invite code created.
- [ ] Evidence bucket private.
- [ ] Auth redirect URLs include localhost and production.
- [ ] VITE_ keys present in Vercel, service role key absent.
- [ ] RLS smoke tests pass for member and lead.
- [ ] A member cannot insert score_events.
- [ ] A lead cannot approve their own task.
- [ ] Recurring task creates one follow-up, not a loop.
- [ ] Admin adjustment requires a reason and notifies the member.
- [ ] Backup/export plan documented before the pilot ends.
