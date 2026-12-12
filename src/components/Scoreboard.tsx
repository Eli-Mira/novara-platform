import { useMemo, useState } from 'react';
import { usePreferences } from '../context/PreferencesContext';
import type { AuditEntry, Profile, Sprint, Task } from '../types';
import { levelFor, MAX_TASK_REWARD, relativeTime, standingsFor } from '../lib/score';
import { initials } from '../lib/ui';

type SortKey = 'points' | 'uniqueness' | 'difficulty' | 'effort' | 'hackathons';

export default function Scoreboard({
  profile,
  members,
  tasks,
  sprints,
  audit,
  onOpenAppeal,
}: {
  profile: Profile;
  members: Profile[];
  tasks: Task[];
  sprints: Sprint[];
  audit: AuditEntry[];
  onOpenAppeal?: () => void;
}) {
  const { t } = usePreferences();
  const [scope, setScope] = useState<'network' | 'team'>('network');
  const [majorFilter, setMajorFilter] = useState('All');
  const [sortBy, setSortBy] = useState<SortKey>('points');

  const allRows = useMemo(
    () => standingsFor(members, tasks, sprints, audit),
    [members, tasks, sprints, audit],
  );

  const majors = useMemo(
    () => ['All', ...Array.from(new Set(members.map((member) => member.major ?? 'Undeclared'))).sort()],
    [members],
  );

  const rows = useMemo(() => {
    return allRows
      .filter((row) => (scope === 'team' ? row.member.team === profile.team : true))
      .filter((row) => majorFilter === 'All' || (row.member.major ?? 'Undeclared') === majorFilter)
      .sort((a, b) => {
        if (sortBy === 'uniqueness') return b.avgUniqueness - a.avgUniqueness || b.points - a.points;
        if (sortBy === 'difficulty') return b.avgDifficulty - a.avgDifficulty || b.points - a.points;
        if (sortBy === 'effort') return b.avgEffort - a.avgEffort || b.points - a.points;
        if (sortBy === 'hackathons') return b.hackathons - a.hackathons || b.points - a.points;
        return b.points - a.points;
      });
  }, [allRows, scope, profile.team, majorFilter, sortBy]);

  const podium = rows.slice(0, 3);
  const max = Math.max(1, ...rows.map((row) => row.points));
  const recent = audit.slice(0, 8);

  return (
    <div className="scoreboard">
      {podium.length > 0 && (
        <div className="podium-grid" data-reveal>
          {podium.map((row, index) => {
            const level = levelFor(row.points);
            return (
              <article
                className={'podium-card rank-' + (index + 1) + (row.member.id === profile.id ? ' me' : '')}
                key={row.member.id}
              >
                <div className="row between">
                  <span className="podium-rank">#{index + 1}</span>
                  <span className="pill gold-pill">{level.name}</span>
                </div>
                <div className="podium-id">
                  <span className="avatar">{initials(row.member.fullName)}</span>
                  <div>
                    <h3 className="serif">{row.member.fullName}</h3>
                    <span className="tiny muted">
                      {row.member.major ?? 'Undeclared'} · {row.member.team ?? 'Independent'}
                    </span>
                  </div>
                </div>
                <div className="podium-score">
                  <strong>{row.points}</strong>
                  <span className="tiny muted">public pts</span>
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
                    @{row.member.githubHandle} ↗
                  </a>
                )}
              </article>
            );
          })}
        </div>
      )}

      <div className="two-col">
        <section className="panel" data-reveal>
          <div className="row between" style={{ flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h2 className="serif">{t('publicLeaderboardHeading')}</h2>
              <p className="small muted">{t('publicLeaderboardSub')}</p>
            </div>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <div className="seg-toggle" role="group" aria-label="Leaderboard scope">
                <button type="button" className={scope === 'network' ? 'on' : ''} onClick={() => setScope('network')}>
                  {t('allStudents')} ({members.length})
                </button>
                <button type="button" className={scope === 'team' ? 'on' : ''} onClick={() => setScope('team')}>
                  {t('myTeam')}
                </button>
              </div>
              <select aria-label={t('allMajors')} value={majorFilter} onChange={(event) => setMajorFilter(event.target.value)}>
                {majors.map((major) => (
                  <option key={major} value={major}>{major === 'All' ? t('allMajors') : major}</option>
                ))}
              </select>
              <select aria-label={t('sortPoints')} value={sortBy} onChange={(event) => setSortBy(event.target.value as SortKey)}>
                <option value="points">{t('sortPoints')}</option>
                <option value="uniqueness">{t('sortUniqueness')}</option>
                <option value="difficulty">{t('sortDifficulty')}</option>
                <option value="effort">{t('sortEffort')}</option>
                <option value="hackathons">{t('sortHackathons')}</option>
              </select>
            </div>
          </div>

          <div className="score-list">
            {rows.map((row, index) => {
              const level = levelFor(row.points);
              return (
                <div className={'score-row' + (row.member.id === profile.id ? ' me' : '')} key={row.member.id}>
                  <span className="rank">{String(index + 1).padStart(2, '0')}</span>
                  <span className="avatar">{initials(row.member.fullName)}</span>
                  <div className="score-info">
                    <div className="score-name">
                      <strong>{row.member.fullName}{row.member.id === profile.id ? ' (you)' : ''}</strong>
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
                      {row.member.major ?? 'Undeclared'} · {row.member.team ?? 'Independent'} · {row.shipped} shipped · {row.hackathons} hackathons · {row.streak}d streak
                    </span>
                    <div className="dim-pills compact">
                      <span>Diff {row.avgDifficulty || '—'}/5</span>
                      <span>Effort {row.avgEffort || '—'}/5</span>
                      <span>Unique {row.avgUniqueness || '—'}/5</span>
                      {row.githubProofCount > 0 && <span>{row.githubProofCount} GH proof</span>}
                    </div>
                    <div className="score-bar"><span style={{ width: Math.max(3, (row.points / max) * 100) + '%' }} /></div>
                  </div>
                  <div className="score-points">
                    <strong>{row.points}</strong>
                    <span>{row.kudos} kudos</span>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="policy-note row between">
            <span>High competition, transparent math. Nobody is ever auto-removed for a low rank — disputes go through audited appeals.</span>
            {onOpenAppeal && (
              <button className="btn ghost small" type="button" onClick={onOpenAppeal}>
                {t('appealScore')}
              </button>
            )}
          </div>
        </section>

        <aside className="stack">
          <section className="panel" data-reveal>
            <div className="row between">
              <h2 className="serif">{t('multiFactorScoring')}</h2>
              <span className="tiny muted">Cap {MAX_TASK_REWARD}/task</span>
            </div>
            <ul className="points-key">
              <li><span>Priority base</span><span>5 · 10 · 15 · 20</span></li>
              <li><span>Difficulty (1–5)</span><span>+0 to +12 pts</span></li>
              <li><span>Effort depth (1–5)</span><span>+0 to +8 pts</span></li>
              <li><span>Uniqueness (1–5)</span><span>+0 to +12 pts</span></li>
              <li><span>Evidence + GitHub proof</span><span>+3 evidence · +4 repo URL</span></li>
              <li><span>On time + review quality</span><span>+5 timely · +3 reviewed</span></li>
              <li><span>Local Hackathons</span><span>Light ≤25 · Review ≤30 · Deep ≤45</span></li>
              <li><span>Peer kudos &amp; roadmaps</span><span>+2 kudos (4/wk) · +5 milestone</span></li>
            </ul>
            <p className="hint">No self-approval, even for admins. Original, difficult, well-evidenced builds rise fastest.</p>
          </section>

          <section className="panel" data-reveal>
            <div className="row between">
              <h2 className="serif">{t('publicAuditLedger')}</h2>
              <span className="tiny muted">{audit.length}</span>
            </div>
            {recent.length === 0 ? (
              <p className="small muted">No score events yet. Completed, reviewed builds appear here automatically.</p>
            ) : (
              <div className="audit-mini">
                {recent.map((entry) => (
                  <div className="audit-mini-row" key={entry.id}>
                    <span className={'delta' + (entry.delta < 0 ? ' neg' : '')}>{entry.delta > 0 ? '+' : ''}{entry.delta}</span>
                    <span><strong>{entry.subjectName}</strong><span>{entry.reason}</span></span>
                    <span className="tiny muted">{relativeTime(entry.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
