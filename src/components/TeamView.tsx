import { useMemo, useState } from 'react';
import type { AuditEntry, Profile, Task } from '../types';
import { pointsFor, streakFor } from '../lib/score';
import { initials } from '../lib/ui';

export default function TeamView({
  profile,
  members,
  tasks,
  audit,
  onKudos,
  onGoTasks,
}: {
  profile: Profile;
  members: Profile[];
  tasks: Task[];
  audit: AuditEntry[];
  onKudos: (member: Profile) => void;
  onGoTasks: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [sent, setSent] = useState<string[]>([]);
  const [directoryScope, setDirectoryScope] = useState<'network' | 'team'>('network');
  const invite = 'NOVA-' + (profile.team ?? 'STUDIO').replace(/[^a-z0-9]/gi, '').slice(0, 4).toUpperCase() + '-26';
  const maxPoints = Math.max(1, ...members.map((member) => pointsFor(audit, member.id)));

  const visibleMembers = useMemo(
    () => (directoryScope === 'team' ? members.filter((member) => member.team === profile.team) : members),
    [directoryScope, members, profile.team],
  );

  const rows = useMemo(
    () => visibleMembers.map((member) => {
      const owned = tasks.filter((task) => task.assigneeId === member.id);
      return {
        member,
        points: pointsFor(audit, member.id),
        streak: streakFor(tasks, member.id),
        open: owned.filter((task) => task.status !== 'done').length,
        done: owned.filter((task) => task.status === 'done').length,
        blocked: owned.filter((task) => task.status === 'blocked').length,
      };
    }).sort((a, b) => b.points - a.points),
    [visibleMembers, tasks, audit],
  );

  async function copy() {
    try {
      await navigator.clipboard.writeText(invite);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="team-view">
      <header className="page-head">
        <div>
          <span className="tiny gold">Workspace</span>
          <h1 className="serif">Teams</h1>
          <p className="lede">Small groups, explicit roles, shared accountability. Join one or start your own.</p>
        </div>
        <div className="row">
          <button className="btn ghost" type="button" onClick={() => void copy()}>{copied ? 'Copied' : 'Join with a code'}</button>
          <button className="btn gold" type="button" onClick={onGoTasks}>+ Create a task</button>
        </div>
      </header>

      <section className="panel team-hero">
        <div className="team-crest">{initials(profile.team ?? 'Orbit Studio')}</div>
        <div>
          <span className="tiny gold">Your workspace</span>
          <h2 className="serif">{profile.team ?? 'Orbit Studio'}</h2>
          <p className="small muted">Invite code <code>{invite}</code> · {members.length} members · one shared board</p>
        </div>
        <div className="team-hero-stats">
          <div><strong>{tasks.filter((task) => task.status === 'done').length}</strong><span>shipped</span></div>
          <div><strong>{tasks.filter((task) => task.status === 'review').length}</strong><span>in review</span></div>
          <div><strong>{tasks.filter((task) => task.status === 'blocked').length}</strong><span>blocked</span></div>
        </div>
      </section>

      <div className="two-col">
        <section className="panel" data-reveal>
          <div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h2 className="serif">{directoryScope === 'network' ? 'All students on network' : 'Team roster'}</h2>
              <p className="small muted">Every student across all majors and studios. Recognise real help with kudos.</p>
            </div>
            <div className="seg-toggle" role="group" aria-label="Member scope">
              <button type="button" className={directoryScope === 'network' ? 'on' : ''} onClick={() => setDirectoryScope('network')}>
                All network ({members.length})
              </button>
              <button type="button" className={directoryScope === 'team' ? 'on' : ''} onClick={() => setDirectoryScope('team')}>
                My studio
              </button>
            </div>
          </div>
          <div className="member-list">
            {rows.map(({ member, points, streak, open, done, blocked }) => (
              <div className="member-row" key={member.id}>
                <span className="avatar">{initials(member.fullName)}</span>
                <div className="member-info">
                  <div className="row" style={{ gap: 8 }}>
                    <strong>{member.fullName}{member.id === profile.id ? ' (you)' : ''}</strong>
                    {member.githubHandle && (
                      <a
                        className="tiny gh-handle-link"
                        href={'https://github.com/' + member.githubHandle}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        @{member.githubHandle}
                      </a>
                    )}
                  </div>
                  <span>{member.role} · {member.major ?? 'Undeclared'} · {member.team ?? 'Independent'} · {open} open · {done} shipped</span>
                  <div className="load-bar"><span style={{ width: Math.max(4, (points / maxPoints) * 100) + '%' }} /></div>
                </div>
                <div className="member-numbers">
                  <span><strong>{points}</strong> pts</span>
                  <span>{streak}d streak</span>
                  {blocked > 0 && <span className="blocked-flag">{blocked} blocked</span>}
                </div>
                {member.id !== profile.id && (
                  <button
                    className="btn ghost small"
                    type="button"
                    disabled={sent.includes(member.id)}
                    onClick={() => { setSent((value) => [...value, member.id]); onKudos(member); }}
                  >
                    {sent.includes(member.id) ? 'Sent' : '+ Kudos'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        <aside className="stack">
          <section className="panel">
            <h2 className="serif">How roles work</h2>
            <div className="role-list">
              <div><strong>Lead</strong><p>Creates tasks, reviews work, posts announcements, and unblocks people.</p></div>
              <div><strong>Member</strong><p>Picks up tasks, submits evidence, comments, and sends kudos. No score edits.</p></div>
              <div><strong>Admin</strong><p>Platform support only. Sees the audit ledger; never silently edits scores.</p></div>
            </div>
            <p className="hint">Removing a teammate is never automatic. If a lead leaves, leadership passes to another member instead of deleting the team history.</p>
          </section>

          <section className="panel">
            <h2 className="serif">Team ritual</h2>
            <p className="small muted">Friday, 20 minutes. Three questions, no performance theatre.</p>
            <ul className="plain-list">
              <li><span>01</span> What actually shipped this week?</li>
              <li><span>02</span> What stalled, and who can unblock it?</li>
              <li><span>03</span> What one thing changes next week?</li>
            </ul>
            <button className="btn ghost block small" type="button" onClick={onGoTasks}>Add the retro task</button>
          </section>
        </aside>
      </div>
    </div>
  );
}
