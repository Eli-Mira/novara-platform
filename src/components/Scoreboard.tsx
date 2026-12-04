import { useMemo } from 'react';
import type { AuditEntry, Profile, Task } from '../types';
import { completionRate, levelFor, pointsFor, relativeTime, streakFor } from '../lib/score';
import { initials } from '../lib/ui';

export default function Scoreboard({
  profile,
  members,
  tasks,
  audit,
}: {
  profile: Profile;
  members: Profile[];
  tasks: Task[];
  audit: AuditEntry[];
}) {
  const rows = useMemo(
    () => members
      .map((member) => {
        const owned = tasks.filter((task) => task.assigneeId === member.id);
        return {
          member,
          points: pointsFor(audit, member.id),
          streak: streakFor(tasks, member.id),
          rate: completionRate(owned),
          shipped: owned.filter((task) => task.status === 'done').length,
          kudos: audit.filter((entry) => entry.subjectId === member.id && entry.action === 'kudos').length,
        };
      })
      .sort((a, b) => b.points - a.points),
    [members, tasks, audit],
  );
  const max = Math.max(1, ...rows.map((row) => row.points));
  const recent = audit.slice(0, 6);

  return (
    <div className="scoreboard">
      <div className="two-col">
        <section className="panel">
          <div className="row between">
            <div>
              <h2 className="serif">Team standings</h2>
              <p className="small muted">Points come from reviewed work, consistency, and recognised collaboration. Every line links to its reason in the ledger.</p>
            </div>
            <span className="pill">This term</span>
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
                      <strong>{row.member.fullName}</strong>
                      <span className="pill gold-pill">{level.name}</span>
                    </div>
                    <span className="tiny muted">{row.member.major ?? 'Undeclared'} · {row.shipped} shipped · {row.rate}% completion · {row.streak}d streak</span>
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
          <div className="policy-note">
            Rank is context, not consequence. No feature, role, or grade is gated by leaderboard position, and nobody is removed for a low score.
          </div>
        </section>

        <aside className="stack">
          <section className="panel">
            <div className="row between">
              <h2 className="serif">How points are earned</h2>
              <span className="tiny muted">Transparent</span>
            </div>
            <ul className="points-key">
              <li><span>Base</span><span>5 · 10 · 15 · 20 by priority</span></li>
              <li><span>On time</span><span>+5 when finished before the due date</span></li>
              <li><span>Evidence</span><span>+3 when a reviewer sees proof</span></li>
              <li><span>Quality</span><span>+3 after a lead review</span></li>
              <li><span>Consistency</span><span>Shown as a streak; it never inflates points</span></li>
              <li><span>Collaboration</span><span>+2 per kudos; max four kudos a week</span></li>
 <li><span>Learning</span><span>+5 per completed roadmap milestone</span></li>
            </ul>
            <p className="hint">Late work still earns base points — the system never punishes the score for a deadline it did not set.</p>
          </section>

          <section className="panel">
            <div className="row between">
              <h2 className="serif">Recent ledger</h2>
              <span className="tiny muted">{audit.length} entries</span>
            </div>
            {recent.length === 0 ? (
              <p className="small muted">No score events yet. Completed, reviewed tasks appear here automatically.</p>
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
