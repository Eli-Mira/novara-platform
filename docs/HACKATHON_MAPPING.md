# Novara vs. the Sprints hub — mapping and gaps

Scope: compare the static Novara product hub and playbook (`D:\Projects\Novara`) with the working micro-hackathon UI in `student-productivity/src/components/HackathonHub.tsx`.

Baseline: `student-productivity` at commit `6d0c785` ("Add agent handoff"). The Sprints tab is a client-side demo backed by `src/lib/demoStore.ts` and `localStorage`; it is not yet wired to Supabase.

## What each side actually is

| | Novara static hub | Platform Sprints tab |
|---|---|---|
| Form | Static HTML/CSS/JS product page plus docs | React component inside the student app |
| Primary job | Communicate the Novara model: formats, process, principles, setup checklist | Let a team schedule a sprint, submit work, run a rubric, publish a review |
| Data | None | In-memory demo state persisted to `localStorage` |
| Backend | None | Supabase schema/blueprint exists; not connected |
| Templates | `hackathons/templates/LIGHT_HACK.md` only | None |

## Coverage matrix

| Capability | Novara hub | Platform Sprints | Status |
|---|---|---|---|
| Three formats | Light Hack (2h, solo/pair), Deep Hack (4–8h, team), Review Hack (1–3h, review crew) | One generic `Sprint`; no format field | Gap |
| Standard loop | Pick target → Study → Build light → Review hard → Log & level up | Submit a build → lead publishes a rubric result | Partial |
| Session record | Outcome, lessons, next action, review findings | `summary`, `evidence`, `demoUrl`, review `focusNext` | Partial |
| Review rubric | AI review checklist plus manual checks | Five weighted criteria (100 total), deterministic, lead/admin publish | Partial |
| Review honesty | Findings recorded; review informs next round | Published review, notification to author, audit entry with `delta: 0` | Covered |
| Roles | Solo/pair, 2–5 people, builder + reviewer, facilitator implied | `member` / `lead` / `admin`; non-members manage sprints | Partial |
| Shared checklist / DoD | Shared checklist and Definition of Done in playbook | None inside a sprint | Gap |
| Templates | Light template exists; Deep/Review absent | None | Partial |
| Archive / history | "Keep the score" narrative; archive is backlog | Sprint tabs for current data; no closed archive or filter | Gap |
| Long-term score | Improvement compounds across rounds | Per-submission 0–100; audit entry delta 0; no sprint points or longitudinal record | Gap |
| Persistence | Static only | `localStorage` demo; Supabase not wired | Gap |
| Subagent / model strategy | Documented routing and rules | Not represented in the UI | Out of scope for now |

## Gaps that matter

1. **No format or phase model.** `Sprint` has `name`, `theme`, dates, `status`, `joinCode`, `runMode`, and `submissions` (`src/types/index.ts:147`). There is no `format`, no phase, and no Light/Deep/Review-specific rules. The three Novara formats cannot be represented without a schema or domain change.
2. **No session log.** The hub promises "Log the outcome, lessons, and next action." A sprint submission records a summary and evidence, and a review records focus notes, but there is no outcome, lessons, or next-action field. `focusNext` is visible in the review; the other review fields (`strengths`) are computed but not surfaced.
3. **No lifecycle transitions.** `createSprint` creates an `upcoming` sprint; `toggleSprintRun` only flips `runMode`; `publishReview` attaches a review and writes an audit entry, but no function moves a sprint to `live`, `review`, or `closed`. Only the seeded `Timetable Rescue` sprint is `live`. A real sprint cannot be run through the states.
4. **Run mode is cosmetic.** The UI says "Start run mode" and "Run mode: notifications muted," but `runMode` only changes a boolean and a CSS class. `submitSprint` still notifies all non-members, and `publishReview` still notifies the author, regardless of `runMode`. Either implement the suppression or remove the promise.
5. **"AI review" is a deterministic heuristic.** `HackathonHub.tsx:38-79` computes scores from word count, evidence-line count, demo URL, and the sprint join code. Teamwork is scored from `sprint.joinCode.length % 10`, which is a join-code artifact, not evidence of teamwork. The result is transparent and reproducible, but it is not an LLM, and several criteria are proxies for text length. That is a deliberate review rubric, not an AI study/review pass. Decide which one is the product: keep the rubric and rename it, or add a model-backed review with a schema and a fallback.
6. **No archive or closed-sprint history.** `PRD.md:221` lists "archive closed sprints" as a cost guardrail. The UI has tabs but no archive, no closed-state rendering, and no way to browse finished work.
7. **No shared sprint checklist or DoD.** The playbook defines these for a run; the component has no task/checklist object for a sprint. The static hub's checklist is a delivery checklist for Novara itself, not a team sprint checklist.

## What is actually covered

Do not treat these as gaps:

- Sprint creation with validation, date fields, and a join code.
- Submission validation (summary, evidence, optional URL) and duplicate-prevention by showing the existing submission form only when the author has not submitted.
- A visible weighted rubric, per-criterion scores, confidence level, and a published review by a lead/admin (the demo's local flow allowed anyone; the schema restricts writes to the lead/admin role and now requires the reviewer's team to match the submission).
- Lead/admin review queue and notifications to the author and to reviewers.
- An audit entry per published review (`sprint_review`, `delta: 0`) so the review is traceable without moving the global score.
- Sprint tabs, status labels, submission counts, and the empty state.

## Recommendation

Treat the static hub as the product specification and the working Sprints component as the implementation. Do not rebuild the app as a marketing page, and do not replace the rubric with a model call until the record and lifecycle gaps are closed.

Recommended order:

1. Add a `format` field and decide whether `runMode` remains or becomes a real cadence/notification setting.
2. Add a lightweight session record: outcome, lessons, next action, and optional checklist. Link it to the submission or sprint.
3. Add explicit lifecycle functions (`startSprint`, `closeSprint`) and an archive view; make `publishReview` idempotent.
4. Resolve the "AI review" claim: rename to "review rubric" if the heuristic stays, or add a model-backed path with a documented fallback.
5. Only then wire the Supabase repository seam, so the local data shape already includes the fields production needs.

The static hub's remaining value is the playbook, the three format definitions, and the Light template. Deep and Review templates are a cheap docs add, not a product blocker.
