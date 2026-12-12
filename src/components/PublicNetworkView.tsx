import { useMemo, useRef, useState } from 'react';
import { usePreferences } from '../context/PreferencesContext';
import type { DemoState } from '../lib/demoStore';
import { HACKATHON_FORMATS, levelFor, standingsFor } from '../lib/score';
import { useScrollReveal } from '../lib/scrollReveal';
import { initials } from '../lib/ui';
import GitHubLink from './GitHubLink';
import NovaraMark from './NovaraMark';
import UtilityControls from './UtilityControls';

export default function PublicNetworkView({
  state,
  onSignIn,
  onGitHubAuth,
}: {
  state: DemoState;
  onSignIn: () => void;
  onGitHubAuth: () => void;
}) {
  const { t } = usePreferences();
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
            <NovaraMark size={34} variant="light" />
            <span>{t('brandName')}</span>
          </div>
          <nav className="public-nav-links" aria-label="Public sections">
            <a href="#public-leaderboard">{t('tabLeaderboard')}</a>
            <a href="#public-hackathons">{t('tabHackathons')}</a>
            <a href="#public-ideas">{t('navProjects')}</a>
          </nav>
          <div className="public-nav-actions">
            <UtilityControls compact />
            <GitHubLink showLabel className="github-credit" />
            <button className="btn ghost small" type="button" onClick={onGitHubAuth}>
              {t('connectGitHub')}
            </button>
            <button className="btn gold small" type="button" onClick={onSignIn}>
              {t('signInOrJoin')}
            </button>
          </div>
        </div>
      </header>

      <section className="public-hero">
        <div className="public-wrap">
          <div className="public-hero-copy" data-reveal>
            <span className="tiny gold">{t('publicEyebrow')}</span>
            <h1 className="serif">
              {t('publicHeroStart')}
              <em>{t('publicHeroEm')}</em>
              {t('publicHeroEnd')}
            </h1>
            <p className="lede">{t('publicHeroSub')}</p>
            <div className="public-hero-cta">
              <button className="btn gold" type="button" onClick={onGitHubAuth}>
                {t('joinWithGitHub')}
              </button>
              <button className="btn ghost light-outline" type="button" onClick={onSignIn}>
                {t('signInWithEmail')}
              </button>
              <GitHubLink showLabel className="github-credit on-dark" />
            </div>
          </div>

          <div className="public-metrics" data-reveal>
            <div>
              <strong>{state.users.length}</strong>
              <span>{t('metricStudents')}</span>
            </div>
            <div>
              <strong>{majors.length - 1}</strong>
              <span>{t('metricMajors')}</span>
            </div>
            <div>
              <strong>{shippedTotal}</strong>
              <span>{t('metricShipped')}</span>
            </div>
            <div>
              <strong>{liveHackathons.length}</strong>
              <span>{t('metricHackathons')}</span>
            </div>
          </div>
          <a className="scroll-cue" href="#public-leaderboard" aria-label={t('liveStandings')}>
            <span>{t('liveStandings')}</span>
            <span className="scroll-nudge" aria-hidden="true">↓</span>
          </a>
        </div>
      </section>

      <main className="public-main public-wrap">
        <section id="public-leaderboard" className="public-section" data-reveal>
          <div className="section-heading">
            <div>
              <span className="tiny gold">{t('publicScoreboardEyebrow')}</span>
              <h2 className="serif">{t('networkStandingsTitle')}</h2>
              <p className="small muted">{t('networkStandingsSub')}</p>
            </div>
            <div className="row">
              <select aria-label={t('allMajors')} value={majorFilter} onChange={(event) => setMajorFilter(event.target.value)}>
                {majors.map((major) => (
                  <option key={major} value={major}>{major === 'All' ? t('allMajors') : major}</option>
                ))}
              </select>
              <select aria-label={t('sortPoints')} value={sortBy} onChange={(event) => setSortBy(event.target.value as typeof sortBy)}>
                <option value="points">{t('sortPrefix')}{t('sortPoints')}</option>
                <option value="uniqueness">{t('sortPrefix')}{t('sortUniqueness')}</option>
                <option value="difficulty">{t('sortPrefix')}{t('sortDifficulty')}</option>
                <option value="effort">{t('sortPrefix')}{t('sortEffort')}</option>
              </select>
            </div>
          </div>
          <div className="hairline-reveal" data-reveal />

          {podium.length === 0 ? (
            <section className="panel empty-state" data-reveal>
              <h3 className="serif">{t('openSpotTitle')}</h3>
              <p className="small muted">{t('openSpotSub')}</p>
              <div className="row" style={{ marginTop: 14, justifyContent: 'center' }}>
                <button className="btn gold small" type="button" onClick={onGitHubAuth}>{t('joinWithGitHub')}</button>
                <button className="btn ghost small" type="button" onClick={onSignIn}>{t('createAccountBtn')}</button>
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
                        <span className="tiny muted">{t('verifiedPts')}</span>
                      </div>
                      <div className="dim-pills">
                        <span>{t('sortDifficulty')} {row.avgDifficulty || '—'}/5</span>
                        <span>{t('sortEffort')} {row.avgEffort || '—'}/5</span>
                        <span>{t('sortUniqueness')} {row.avgUniqueness || '—'}/5</span>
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
                            {row.member.major ?? 'Undeclared'} · {row.member.team ?? 'Independent'} · {row.shipped} · {row.hackathons} {t('tabHackathons')}
                          </span>
                          <div className="score-bar">
                            <span style={{ width: Math.max(4, (row.points / maxPoints) * 100) + '%' }} />
                          </div>
                        </div>
                        <div className="score-points">
                          <strong>{row.points}</strong>
                          <span>{row.githubProofCount} GitHub</span>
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
              <span className="tiny gold">{t('localHackathonsEyebrow')}</span>
              <h2 className="serif">{t('localHackathonsTitle')}</h2>
              <p className="small muted">{t('localHackathonsSub')}</p>
            </div>
            <button className="btn ghost small" type="button" onClick={onSignIn}>{t('enterHackathon')}</button>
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
                    <span className="tag">{t('upToPrefix')}{format.maxPoints} {t('pts')}</span>
                    <span className="tag">{sprint.submissions.length} {t('buildsCount')}</span>
                    <span className="tag">{t('codePrefix')} {sprint.joinCode}</span>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section id="public-ideas" className="public-section" data-reveal>
          <div className="section-heading">
            <div>
              <span className="tiny gold">{t('openProjectsEyebrow')}</span>
              <h2 className="serif">{t('openProjectsTitle')}</h2>
              <p className="small muted">{t('openProjectsSub')}</p>
            </div>
            <button className="btn gold small" type="button" onClick={onSignIn}>{t('signInToApply')}</button>
          </div>
          <div className="hairline-reveal" data-reveal />
          {state.ideas.length === 0 ? (
            <section className="panel empty-state" data-reveal>
              <h3 className="serif">{t('noProjectsYet')}</h3>
              <p className="small muted">{t('noProjectsSub')}</p>
            </section>
          ) : (
            <div className="public-card-grid">
              {state.ideas.slice(0, 6).map((idea, index) => (
                <article className="panel" key={idea.id} data-reveal style={{ transitionDelay: index * 60 + 'ms' }}>
                  <div className="row between">
                    <span className="pill">{idea.category}</span>
                    <span className="tiny gold">↑ {idea.votes} {t('votesCount')}</span>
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
