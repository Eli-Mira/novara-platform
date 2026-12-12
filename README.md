# Novara

Novara is an open, competitive student builder network across all majors. Students ship real tasks, compete in local Light, Deep, and Review Hackathons, link their GitHub accounts and repositories as proof, and climb a transparent public leaderboard weighted by difficulty, effort, and uniqueness.

## Live site

- Live app: https://eli-mira.github.io/novara-platform/
- Repository: https://github.com/Eli-Mira/novara-platform
- Creator: https://github.com/Eli-Mira

## Quick start

```bash
npm install
npm run dev
```

Visitors can browse the **public leaderboard, open campus projects, and local hackathons** without an account, or sign in via email or **Continue with GitHub**. In local demo mode, choose **Fill demo admin credentials** and **Sign in** (or enter any GitHub handle to join immediately).

| Account | Email | Role |
| --- | --- | --- |
| Mira Admin | admin@novara.local | Admin |
| Lina Farouk | lina@novara.local | Lead |
| Alex Hassan | alex@novara.local | Member |

Demo data persists to `localStorage` under `novara_demo_v4`. Tasks read and write through `src/lib/taskRepository.ts`: the Supabase adapter when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured, otherwise the local demo adapter.

## Scripts

```bash
npm run dev      # local development
npm test         # 56 unit tests
npm run build    # TypeScript check + production build
npm run preview  # serve production build locally
```

## Core features

- **Public Network & Competitive Leaderboard**: Open to every student and major before and after login. Top-3 podium, major/team filters, dimension breakdowns, and an append-only public audit ledger.
- **Multi-Factor Scoring**: Rewards priority base (5–20), difficulty (0–12), effort (0–8), uniqueness (0–12), evidence (+3), verified GitHub repo proof (+4), timeliness (+5), reviewed quality (+3), and published local hackathon scores (Light ≤25, Review ≤30, Deep ≤45), capped at 65 points per task.
- **Local Hackathons**: Light Hack (2h), Deep Hack (4–8h), and Review Hack (1–3h) with lifecycle states (`upcoming → live → review → closed`), closed archive, shared Definition-of-Done checklist, session logs (outcome, lessons, next action), and a deterministic 5-dimension study rubric.
- **GitHub Auth & Account Linking**: Dedicated `Eli-Mira` creator link alongside student GitHub authentication, profile linking, and verified repository proof on tasks and hackathon builds.
- **Open Project Discovery & Applications**: Cross-major idea board with voting, skill/major matching, and student applications (apply with role & pitch; author/lead accept or decline).
- **Team Workspace & Growth**: Tasks with daily/weekly/monthly recurrence, focus timer, deadline radar, announcements, peer kudos (4/week cap), retros, roadmaps, portfolios, support & score appeals, and personal JSON data export.

## Deployment

Every push to `main` or `agent/*` runs tests and deploys the production build to GitHub Pages via `.github/workflows/deploy.yml`. To move from demo mode to live multi-student persistence, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from a free Supabase project and apply `supabase/migrations/0001_init.sql`.
