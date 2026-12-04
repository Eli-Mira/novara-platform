# Novara — Agent Handoff

**Updated:** 2026-12-04  
**Baseline commit:** de96379  
**Live site:** https://eli-mira.github.io/novara-platform/  
**Repository:** https://github.com/Eli-Mira/novara-platform

This is the starting point for the next agent. Read it before changing code, then read [README.md](README.md), [docs/PRD.md](docs/PRD.md), and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## 1. What is shipped

Novara is a student productivity and team workspace: tasks, evidence-backed reviews, transparent scoring, idea discovery, teams, sprints, growth roadmaps, retros, notifications, and admin reporting.

The live product is a **Vite + React 19 + TypeScript** static app running in demo mode. Authentication and profiles can use Supabase when environment keys are present; all other product mutations currently persist through the demo adapter in localStorage.

Verified baseline:

- 42 Vitest tests passing.
- TypeScript check passes.
- Production build passes.
- GitHub Pages deployment succeeds from the current branch.
- Desktop and 390 px mobile layouts have no horizontal overflow and no browser page errors.
- GitHub icon links to https://github.com/Eli-Mira from the sign-in screen and the workspace sidebar.

## 2. Current deployment and branch rules

| Item | Value |
| --- | --- |
| Host | GitHub Pages, workflow build |
| Live URL | https://eli-mira.github.io/novara-platform/ |
| Workflow | [.github/workflows/deploy.yml](.github/workflows/deploy.yml) |
| Triggers | pushes to `main` or `agent/**`, plus manual dispatch |
| Last verified deploy | Run 47254522365 — success |
| Repository default branch | `agent/novara-platform` |

**Do not fight the push guard.** This workspace uses a global pre-push hook that only permits agents to push branches named `agent/*`. Direct pushes to `main` are intentionally blocked. Keep working on `agent/novara-platform` and push there; the workflow deploys it automatically. Do not rename, force-push, or bypass the hook. A human must handle any signed/main-branch promotion.

The Pages build injects the repository base path itself:

```bash
npm run build -- --base=/novara-platform/
```

The workflow copies `dist/index.html` to `dist/404.html` and adds `.nojekyll`.

## 3. First 10 minutes

```bash
cd C:\Projects\student-productivity
git status
npm install
npm test
npx tsc --noEmit -p tsconfig.app.json
npm run build
npm run dev
```

Open the local URL, choose **Fill demo admin credentials**, then **Sign in**. The button only fills the form; it does not submit it.

| Account | Email | Role |
| --- | --- | --- |
| Mira | admin@novara.local | Admin |
| Lina | lina@novara.local | Lead |
| Alex | alex@novara.local | Member |

Any demo password with 6 or more characters is accepted. Demo data is seeded under the localStorage key `novara_demo_v3`.

## 4. Code map

| Area | Files | Ownership |
| --- | --- | --- |
| Entry and gate | `src/App.tsx`, `src/main.tsx` | Renders Auth until a profile is onboarded, then Dashboard |
| Auth | `src/context/AuthContext.tsx`, `src/lib/supabase.ts` | Supabase auth/profile when configured; demo fallback otherwise |
| Workspace controller | `src/pages/Dashboard.tsx` | Tab routing, selection state, actions, and the central `commit()` |
| UI surfaces | `src/components/*.tsx` | Presentation and local interaction state; no direct database access |
| Domain rules | `src/lib/score.ts`, `plan.ts`, `permissions.ts`, `validation.ts`, `rateLimit.ts` | Pure, tested business logic |
| Demo persistence | `src/lib/demoStore.ts` | Seeded state, normalization, localStorage |
| Types | `src/types/index.ts` | Shared product contracts |
| Design | `src/index.css` | Paper/navy/gold, optional midnight theme, responsive rules |
| Backend blueprint | `supabase/migrations/0001_init.sql` | Schema, RLS, triggers, score ledger, storage bucket |
| GitHub links | `src/lib/site.ts`, `src/components/GitHubLink.tsx` | Profile/repository/live constants and icon |
| QA harness | `scripts/shots.cjs`, `scripts/cfg*.json` | Playwright screenshots and browser checks |

### Data-flow rule

Components call typed handlers in `Dashboard.tsx`. Dashboard computes domain transitions and calls `commit()`, which currently calls `saveDemo()`. Preserve this separation. Do not let individual components write localStorage or Supabase directly.

### Important invariants

- Points come only from approval and are computed from the append-only `score_events` ledger.
- No one approves their own task, including admins.
- A low score never removes a student. Use the support/recovery path.
- Every admin adjustment requires a reason and remains visible in the public ledger.
- Kudos are capped at four per week.
- Recurring completion creates one bounded follow-up; do not create loops.
- Validation and authorization must exist in the UI **and** at the database boundary.
- Keep the demo adapter. It is the reviewer path when Supabase keys are absent.
- Preserve keyboard access, visible focus, reduced-motion behavior, and 40 px touch targets.

## 5. What is not connected yet

This is the most important gap.

The Supabase schema, policies, helpers, and triggers exist, and AuthContext already uses Supabase auth/profile when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set. **Tasks, ideas, votes, sprints, submissions, reviews, roadmaps, retros, portfolio items, notifications, announcements, kudos, and score events still write through the demo store.**

Do not claim the product is production-persistent until that changes.

### Recommended first implementation: repository seam

1. Add `src/data/repository.ts` with typed methods such as `listTasks`, `createTask`, `updateTask`, `listIdeas`, and `castIdeaVote`.
2. Implement `DemoRepository` around the existing `demoStore.ts`.
3. Implement `SupabaseRepository` using the anon client and the signed-in user's JWT.
4. Inject the repository into Dashboard and migrate one surface at a time: tasks first, then ideas/votes, sprints, roadmaps/retros/portfolio.
5. Keep permission and validation checks on both sides of the boundary.
6. Add contract tests that both implementations must pass, plus focused RLS smoke tests.

Acceptance for the first slice: a task created in one browser is visible after signing in from a second browser, while a member's forbidden write is rejected by RLS.

### Then, in order

1. Evidence uploads to the private `evidence` bucket, with object paths prefixed by team UUID. Never make evidence public.
2. Realtime task, review-queue, and notification updates, scoped to the current team.
3. Admin CSV export and deadline-risk report export.
4. Real-time collaboration polish and empty/error/loading coverage.
5. Documentation alignment: README and `docs/SUPABASE_SETUP.md` still describe Vercel Hobby, while the active free host is GitHub Pages. Correct this without switching hosting silently.

## 6. Environment and secrets

Copy `.env.example` to `.env.local` only when connecting Supabase:

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

Rules:

- Never commit `.env`, `.env.local`, tokens, or Supabase credentials.
- Only the anon key may be shipped to the browser.
- Never put the `service_role` key in any `VITE_` variable.
- Promote the first admin deliberately via SQL in the Supabase dashboard, never from client code.
- Keep RLS enabled on every table and verify with a real member and lead session.

## 7. Quality gate

Run all of these before pushing:

```bash
npm test
npx tsc --noEmit -p tsconfig.app.json
npm run build
```

Expected: **42 tests pass**, zero type errors, successful build. The build may warn about the main chunk size; that is currently a warning, not a failure.

Browser checks:

- Sign in through the demo button and reach Overview.
- Visit all nine workspace tabs: Overview, Tasks, Discover, Team, Sprints, Scores, Profile, Alerts, Admin. Use the sidebar labels exactly as rendered.
- Confirm no horizontal overflow at 1440 px and 390 px.
- Confirm no uncaught page errors.
- Keyboard through the task drawer and modal paths; focus must stay visible.
- Check `prefers-reduced-motion` still removes reveal/transition motion.

The Playwright QA helpers are in `scripts/`. On this workstation, use the installed Chromium executable and the existing `scripts/shots.cjs` runner rather than adding a browser dependency.

## 8. Style and scope constraints

- Work only in `C:\Projects\student-productivity`.
- Never edit LaunchLab or the static `C:\Projects\Novara` reference project.
- Keep the paper / navy / gold identity and the single ochre accent. Midnight is an optional theme.
- No new runtime dependencies without human approval. The existing app uses vanilla CSS, not Tailwind.
- Change only what the task asks for; no drive-by refactors or renames.
- Do not expose a person's score as a gate, removal reason, or public shame mechanic.
- Do not add AI grading that decides a student's standing. AI may summarize a rubric only.

## 9. Definition of done for the next agent

A handoff successor is in good shape when:

- [ ] The repository seam is implemented and at least tasks use Supabase end to end.
- [ ] Demo mode still works with no environment variables.
- [ ] New behavior has tests, and the original 42 tests still pass.
- [ ] RLS is verified with member and lead sessions.
- [ ] The live site is still reachable and the deploy workflow is green.
- [ ] README and architecture notes match the actual host and persistence boundary.
- [ ] No secret, generated credential, or private evidence object is committed.

When reporting back, include the commit SHA, test result, build result, live URL, and any remaining demo-only surface.
