# Novara — Product Proposal

**A calmer operating system for student startup teams.**  
Novara gives every major a real way into startup work: clear tasks, visible deadlines, evidence-backed review, and growth that is documented instead of guessed.

## 1. The opportunity

Student teams do not fail because students are lazy. They fail because:
- work lives in chat threads and disappears;
- deadlines are invisible until a lead panics;
- contribution is judged by confidence, not evidence;
- non-technical students cannot find a credible entry point;
- the first response to low activity is punishment, which pushes people further away.

Novara replaces that with one shared rhythm: pick work, ship evidence, get reviewed, learn, repeat.

## 2. What is different

| Common pattern | Novara |
|---|---|
| Leaderboard as surveillance | Team standings with a transparent ledger |
| Streak loss framed as failure | Gentle streak recovery, no shame copy |
| Lead approves own work | Second-reviewer rule enforced in UI and database |
| Score decides who stays | Score triggers support; removal is never a product action |
| "Find a technical co-founder" | Idea discovery by major, skill, and current load |
| Tasks disappear after completion | Recurrence, portfolio proof, and sprint evidence persist |
| Generic AI grading | Deterministic rubric with a human-published review |

## 3. Roles at a glance

~~~ 
Member                     Lead                         Admin
own tasks, ideas,          assign + review + run        program health,
comments, evidence,        sprints + announce +         audited adjustments,
votes, submissions         support recovery             final escalation
        │                          │                            │
        └──────── all changes written to one ledger ───────────┘
~~~

**Hard rules**
- A member cannot approve their own completion.
- A lead cannot approve their own completion when another reviewer exists.
- Only an admin can adjust points, and a written reason is mandatory.
- No score, absence, or automation removes a student.
- Every score event is visible to the team.

## 4. Data model (production schema)

~~~ 
teams ──< profiles ──< projects ──< tasks ──< task_comments
  │          │             │           └──< score_events (append-only)
  │          │             └──< ideas ──< idea_votes
  │          ├──< roadmaps ──< roadmap_steps
  │          ├──< portfolio_items
  │          └──< mentorship_notes
  ├──< sprints ──< sprint_submissions ──< sprint_reviews
  ├──< retros ──< retro_actions
  ├──< announcements
  ├──< kudos
  └──< notifications
~~~

**Why a ledger instead of a score column**
- The UI can explain every point.
- Corrections are appended, never overwritten.
- Reopening a task cannot silently erase history.
- A report can be replayed and audited.
- Gamification stays honest.

**Recurrence** — daily, weekly, monthly. Completing a recurring task creates exactly one follow-up. Monthly work clamps to the last valid day (Jan 31 → Feb 28).

## 5. Key flows

### A. First week
1. Join with a team invite code or demo account.
2. Onboard with major, headline, skills, and goals.
3. See a matched idea and a small first task.
4. Submit evidence; a lead reviews within 48 hours.
5. Earn transparent points and unlock a learning roadmap.

### B. Review without bias
1. Member moves work to Review with evidence.
2. Lead checks the evidence against the task, not the person.
3. Approve → Done + ledger entry + notification.
4. Reopen → zero-delta correction; prior points remain.
5. If the reviewer is the assignee, another reviewer must publish.

### C. Support, not punishment
1. Admin report surfaces low activity or repeated blocks.
2. Lead schedules a check-in.
3. Team writes one recovery action with an owner and a date.
4. Workload is reduced or reprioritized.
5. Admin reviews only after support; removal is never a product action.

### D. Micro-hackathon
1. Lead schedules a 5–7 day sprint with one measurable theme.
2. Members submit a summary, evidence, and optional demo.
3. Deterministic rubric: problem 25, execution 30, craft 20, learning 15, teamwork 10.
4. Lead publishes strengths + one next focus.
5. Member can turn the submission into portfolio proof.

## 6. MVP vs future

| MVP (in this build) | Future |
|---|---|
| Auth, onboarding, profiles | Institution SSO and roster import |
| Task board + recurrence | Calendar sync (ICS) and email digests |
| Idea discovery + voting | Cross-team project marketplace |
| Scoring + ledger + badges | Configurable program rubrics |
| Team room, retros, announcements | Mentor matching and office hours |
| Roadmaps + portfolio | Credential sharing and public proof pages |
| Sprints + rubric review | AI-assisted rubric summary, human decides |
| Deadline risk + workload | Predictive capacity planning |
| Admin support report | Exportable CSV/PDF and cohort analytics |
| Local demo persistence | Fully wired Supabase realtime + storage |

**Not in scope:** surveillance, automatic removal, pay-to-rank, AI that decides a student's standing.

## 7. Experience and wireframe

The full page-by-page tree is in docs/PRD.md. The shell is deliberately small:

~~~ 
┌──────────────────────────────────────────────────────────┐
│ Novara      search        + New task   theme  alerts  me │
├──────────────┬───────────────────────────────────────────┤
│ Overview     │  page title + one clear action            │
│ Tasks        │                                           │
│ Discover     │  content: cards, board, or focused panel  │
│ Team room    │                                           │
│ Sprints      │                                           │
│ Scores       │                                           │
│ Profile      │                                           │
│ Alerts       │                                           │
│ Admin        │                                           │
└──────────────┴───────────────────────────────────────────┘
Mobile: same destinations in a nine-item bottom dock with short labels.
~~~

Design language: paper base, navy ink, golden accent, serif headings, restrained motion. Midnight theme available. Every state has a real empty, loading, or error treatment.

## 8. Free hosting

| Layer | Choice | Free-tier fit |
|---|---|---|
| Frontend | GitHub Pages | Static Vite build via GitHub Actions |
| Database | Supabase Free | Postgres + RLS + 500 MB |
| Auth | Supabase Auth | Email/password + GitHub OAuth |
| Realtime | Supabase Realtime | Team-scoped channels |
| Files | Supabase Storage | Private evidence bucket |
| Monitoring | GitHub Actions + Supabase logs | Enough for an MVP |
| Email | Supabase built-in / Resend free | Auth and limited digests |

No paid infrastructure is required for a pilot of a few dozen teams.

## 9. Security and trust

- RLS enabled on every table; scores are not client-writable.
- Role checks live in the database, not only in the UI.
- Append-only ledger with immutable score events.
- Admin adjustments require a reason and notify the member.
- Input sanitization, length caps, and http(s)-only links.
- Public writes are rate-limited; auth responses do not enumerate accounts.
- Evidence objects are private and team-prefixed.
- No auto-removal; no hidden scoring inputs.

## 10. Success plan

**Pilot (4 weeks)**
- 3 teams, 24 students, mixed majors.
- Measure first-task completion, 48-hour review rate, and support follow-through.
- Interview every student who goes quiet for 7 days.

**Evidence to collect**
- Time from submission to review.
- Percentage of work with evidence attached.
- Recovery plans completed vs abandoned.
- Mobile task completion rate.
- Whether non-technical members post and ship at the same rate as technical members.

**Decision gate**
- If review latency stays above 72 hours, simplify the rubric before adding features.
- If discovery is unused, fix matching before adding more idea categories.
- If mobile use dominates, make the dock the primary navigation and demote the desktop sidebar.

## 11. Build status

| Area | State |
|---|---|
| Frontend experience | Complete and responsive across nine workspace tabs |
| Domain logic | Score, risk, recurrence, permissions, validation, limiter with tests |
| Unit tests | 42 passing |
| Supabase schema + RLS + triggers | Authored in supabase/migrations/0001_init.sql |
| Supabase wiring | Auth/profile ready; task persistence is the next integration step |
| Demo mode | Seeded, localStorage-backed, works without env keys |
| Docs | PRD, architecture, proposal, setup guide |

## 12. The ask

Approve a four-week pilot with three teams. Success is not "more features shipped." Success is:
1. every student knows their next useful action;
2. every completed task has evidence and a timely review;
3. every quiet student gets support before any consequence;
4. every point can be explained in one sentence.

That is a healthier startup team — and a more believable student portfolio.
