# Novara — Product Requirements

**Status:** working product + production data blueprint  
**North star:** every student ships meaningful work without being reduced to a number.

## 1. The problem

Student startup teams lose good people in the gap between ambition and structure. Work is scattered across group chats, deadlines are invisible until they are late, and contribution is judged by who speaks loudest. Students from non-technical majors are asked to "find a technical co-founder" instead of finding a problem they can own.

Novara closes that gap with a calm workspace: clear ownership, visible workload, reviewed evidence, and growth paths that make contribution legible without turning people into leaderboard fodder.

## 2. Who it serves

| Person | Job to be done | What good looks like |
|---|---|---|
| Student member | Know what to do next, get credit for real work, learn a skill | A short task list, honest deadlines, evidence-backed feedback |
| Student lead | Keep a small team moving without micromanaging | Review queue, workload signal, sprint rhythm, recovery tools |
| Admin / program staff | Support teams and spot students at risk | Aggregate engagement, blocked-student flags, audited interventions |
| New student, any major | Find a project where their skills matter | Idea board filtered by major, skills, and current load |

Novara is for teams of roughly 3–12 students. One profile belongs to one team in the MVP; multi-team membership is a later feature.

## 3. Product principles

1. **Coach, do not punish.** A low score triggers support — a check-in, feedback, a mentor, a recovery plan. It never triggers removal.
2. **Show the math.** Every point has an actor, a reason, and a timestamp in an append-only ledger.
3. **Evidence over volume.** Reviewed outcomes earn points; busywork does not.
4. **Protect attention.** Workload limits, focus blocks, and deadline risk are planning aids, not surveillance.
5. **Open discovery.** Ideas and learning paths are visible across majors, not gated by a technical inner circle.
6. **Accessible by default.** Keyboard paths, visible focus, reduced-motion support, readable contrast, and mobile-first layouts.

## 4. Roles and permissions

| Capability | Member | Lead | Admin |
|---|---|---|---|
| Create a task for self | Yes | Yes | Yes |
| Assign work to another member | No | Yes | Yes |
| Edit own / assigned task | Yes | Yes | Yes (audited) |
| Move task to review | Yes | Yes | Yes |
| Approve task and award points | No | Yes (not own work) | Yes |
| Vote / post ideas | Yes | Yes | Yes |
| Comment and attach evidence | Yes | Yes | Yes |
| Create / run a sprint | No | Yes | Yes |
| Publish a sprint review | No | Yes | Yes |
| Post an announcement | No | Yes | Yes |
| Adjust points manually | No | No | Yes, reason required |
| View admin health report | No | No | Yes |
| Remove a student for low score | **Never** | **Never** | **Never** |

**Self-approval rule:** a lead cannot approve their own completed task. It stays in review for another lead or an admin. A member's completion always moves to review first.

**Admin rule:** admins can unblock and adjust, but every adjustment is written to the public ledger with a reason. There is no silent score edit.

## 5. Scope

### MVP (built)

- Email/password auth with onboarding (name, team, major, headline, skills, goals).
- Workspace navigation: Overview, Tasks, Discover, Team room, Sprints, Scores, Profile, Alerts, Admin.
- Task board: create, edit, assign, prioritize, schedule, tag, search, filter, comment, evidence, submit, review, complete, delete.
- Recurring tasks: daily, weekly, monthly; completing one creates the next occurrence with an end-of-month clamp.
- Idea board: post, filter by major/skill/category, vote, status, link ideas into work.
- Scoring: transparent base + evidence + timeliness + review quality; level thresholds; streak; completion; kudos; ledger.
- Dashboards: personal rhythm and team standings; no public shaming or loss-framed streaks.
- Collaboration: comments, evidence, notifications, announcements, peer kudos, team retro, mentorship note.
- Growth: skill profile, four learning-roadmap tracks, portfolio case studies.
- Micro-hackathons: sprint schedule, run mode, submissions, deterministic five-criterion rubric, lead-published reviews.
- Deadline radar: overdue / due-today / at-risk flags and workload warning.
- Admin reporting: engagement, blocked students, review queue, score ledger, audited adjustment.
- Local demo mode with seeded data so the product can be evaluated without a backend.

### Next (designed, not yet wired end-to-end)

- Supabase persistence behind the existing UI, with RLS policies from supabase/migrations/0001_init.sql.
- Real-time task and notification updates.
- Evidence file uploads to the private evidence bucket.
- Exportable CSV/PDF admin report.
- Email digests and calendar feed (ICS).
- Mentor matching based on goals, skills, and availability.
- Multi-team membership and cross-team project discovery.
- Institution SSO and roster import.

### Explicitly out of scope

- Automatic removal, ranking-based access, or punitive public leaderboards.
- Surveillance (screen time, keystroke logging, location).
- AI grading of people. AI may summarize a rubric, never decide a student's standing.
- Payments and paid tiers in the student MVP.

## 6. Key user flows

### First session
1. Sign up or use the demo admin.
2. Onboard: name → team and major → member/lead choice.
3. Land on Overview with an honest empty state or seeded demo context.
4. Pick a task or an idea matched to skills.

### Ship and review
1. Member opens a task, adds evidence, moves it to **Review**.
2. Assigned lead sees it in the review queue and reads the evidence.
3. Lead approves → status **Done**, ledger entry with points, notification to the member.
4. If work is reopened, the prior points remain; a zero-delta reopen entry is appended.
5. If the task recurs, the next occurrence is created automatically.

### Recover a struggling student
1. Admin report flags low engagement or repeated blocked work.
2. Lead schedules a check-in, not a penalty.
3. Team records a recovery plan with a small next action.
4. If workload is the cause, tasks are reprioritized and the workload warning is acknowledged.
5. Admin reviews only after support steps; removal is never a product action.

### Run a micro-hackathon
1. Lead creates a sprint with a theme and date range.
2. Team enters run mode.
3. Members submit a summary, evidence, and optional demo link.
4. Rubric scores problem (25), execution (30), craft (20), learning (15), teamwork (10).
5. Lead publishes the review with strengths and one next focus.
6. The submission becomes portfolio evidence if the member chooses.

## 7. Scoring contract

- Points are earned **only** when a task is approved as done.
- Base by priority: low 5, medium 10, high 15, urgent 20.
- Add 3 for evidence, 5 for on-time completion, 3 for reviewed quality.
- Reopening does not delete prior points; the ledger records the correction.
- Duplicate completion of the same task does not award points twice.
- Levels: Starter 0, Builder 50, Operator 120, Lead 220, Founder 360.
- Score is a feedback signal, not a gate. It cannot remove a student, change their role, or hide support.
- Kudos, retros, roadmap milestones, and sprint reviews are recorded separately from task points.

## 8. Experience and content requirements

- Calm paper/navy/gold visual language, generous space, serif display type, tabular numerals.
- Optional midnight theme; respects saved preference.
- No flashing, parallax, or scroll hijacking. Reveal motion is subtle and disabled under prefers-reduced-motion.
- Empty states explain the next action. Errors are plain language and preserve input.
- Loading states use skeletons or short status text, never a blank panel.
- Every interactive control has a keyboard path and visible focus.
- Touch targets at least 40px on mobile.
- The mobile dock fits all nine destinations using short labels.

## 9. Success measures

| Measure | Target |
|---|---|
| Weekly active members per team | at least 70% |
| Tasks reviewed within 48h | at least 80% |
| First-task completion for new members | at least 60% in week one |
| Blocked tasks with a support note | 100% within 5 days |
| Students flagged low engagement who receive a check-in | 100% |
| Admin adjustment reasons present | 100% |
| Accessibility: keyboard-only core flows | 100% |
| Mobile layout at 360–430px | no horizontal scroll, no clipped labels |

## 10. Page structure (wireframe)

~~~
Auth
├─ Sign in / Create account
└─ Onboarding: identity → team + major → role

Workspace shell
├─ Top bar: project mark · search · create · theme · alerts · account
├─ Desktop side navigation / mobile bottom dock
└─ Main content

Overview
├─ Greeting + date + Go to tasks
├─ Four stats: points, completion, streak, focus
├─ Rhythm chart + on-time/kudos
├─ Coming up (deadlines)
├─ Picked for you (matched ideas)
└─ Side: deadline radar · focus timer · team · badges · score activity

Tasks
├─ Tools: search, status, only-mine, count, new task
├─ Kanban columns: To do · In progress · Review · Done / Blocked
└─ Task drawer: detail, evidence, comments, approve, recurrence

Discover
├─ Idea tools: search, major, skill, new idea
└─ Idea cards: votes, status, author, tags, open into task

Team room
├─ People + invite code
├─ Retro: keep / drop / try + owned actions
├─ Announcements
└─ Mentorship note

Sprints
├─ Sprint tabs and run controls
├─ Submission form
└─ Rubric preview + published review

Scores
├─ Team standings (relative bars, not rank shaming)
├─ Policy note + points key
└─ Append-only ledger

Profile
├─ Identity, major, headline, skills, goals
├─ Level, streak, completion, kudos
├─ Roadmap + portfolio
└─ Personal score history

Admin
├─ Health summary
├─ Blocked / low-engagement report
├─ Review queue
├─ Audited adjustment form
└─ Ledger and export
~~~

## 11. Free hosting

- **Frontend:** GitHub Pages, static Vite build.
- **Auth, Postgres, Storage, Realtime:** Supabase Free.
- **Email:** Supabase auth email limits for the MVP; Resend free tier later.
- **Files:** Supabase Storage private bucket within the free allowance.
- **Monitoring:** GitHub Actions logs + Supabase logs; no paid APM required.
- **Cost guardrails:** paginate ledgers, cap evidence uploads at 5 MB, archive closed sprints, keep realtime channels scoped per team.

## 12. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Score becomes a weapon | Reasons required, ledger public, no removal, no gated access |
| Leads approve their own work | Database trigger + UI rule; second reviewer required |
| Recurring tasks flood the board | One follow-up per completion, capped workload warning |
| Mobile dock overcrowded | Nine items with short labels; verified at 390px |
| Public idea board spam | Auth required, length limits, duplicate check, rate limiter |
| Low-score bias against non-technical majors | Evidence can be research, design, ops, or writing; rubric includes teamwork and learning |
| Backend not wired yet | Demo adapter is explicit; schema and RLS are executable, auth already supports Supabase env |

## 13. Definition of done

- npm run build and npm test pass.
- Core flows work with keyboard only.
- Mobile 390px and desktop 1440px verified for every tab.
- Score changes always have a reason and appear in the ledger.
- No code path removes a student automatically.
- Proposal, schema, RLS, and setup docs are present in docs/ and supabase/.
