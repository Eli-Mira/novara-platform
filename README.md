# Novara

Novara is a student project workspace and public leaderboard built for university teams across all majors. Students form teams, ship tasks, run local hackathons, link their GitHub repositories for automated scoring, and track progress on an open scoreboard.

- **Live demo:** https://eli-mira.github.io/novara-platform/
- **Repository:** https://github.com/Eli-Mira/novara-platform
- **Author:** [@Eli-Mira](https://github.com/Eli-Mira)

## Quick start

```bash
npm install
npm run dev
```

The app starts empty by default so new users can sign up with email or GitHub, pick their major, and start using the workspace right away. For quick walkthroughs or presentations, click **Load presentation sample** on the sign-in screen (you can reset back to empty anytime).

In standalone mode, state is saved locally in the browser (`novara_live_v1`). To run with shared multi-user persistence, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to `.env.local` and apply the SQL migrations in `supabase/migrations/`.

## Scripts

```bash
npm run dev      # start local dev server
npm test         # run the Vitest unit test suite
npm run build    # typecheck and build for production
npm run preview  # preview the production build locally
```

## What's inside

- **Public network & leaderboard:** Visible before and after sign-in, with major/team filters, score breakdowns, and an append-only audit ledger so every point change has a recorded reason.
- **Multi-factor scoring:** Combines priority base (5-20), difficulty (0-12), effort (0-8), uniqueness (0-12), evidence (+3), verified GitHub repo proof (+4), on-time delivery (+5), review quality (+3), and published hackathon scores, capped at 65 points per task. Only independent leads or admins can rate and approve work.
- **Local hackathons:** Light (2h), Deep (4-8h), and Review (1-3h) rounds with lifecycle states (`upcoming -> live -> review -> closed`), shared checklists, session logs, and a 5-dimension rubric.
- **GitHub integration & repo judging:** Connect a GitHub account to display public repositories on your profile, sync updates automatically, and submit repos for rubric/LLM evaluation with commit-SHA anti-farming checks.
- **Bilingual & themed UI:** Full English and Arabic (`dir="rtl"`) support plus Light and Dark themes using CSS custom properties, responsive down to 390px mobile.
- **Team workspace:** Recurring tasks (daily/weekly/monthly), project discovery with student applications, announcements, peer kudos (capped at 4/week), retrospectives, learning roadmaps, support/appeal cases, and personal JSON export.

## Database & backend

PostgreSQL migrations live in `supabase/migrations/`:

1. `0001_init.sql` - core tables, triggers, immutable score ledger, RLS policies, and private evidence bucket.
2. `0002_unified_network.sql` - GitHub profile fields, multi-factor task scoring columns, idea applications, support cases, and the public leaderboard view.
3. `0003_security_hardening.sql` - column-level profile update grants, privilege protection trigger, RLS on applications/appeals, and `FOR UPDATE` RPCs.
4. `0004_github_repos_and_rate_limits.sql` - GitHub repository submissions, webhook secrets, and atomic 3-tier rate limiting.
5. `0005_review_loop_fixes.sql` - SQL/client scoring parity, unique sprint submissions, and one-time roadmap milestone awards.

Edge Functions live in `supabase/functions/` (`judge-repo` and `github-sync`), and sample college SQL queries live in `docs/COLLEGE_SQL_DEMO.sql`.

## Deployment

Pushes trigger `.github/workflows/deploy.yml`, which builds the Vite app and deploys it to GitHub Pages. See `docs/SUPABASE_SETUP.md` for wiring a free Supabase project.
