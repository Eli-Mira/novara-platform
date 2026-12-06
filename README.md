# Novara

Novara is a calm, student-first workspace for running real product work: commitments, reviews, evidence, discovery, and healthy progress. It keeps the editorial warmth of the tabletales paper / navy / gold identity and uses a single ochre accent for action.

## Quick start

```bash
npm install
npm run dev
```

Open the local URL and choose **Fill demo admin credentials**, then **Sign in**. Every demo account accepts any password with six or more characters.

| Account | Email | Role |
| --- | --- | --- |
| Mira | admin@novara.local | Admin |
| Alex | alex@novara.local | Member |
| Lina | lina@novara.local | Lead |

Demo projects, ideas, retros, and scores persist to `localStorage` under `novara_demo_v3`. Tasks read and write through `src/lib/taskRepository.ts`: the Supabase adapter when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are present, otherwise the local demo adapter. Without them, Novara stays fully usable offline.

## Scripts

```bash
npm run dev        # local development
npm test        # 49 unit tests
npm run build      # production build
npm run preview    # serve the build
```

## Product surfaces

- **Overview**: deadline radar, workload warning, streaks, focus timer, weekly rhythm.
- **Tasks**: board, priorities, assignees, due dates, recurring goals, evidence, comments, review and approval.
- **Discover**: project and idea board with filters for major, skills, category, and sort.
- **Teams**: roster, announcements, peer kudos, sprint review and retros.
- **Sprints**: sprint lifecycle, submissions, review lines, and decisions.
- **Scores**: public points ledger, levels, badges, and transparent scoring rules.
- **Profile**: skills, goals, portfolio, roadmap, mentorship notes.
- **Alerts**: review queue, deadline risks, and notifications.
- **Admin**: engagement reporting, score adjustments with reasons, audit log, CSV export.

## Rules that matter

- No one approves their own task, including admins.
- No automatic removal for a low score. Low engagement starts a support loop: check-in, workload review, feedback, mentoring, written recovery plan, and admin review.
- Scores are append-only and auditable. Admin adjustments require a reason and appear in the public ledger.
- Kudos are capped at four per week to prevent reciprocal farming.
- Reviewer quality is a fixed **+3**, so scores do not depend on what work looks impressive.

## Docs

- [PRD](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Stakeholder proposal](docs/PROPOSAL.md)
- [Supabase setup and deployment](docs/SUPABASE_SETUP.md)
- [Agent handoff](HANDOFF.md)

## Live site and updates

- GitHub profile: https://github.com/Eli-Mira
- Repository: https://github.com/Eli-Mira/novara-platform
- Live site: https://eli-mira.github.io/novara-platform/

Every push to `main` or an `agent/*` branch rebuilds and deploys the Vite site through `.github/workflows/deploy.yml`. The workflow runs the tests, respects the Pages base path, and copies `index.html` to `404.html` for direct links. No dashboard or secrets are exposed; the client uses the demo adapter unless Supabase environment variables are provided at build time.

## Free deployment

Supabase Free for Postgres, Auth, Storage, and Realtime; Vercel Hobby for the Vite build. The full checklist, RLS notes, and SQL commands are in [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md).
