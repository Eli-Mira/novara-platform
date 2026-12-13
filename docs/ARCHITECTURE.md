# Novara Architecture

## 1. Shape of the system

Novara separates presentation, product rules, and persistence. The browser build can run entirely on a local demo adapter; the same UI contracts map to Supabase through RLS.

~~~
React pages and components          presentation
        │ props + typed handlers
        ▼
Domain modules (score, plan,       business rules
permissions, validation, rate limit)
        │ typed state transitions
        ▼
AuthContext + demoStore            data access
        │
        ├── taskRepository         tasks + comments, one interface
        │     ├── LocalTaskRepository        (demo localStorage)
        │     └── SupabaseTaskRepository     (Postgres + RLS)
        └── other slices (ideas, sprints, retros, scores)
              ├── localStorage demo adapter
              └── Supabase Postgres + Auth + Storage (production blueprint)
~~~

### Presentation
- src/pages/Dashboard.tsx owns tab routing and action wiring.
- src/components/* is stateless or locally stateful UI; no component talks to the database.
- src/index.css holds the design tokens and component styling. No CSS framework runtime.

### Business rules
- `src/lib/workspaceActions.ts` - pure workspace state transitions (tasks, ideas, kudos, hackathons, roadmaps, repo sync).
- `src/lib/score.ts` - points, levels, streaks, activity, badges, and task/hackathon rewards.
- `src/lib/plan.ts` - deadline risk, workload, recurrence.
- `src/lib/permissions.ts` - role and capability checks.
- `src/lib/validation.ts` - field validation and text sanitization.
- `src/lib/githubApi.ts` & `src/lib/repoJudge.ts` - public GitHub repo sync and automated repo rubric scoring.
- `src/lib/rateLimit.ts` - sliding-window limiter for public writes.
- `src/lib/ui.ts` - small formatting helpers.

### Data
- `src/context/AuthContext.tsx` - demo or Supabase auth, profile persistence.
- `src/lib/demoStore.ts` - local state and normalization.
- `src/lib/taskRepository.ts` - single task data path (`LocalTaskRepository` and `SupabaseTaskRepository`).
- `supabase/migrations/0001_init.sql` through `0005_review_loop_fixes.sql` - schema, RLS policies, functions, triggers, and rate limiting.

## 2. Why scores are computed from a ledger

There is no mutable score column. A member's points are the sum of their score events:

~~~ts
points = audit
  .filter(event => event.subjectId === member.id)
  .reduce((sum, event) => sum + event.delta, 0)
~~~

This gives four properties for free:

1. **Transparency** — the UI can show every reason and actor.
2. **Auditability** — corrections are new events, never silent overwrites.
3. **Reversibility** — reopening a task adds a zero-delta correction; earned points stay visible.
4. **Manipulation resistance** — points are computed on approval, not typed in by the member.

The database mirrors this: score_events is append-only, protected by a trigger that rejects UPDATE and DELETE. Only security-definer functions and triggers can write it.

### Reward formula
- Base: low 5, medium 10, high 15, urgent 20.
- Evidence: +3.
- On time: +5.
- Review quality: +3.
- Total is capped by the scoring function, not by a client-supplied number.

### Anti-farming rules
- A completed task earns points once. Re-completing after review records a zero-delta event.
- The database refuses to mark a task done unless the actor is a lead or admin.
- A lead cannot approve their own completion when another reviewer exists.
- Manual adjustments are admin-only, limited to +/-100, and require a reason of at least five characters.

## 3. Roles and authorization

Permissions are checked twice: in the UI to avoid dead ends, and in the database to make the boundary real.

| Layer | Mechanism |
|---|---|
| UI | Hide admin-only tabs, disable impossible actions, explain the policy |
| Domain | canCreateTask, canEditTask, canApproveTask, canReviewSprint, canManageSprint, canPostAnnouncement, canAdjustScore, canRemoveMember |
| Database | RLS on every table + task transition trigger + score ledger trigger |

Never rely on hiding a button. The migration is the source of truth for production authorization.

### Role model
- member: own work, ideas, comments, submissions.
- lead: team assignment, review, sprints, announcements, recovery support.
- admin: program health, audited adjustments, final escalation. Admins can review work but cannot erase history.
- No role and no score can remove a student. There is no DELETE path in the product for a person.

## 4. Data model

| Table | Purpose | Key rules |
|---|---|---|
| teams | small workspace + invite code | one team per profile in MVP |
| profiles | identity, role, major, skills, goals | team-scoped reads; self-updates limited by column grants |
| projects | container for tasks | team-scoped |
| tasks | work item | status transitions guarded; creator/team immutable |
| task_comments | discussion and decisions | author-only writes |
| ideas | cross-major discovery | platform-readable, author-owned edits |
| idea_votes | one vote per person | server-maintained count |
| sprints | micro-hackathon window | lead/admin only |
| sprint_submissions | evidence of shipped work | author-only, deadline-aware |
| sprint_reviews | rubric result | lead/admin publishes, one per submission |
| roadmaps / roadmap_steps | learning path | owner-only progression |
| retros / retro_actions | team reflection | team-readable, owned actions |
| mentorship_notes | support relationship | participants plus leads |
| portfolio_items | durable proof of work | owner writes, team reads |
| notifications | personal alerts | own rows only |
| announcements | team broadcasts | lead/admin posts |
| score_events | append-only points ledger | no client writes |
| kudos | peer recognition | one team, no self-kudos |

### Recurrence
A daily task advances one day, weekly seven days, monthly to the same day next month clamped to the last valid day (January 31 → February 28). The completed task remains as history; a new todo task is created with a recurrence_parent link.

### Storage
Evidence files use a private Supabase Storage bucket named evidence. The object path starts with the team id, and RLS checks that prefix. A lead can reference an object in a review; the object is not public by default.

## 5. Validation and input safety

- All text passes through cleanText: trim, collapse whitespace, strip control characters, cap length.
- Titles, descriptions, tags, comments, announcements, sprint fields, and portfolio links are validated before state changes.
- Links must use http or https. javascript: and data: URLs are rejected.
- Duplicate ideas are blocked case-insensitively.
- Sprint end dates cannot precede start dates.
- Submissions need a real sentence and evidence, not a two-character placeholder.
- React renders text as text; the app does not use dangerouslySetInnerHTML.
- SQL access is through Supabase's parameterized client. The migration never concatenates user input into dynamic SQL.

## 6. Public endpoint rate limiting

src/lib/rateLimit.ts implements a sliding window keyed by IP + action. The production edge wraps sign-in, sign-up, idea creation, and invite-code joins:

~~~ts
const result = publicWriteLimiter.consume(ip + ':idea');
if (!result.allowed) return genericRetry(result.retryAfterMs);
~~~

Rules:
- Return a generic message; do not reveal whether an email exists.
- Limit by IP and by authenticated user id.
- Use a durable store (Upstash Redis, Postgres, or Supabase table) in production; the in-memory adapter is for local development and tests.
- Supabase Auth also applies its own email and token rate limits.

## 7. Audit and reporting

Every score event records actor, subject, action, delta, reason, task, and time. The admin view reads this ledger directly. Adjustments are public to the team by design.

The admin health report aggregates:
- open work and blocked work per member,
- 14-day completion and review activity,
- students with no movement and no check-in,
- the review queue,
- the full ledger.

It is a support queue, not a firing list. The recommended intervention is a check-in, then a recovery plan, then admin review only if support did not help.

## 8. Failure states

| Failure | User experience |
|---|---|
| Supabase env missing | Demo adapter starts with seeded local data |
| Sign-in invalid | One plain message, no account enumeration |
| Network error | Retry affordance; optimistic state is not persisted |
| Invalid form | Inline message, input preserved |
| Empty task board | Explanation and a clear next action |
| Empty idea board | Invitation to post the first idea |
| No review queue | Confirmation that nothing is waiting |
| Overloaded student | Workload warning with a reprioritize action |

## 9. Testing

Vitest covers the rules that are expensive to get wrong:

- src/lib/score.test.ts — points, levels, completion, rewards, streaks, badges.
- src/lib/plan.test.ts — date math, risk levels, workload, recurrence including month-end clamp.
- src/lib/permissions.test.ts — role matrix, self-approval, no-removal policy.
- src/lib/validation.test.ts — sanitization, duplicate ideas, unsafe links, date ranges.
- src/lib/rateLimit.test.ts — burst limits, reset windows, key isolation.
- src/lib/taskRepository.test.ts — row mapping, demo round-trip, and the Supabase upsert/comment sync path.

Commands:

~~~
npm test
npx tsc --noEmit -p tsconfig.app.json
npm run build
~~~

## 10. Free deployment

1. Create a free Supabase project.
2. Apply `supabase/migrations/0001_init.sql` through `0005_review_loop_fixes.sql` in the SQL editor or via `supabase db push`.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as GitHub Actions repository variables or in `.env.local`.
4. Deploy the Vite build to GitHub Pages via `.github/workflows/deploy.yml`.
5. Add your GitHub Pages URL to Supabase Auth redirect URLs.
6. Keep the `service_role` key out of the browser; only the anon key is public.

Free-tier guardrails: row limits on reports, pagination for the ledger, 5 MB evidence cap, realtime scoped by team, and periodic export of closed sprint data.

## 11. Known limitations

- The demo adapter persists only in the browser. Clearing site data resets it.
- Task persistence is connected through the repository seam; other slices (ideas, sprints, retros, scores) still use the demo adapter.
- Supabase task writes are best-effort: the board updates only after the upsert succeeds, and failures log to the console with the previous board intact.
- There is no file picker yet; evidence is text plus a link. The storage bucket and policy are ready.
- Email digests, ICS, PDF export, and SSO are post-MVP.
- Rate limiting is in-process in the demo. Use a durable store before exposing public writes.
