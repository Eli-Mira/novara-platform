import { useMemo, useState, type FormEvent } from 'react';
import type { AuditEntry, Profile, SupportCase, Task } from '../types';
import { completionRate, pointsFor, relativeTime, streakFor } from '../lib/score';
import { initials } from '../lib/ui';

type AdminTab = 'overview' | 'support' | 'audit';

export default function AdminView({
  profile,
  members,
  tasks,
  audit,
  supportCases,
  onCheckIn,
  onResolveCase,
  onAdjust,
  onExport,
}: {
  profile: Profile;
  members: Profile[];
  tasks: Task[];
  audit: AuditEntry[];
  supportCases: SupportCase[];
  onCheckIn: (member: Profile, note: string) => void;
  onResolveCase: (id: string, status: SupportCase['status'], resolution: string) => void;
  onAdjust: (member: Profile, delta: number, reason: string) => void;
  onExport: () => void;
}) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [note, setNote] = useState<Record<string, string>>({});
  const [resolutions, setResolutions] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<string[]>([]);
  const [adjustFor, setAdjustFor] = useState(members[1]?.id ?? members[0]?.id ?? '');
  const [delta, setDelta] = useState('5');
  const [reason, setReason] = useState('');

  const support = useMemo(() => {
    return members.map((member) => {
      const owned = tasks.filter((task) => task.assigneeId === member.id);
      const blocked = owned.filter((task) => task.status === 'blocked');
      const overdue = owned.filter((task) => task.status !== 'done' && task.dueDate && task.dueDate < new Date().toISOString().slice(0, 10));
      const points = pointsFor(audit, member.id);
      const signals: string[] = [];
      if (blocked.length > 0) signals.push(blocked.length + ' blocked task' + (blocked.length > 1 ? 's' : ''));
      if (overdue.length > 0) signals.push(overdue.length + ' overdue');
      if (points < 10 && owned.length > 0) signals.push('low score signal');
      if (owned.length === 0) signals.push('no work assigned');
      return { member, points, signals, open: owned.filter((task) => task.status !== 'done').length };
    }).filter((entry) => entry.signals.length > 0);
  }, [members, tasks, audit]);

  const queue = tasks.filter((task) => task.status === 'review');
  const avg = members.length ? Math.round(members.reduce((sum, member) => sum + pointsFor(audit, member.id), 0) / members.length) : 0;

  function adjust(event: FormEvent) {
    event.preventDefault();
    const member = members.find((item) => item.id === adjustFor);
    const value = Number(delta);
    if (!member || !reason.trim() || !Number.isFinite(value) || value === 0) return;
    onAdjust(member, Math.trunc(value), reason.trim());
    setReason('');
  }

  return (
    <div className="admin-view">
      <header className="page-head">
        <div>
          <span className="tiny gold">Admin</span>
          <h1 className="serif">Platform health</h1>
          <p className="lede">Support signals, the review queue, and every score change — visible and reversible only through the ledger.</p>
        </div>
        <button className="btn ghost" type="button" onClick={onExport}>Export report ↓</button>
      </header>

      <div className="coach-banner">
        <span aria-hidden="true">✧</span>
        <p><strong>Coach-first policy.</strong> Scores are a coaching signal, not a verdict. Novara never removes a student automatically. A low score starts a support loop: check-in, workload review, mentoring, a written recovery plan, and only then an admin review.</p>
      </div>

      <div className="admin-tabs" role="tablist" aria-label="Admin sections">
        {[
          { id: 'overview' as const, label: 'Overview' },
          { id: 'support' as const, label: 'Support & Appeals', count: support.length + supportCases.filter((item) => item.status !== 'resolved').length },
          { id: 'audit' as const, label: 'Audit log', count: audit.length },
        ].map((item) => (
          <button
            key={item.id}
            role="tab"
            aria-selected={tab === item.id}
            className={tab === item.id ? 'on' : ''}
            type="button"
            onClick={() => setTab(item.id)}
          >
            {item.label}{item.count !== undefined ? ' ' + item.count : ''}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <>
          <div className="stat-grid admin-stats">
            <div className="stat-card"><span className="tiny muted">Students</span><strong>{members.length}</strong><p>{members.filter((member) => tasks.some((task) => task.assigneeId === member.id)).length} active on the board</p></div>
            <div className="stat-card"><span className="tiny muted">Completion</span><strong>{completionRate(tasks)}%</strong><p>{tasks.filter((task) => task.status === 'done').length} shipped · {tasks.length} total</p></div>
            <div className="stat-card"><span className="tiny muted">Pending reviews</span><strong>{queue.length}</strong><p>Waiting on a reviewer</p></div>
            <div className="stat-card"><span className="tiny muted">Average points</span><strong>{avg}</strong><p>Across the workspace</p></div>
          </div>

          <div className="two-col">
            <section className="panel">
              <div className="row between">
                <div>
                  <h2 className="serif">Review queue</h2>
                  <p className="small muted">Submissions wait for a reviewer before points. Leads and admins can approve; no one approves their own work.</p>
                </div>
                <span className="count-badge">{queue.length} waiting</span>
              </div>
              {queue.length === 0 ? (
                <div className="empty-state compact"><span className="empty-icon">✓</span><strong>Queue clear</strong><p>No submissions are waiting on a human decision.</p></div>
              ) : (
                <div className="queue-list">
                  {queue.map((task) => (
                    <div className="queue-row" key={task.id}>
                      <span className="avatar xs">{initials(task.assigneeName ?? 'Open')}</span>
                      <div><strong>{task.title}</strong><span className="small muted">{task.assigneeName} · {task.priority} · revieweable now</span></div>
                      <span className="pill">{task.evidence ? 'evidence ✓' : 'no evidence'}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="panel">
              <div className="row between">
                <div>
                  <h2 className="serif">Support signals</h2>
                  <p className="small muted">Signals open a conversation. They are never an automatic penalty.</p>
                </div>
              </div>
              {support.length === 0 ? (
                <div className="empty-state compact"><span className="empty-icon">◌</span><strong>No support signals</strong><p>Everyone has a clear next step and no blocked work.</p></div>
              ) : (
                <div className="support-list">
                  {support.slice(0, 4).map(({ member, points, signals }) => (
                    <div className="support-row" key={member.id}>
                      <span className="avatar xs">{initials(member.fullName)}</span>
                      <div><strong>{member.fullName}</strong><span className="small muted">{signals.join(' · ')} · {points} pts</span></div>
                      <button className="btn ghost small" type="button" onClick={() => { setTab('support'); setNote((value) => ({ ...value, [member.id]: value[member.id] ?? '' })); }}>Review</button>
                    </div>
                  ))}
                </div>
              )}
              <div className="policy-note">No automatic removal. Any removal decision requires a documented recovery plan and a human review.</div>
            </section>
          </div>

          <section className="panel">
            <div className="row between">
              <h2 className="serif">Recent changes</h2>
              <button className="text-link" type="button" onClick={() => setTab('audit')}>Full ledger</button>
            </div>
            <div className="ledger">
              {audit.slice(0, 5).map((entry) => (
                <div className="ledger-row" key={entry.id}>
                  <span className={'delta' + (entry.delta < 0 ? ' neg' : '')}>{entry.delta > 0 ? '+' : ''}{entry.delta}</span>
                  <div>
                    <strong>{entry.subjectName} · {entry.action.replace('_', ' ')}</strong>
                    <p>{entry.reason}</p>
                    <span className="tiny muted">By {entry.actorName} · {relativeTime(entry.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {tab === 'support' && (
        <div className="two-col">
          <section className="panel">
            <h2 className="serif">Support loop</h2>
            <p className="small muted">A check-in sends a private notification and records the action. It never changes the score.</p>
            <div className="support-loop">
              {support.length === 0 && <div className="empty-state">No member currently needs a support signal.</div>}
              {support.map(({ member, points, signals }) => (
                <div className="support-card" key={member.id}>
                  <div className="row between">
                    <span className="task-owner"><span className="avatar xs">{initials(member.fullName)}</span><strong>{member.fullName}</strong></span>
                    <span className="pill">{points} pts · {streakFor(tasks, member.id)}d</span>
                  </div>
                  <p className="small muted">Signals: {signals.join(' · ')}</p>
                  <textarea
                    aria-label={'Check-in note for ' + member.fullName}
                    value={note[member.id] ?? ''}
                    onChange={(event) => setNote((value) => ({ ...value, [member.id]: event.target.value }))}
                    placeholder={'What would help? Offer a specific next step, not a verdict.'}
                  />
                  <div className="row between">
                    <span className="hint">Visible to the member. No score penalty.</span>
                    <button
                      className="btn small"
                      type="button"
                      disabled={checked.includes(member.id) || !(note[member.id] ?? '').trim()}
                      onClick={() => { setChecked((value) => [...value, member.id]); onCheckIn(member, (note[member.id] ?? '').trim()); }}
                    >
                      {checked.includes(member.id) ? 'Check-in sent' : 'Send check-in'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <aside className="stack">
            <section className="panel">
              <div className="row between">
                <h2 className="serif">Student appeals &amp; help</h2>
                <span className="tiny muted">{supportCases.filter((item) => item.status !== 'resolved').length} open</span>
              </div>
              {supportCases.length === 0 ? (
                <p className="small muted">No student cases submitted yet.</p>
              ) : (
                <div className="support-loop" style={{ marginTop: 10 }}>
                  {supportCases.map((item) => (
                    <div className="support-card" key={item.id}>
                      <div className="row between">
                        <strong>{item.subject}</strong>
                        <span className="pill">{item.status.replace('_', ' ')}</span>
                      </div>
                      <p className="tiny muted">{item.authorName} · {item.kind.replace('_', ' ')} · {relativeTime(item.createdAt)}</p>
                      <p className="small">{item.details}</p>
                      {item.status !== 'resolved' ? (
                        <>
                          <input
                            aria-label={'Resolution note for ' + item.subject}
                            value={resolutions[item.id] ?? ''}
                            onChange={(event) => setResolutions((prev) => ({ ...prev, [item.id]: event.target.value }))}
                            placeholder="Write the decision or coaching note..."
                          />
                          <div className="row">
                            <button
                              className="btn ghost small"
                              type="button"
                              onClick={() => onResolveCase(item.id, 'in_review', (resolutions[item.id] ?? '').trim() || 'Under review.')}
                            >
                              Mark in review
                            </button>
                            <button
                              className="btn gold small"
                              type="button"
                              disabled={!(resolutions[item.id] ?? '').trim()}
                              onClick={() => onResolveCase(item.id, 'resolved', (resolutions[item.id] ?? '').trim())}
                            >
                              Resolve case
                            </button>
                          </div>
                        </>
                      ) : (
                        <p className="hint">Resolved by {item.resolvedBy}: {item.resolution}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="panel">
              <h2 className="serif">Adjust a score</h2>
              <p className="small muted">Every adjustment needs a reason and appears in the public ledger. Negative adjustments require the same review.</p>
              <form onSubmit={adjust}>
                <div className="field">
                  <label htmlFor="adjust-member">Member</label>
                  <select id="adjust-member" value={adjustFor} onChange={(event) => setAdjustFor(event.target.value)}>
                    {members.filter((member) => member.id !== profile.id).map((member) => <option key={member.id} value={member.id}>{member.fullName}</option>)}
                  </select>
                </div>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="adjust-delta">Points</label>
                    <input id="adjust-delta" type="number" value={delta} onChange={(event) => setDelta(event.target.value)} />
                  </div>
                  <div className="field">
                    <label htmlFor="adjust-reason">Reason</label>
                    <input id="adjust-reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Reviewed evidence for..." />
                  </div>
                </div>
                <button className="btn gold block" type="submit" disabled={!reason.trim()}>Record adjustment</button>
              </form>
            </section>
            <section className="panel">
              <h2 className="serif">Removal policy</h2>
              <ol className="policy-steps">
                <li>Warning and a written note</li>
                <li>Feedback and a workload review</li>
                <li>Mentoring or a recovery plan</li>
                <li>Admin review with the member present</li>
                <li>Only then, a documented decision</li>
              </ol>
            </section>
          </aside>
        </div>
      )}

      {tab === 'audit' && (
        <section className="panel">
          <div className="row between">
            <div>
              <h2 className="serif">Audit ledger</h2>
              <p className="small muted">Append-only in the product. Edits are corrections, not deletions, and always carry a reason.</p>
            </div>
            <button className="btn ghost small" type="button" onClick={onExport}>Export CSV</button>
          </div>
          <div className="ledger-table" role="table" aria-label="Score audit ledger">
            <div className="ledger-table-head" role="row">
              <span role="columnheader">When</span><span role="columnheader">Member</span><span role="columnheader">Action</span><span role="columnheader">Points</span><span role="columnheader">Reason</span><span role="columnheader">Actor</span>
            </div>
            {audit.map((entry) => (
              <div className="ledger-table-row" role="row" key={entry.id}>
                <span role="cell" className="tiny muted">{relativeTime(entry.createdAt)}</span>
                <span role="cell">{entry.subjectName}</span>
                <span role="cell">{entry.action.replace('_', ' ')}</span>
                <span role="cell" className={'delta' + (entry.delta < 0 ? ' neg' : '')}>{entry.delta > 0 ? '+' : ''}{entry.delta}</span>
                <span role="cell" className="small">{entry.reason}</span>
                <span role="cell" className="tiny muted">{entry.actorName}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
