import { useMemo, useRef, useState } from 'react';
import type { DemoState } from '../lib/demoStore';
import { HACKATHON_FORMATS, levelFor, standingsFor } from '../lib/score';
import { useScrollReveal } from '../lib/scrollReveal';
import { initials } from '../lib/ui';
import GitHubLink from './GitHubLink';

export default function PublicNetworkView({
  state,
  onSignIn,
  onGitHubAuth,
}: {
  state: DemoState;
  onSignIn: () => void;
  onGitHubAuth: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [majorFilter, setMajorFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'points' | 'uniqueness' | 'difficulty' | 'effort'>('points');

  useScrollReveal(rootRef, majorFilter + ':' + sortBy);

  const allStandings = useMemo(
    () => standingsFor(state.users, state.tasks, state.sprints, state.audit),
    [state.users, state.tasks, state.sprints, state.audit],
  );

  const majors = useMemo(
    () => ['All', ...Array.from(new Set(state.users.map((user) => user.major ?? 'Other'))).sort()],
    [state.users],
  );

  const filtered = useMemo(() => {
    return allStandings
      .filter((row) => majorFilter === 'All' || (row.member.major ?? 'Other') === majorFilter)
      .sort((a, b) => {
        if (sortBy === 'uniqueness') return b.avgUniqueness - a.avgUniqueness || b.points - a.points;
        if (sortBy === 'difficulty') return b.avgDifficulty - a.avgDifficulty || b.points - a.points;
        if (sortBy === 'effort') return b.avgEffort - a.avgEffort || b.points - a.points;
        return b.points - a.points;
      });
  }, [allStandings, majorFilter, sortBy]);

  const podium = allStandings.slice(0, 3);
  const maxPoints = Math.max(1, ...filtered.map((row) => row.points));
  const liveHackathons = state.sprints.filter((sprint) => sprint.status !== 'closed');
  const shippedTotal = state.tasks.filter((task) => task.status === 'done').length;

  return (
    <div className="public-shell" ref={rootRef}>
      <header className="public-nav">
        <div className="public-nav-inner">
          <div className="brand-mark dark">
            <span className="brand-dot dark">N</span>
            <span>Novara</span>
          </div>
          <nav className="public-nav-links" aria-label="Public sections">
            <a href="#public-leaderboard">Leaderboard</a>
            <a href="#public-hackathons">Hackathons</a>
            <a href="#public-ideas">Projects</a>
          </nav>
          <div className="public-nav-actions">
            <GitHubLink showLabel className="github-credit" />
            <button className="btn ghost small" type="button" onClick={onGitHubAuth}>
              Connect GitHub
            </button>
            <button className="btn gold small" type="button" onClick={onSignIn}>
              Sign in / Join
            </button>
          </div>
        </div>
      </header>

      <section className="public-hero">
        <div className="public-wrap">
          <div className="public-hero-copy" data-reveal>
            <span className="tiny gold">Open student builder network</span>
            <h1 className="serif">
              Build in public. Compete on <em>real</em> shipped work.
            </h1>
            <p className="lede">
              Every major, every studio, one transparent public scoreboard. Points reward difficulty, effort,
              originality, verified GitHub proof, and local hackathon execution.
            </p>
            <div className="public-hero-cta">
              <button className="btn gold" type="button" onClick={onGitHubAuth}>
                Join with your GitHub
              </button>
              <button className="btn ghost light-outline" type="button" onClick={onSignIn}>
                Sign in with email
              </button>
              <GitHubLink showLabel className="github-credit on-dark" />
            </div>
          </div>

          <div className="public-metrics" data-reveal>
            <div>
              <strong>{state.users.length}</strong>
              <span>Students on network</span>
            </div>
            <div>
              <strong>{majors.length - 1}</strong>
              <span>Majors represented</span>
            </div>
            <div>
              <strong>{shippedTotal}</strong>
              <span>Verified builds shipped</span>
            </div>
            <div>
              <strong>{liveHackathons.length}</strong>
              <span>Active local hackathons</span>
            </div>
          </div>
          <a className="scroll-cue" href="#public-leaderboard" aria-label="Scroll to public leaderboard">
            <span>Live standings</span>
            <span className="scroll-nudge" aria-hidden="true">↓</span>
          </a>
        </div>
      </section>

      <main className="public-main public-wrap">
        <section id="public-leaderboard" className="public-section" data-reveal>
          <div className="section-heading">
            <div>
              <span className="tiny gold">Public scoreboard</span>
              <h2 className="serif">Network standings</h2>
              <p className="small muted">
                Open to everyone. Ranked by reviewed delivery, difficulty, effort, uniqueness, GitHub proof, and hackathons.
              </p>
            </div>
            <div className="row">
              <select aria-label="Filter standings by major" value={majorFilter} onChange={(event) => setMajorFilter(event.target.value)}>
                {majors.map((major) => (
                  <option key={major} value={major}>{major === 'All' ? 'All majors' : major}</option>
                ))}
              </select>
              <select aria-label="Sort standings" value={sortBy} onChange={(event) => setSortBy(event.target.value as typeof sortBy)}>
                <option value="points">Sort: Total points</option>
                <option value="uniqueness">Sort: Uniqueness</option>
                <option value="difficulty">Sort: Difficulty</option>
                <option value="effort">Sort: Effort</option>
              </select>
            </div>
          </div>
          <div className="hairline-reveal" data-reveal />

          {podium.length === 0 ? (
            <section className="panel empty-state" data-reveal>
              <h3 className="serif">The #1 spot is open</h3>
              <p className="small muted">
                No fake accounts here. Join with your GitHub or email, ship your first verified build or Light Hack, and open the leaderboard.
              </p>
              <div className="row" style={{ marginTop: 14, justifyContent: 'center' }}>
                <button className="btn gold small" type="button" onClick={onGitHubAuth}>Join with GitHub</button>
                <button className="btn ghost small" type="button" onClick={onSignIn}>Create account</button>
              </div>
            </section>
          ) : (
            <>
              <div className="podium-grid">
                {podium.map((row, index) => {
                  const level = levelFor(row.points);
                  return (
                    <article className={'podium-card rank-' + (index + 1)} key={row.member.id} data-reveal style={{ transitionDelay: index * 80 + 'ms' }}>
                      <div className="row between">
                        <span className="podium-rank">#{index + 1}</span>
                        <span className="pill gold-pill">{level.name}</span>
                      </div>
                      <div className="podium-id">
                        <span className="avatar">{initials(row.member.fullName)}</span>
                        <div>
                          <h3 className="serif">{row.member.fullName}</h3>
                          <span className="tiny muted">{row.member.major ?? 'Student'} · {row.member.team ?? 'Independent'}</span>
                        </div>
                      </div>
                      <div className="podium-score">
                        <strong>{row.points}</strong>
                        <span className="tiny muted">verified pts</span>
                      </div>
                      <div className="dim-pills">
                        <span>Diff {row.avgDifficulty || '—'}/5</span>
                        <span>Effort {row.avgEffort || '—'}/5</span>
                        <span>Unique {row.avgUniqueness || '—'}/5</span>
                      </div>
                      {row.member.githubHandle && (
                        <a
                          className="tiny gh-handle-link"
                          href={'https://github.com/' + row.member.githubHandle}
                          target="_blank"
                          rel="noreferrer noopener"
                        >
                          github.com/{row.member.githubHandle} ↗
                        </a>
                      )}
                    </article>
                  );
                })}
              </div>

              <section className="panel" data-reveal>
                <div className="score-list">
                  {filtered.map((row, index) => {
                    const level = levelFor(row.points);
                    return (
                      <div className="score-row" key={row.member.id}>
                        <span className="rank">{String(index + 1).padStart(2, '0')}</span>
                        <span className="avatar">{initials(row.member.fullName)}</span>
                        <div className="score-info">
                          <div className="score-name">
                            <strong>{row.member.fullName}</strong>
                            <span className="pill gold-pill">{level.name}</span>
                            {row.member.githubHandle && (
                              <a
                                className="tiny gh-handle-link"
                                href={'https://github.com/' + row.member.githubHandle}
                                target="_blank"
                                rel="noreferrer noopener"
                              >
                                @{row.member.githubHandle}
                              </a>
                            )}
                          </div>
                          <span className="tiny muted">
                            {row.member.major ?? 'Undeclared'} · {row.member.team ?? 'Independent'} · {row.shipped} shipped · {row.hackathons} hackathons · Diff {row.avgDifficulty || '—'} · Effort {row.avgEffort || '—'} · Unique {row.avgUniqueness || '—'}
                          </span>
                          <div className="score-bar">
                            <span style={{ width: Math.max(4, (row.points / maxPoints) * 100) + '%' }} />
                          </div>
                        </div>
                        <div className="score-points">
                          <strong>{row.points}</strong>
                          <span>{row.githubProofCount} GH proof</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </section>

        <section id="public-hackathons" className="public-section" data-reveal>
          <div className="section-heading">
            <div>
              <span className="tiny gold">Local hackathons</span>
              <h2 className="serif">Ship fast, get studied, level up</h2>
              <p className="small muted">Light Hacks (2h), Deep Hacks (4–8h), and Review Hacks (1–3h) feeding directly into the public leaderboard.</p>
            </div>
            <button className="btn ghost small" type="button" onClick={onSignIn}>Enter a hackathon</button>
          </div>
          <div className="hairline-reveal" data-reveal />
          <div className="public-card-grid">
            {state.sprints.map((sprint, index) => {
              const format = HACKATHON_FORMATS[sprint.format ?? 'deep'];
              return (
                <article className="panel" key={sprint.id} data-reveal style={{ transitionDelay: index * 70 + 'ms' }}>
                  <div className="row between">
                    <span className="pill gold-pill">{format.label} · {format.duration}</span>
                    <span className="tiny muted">{sprint.status.toUpperCase()}</span>
                  </div>
                  <h3 className="serif" style={{ marginTop: 12, fontSize: '1.5rem' }}>{sprint.name}</h3>
                  <p className="small muted" style={{ marginTop: 6 }}>{sprint.theme}</p>
                  <div className="tag-row" style={{ marginTop: 14 }}>
                    <span className="tag">Up to +{format.maxPoints} pts</span>
                    <span className="tag">{sprint.submissions.length} builds</span>
                    <span className="tag">Code {sprint.joinCode}</span>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section id="public-ideas" className="public-section" data-reveal>
          <div className="section-heading">
            <div>
              <span className="tiny gold">Open campus projects</span>
              <h2 className="serif">Find builders across every major</h2>
              <p className="small muted">Pitch problems, vote on high-conviction scopes, and apply to join student studios.</p>
            </div>
            <button className="btn gold small" type="button" onClick={onSignIn}>Sign in to apply or pitch</button>
          </div>
          <div className="hairline-reveal" data-reveal />
          {state.ideas.length === 0 ? (
            <section className="panel empty-state" data-reveal>
              <h3 className="serif">No projects pitched yet</h3>
              <p className="small muted">Sign in to post the first real campus project and recruit teammates from any major.</p>
            </section>
          ) : (
            <div className="public-card-grid">
              {state.ideas.slice(0, 6).map((idea, index) => (
                <article className="panel" key={idea.id} data-reveal style={{ transitionDelay: index * 60 + 'ms' }}>
                  <div className="row between">
                    <span className="pill">{idea.category}</span>
                    <span className="tiny gold">↑ {idea.votes} votes</span>
                  </div>
                  <h3 className="serif" style={{ marginTop: 12, fontSize: '1.45rem' }}>{idea.title}</h3>
                  <p className="small muted" style={{ marginTop: 6 }}>{idea.body}</p>
                  <div className="tag-row" style={{ marginTop: 12 }}>
                    <span className="tag">{idea.major}</span>
                    {idea.skills.slice(0, 3).map((skill) => (
                      <span className="tag" key={skill}>{skill}</span>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
