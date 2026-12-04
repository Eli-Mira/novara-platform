import { useState } from 'react';
import type { Announcement, Profile, Retro, Sprint } from '../types';
import { relativeTime } from '../lib/score';
import { ValidationError, validateRetro } from '../lib/validation';

export default function TeamRoom({
  profile,
  retros,
  announcements,
  sprints,
  onCreateRetro,
  onToggleAction,
  onAnnounce,
}: {
  profile: Profile;
  retros: Retro[];
  announcements: Announcement[];
  sprints: Sprint[];
  onCreateRetro: (draft: { keep: string; drop: string; try: string; action: string }) => void;
  onToggleAction: (retroId: string, actionId: string) => void;
  onAnnounce: (draft: { title: string; body: string; tier: Announcement['tier'] }) => void;
}) {
  const canPost = profile.role !== 'member';
  const [retro, setRetro] = useState({ keep: '', drop: '', try: '', action: '' });
 const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState({ title: '', body: '', tier: 'info' as Announcement['tier'] });
  const liveSprint = sprints.find((sprint) => sprint.status === 'live');
  const openActions = retros.flatMap((entry) => entry.actions).filter((action) => !action.done).length;

  return (
    <div className="team-room">
      <div className="two-col">
        <section className="panel">
          <div className="row between">
            <div>
              <span className="tiny gold">TEAM RITUAL</span>
              <h2 className="serif">Retrospectives</h2>
              <p className="small muted">Keep, drop, try — one owned action each cycle. Past actions stay visible until they are closed.</p>
            </div>
            <span className="pill">{openActions} open actions</span>
          </div>

          <form
            className="retro-form"
            onSubmit={(event) => {
              event.preventDefault();
 try {
 validateRetro(retro);
 onCreateRetro(retro);
 setRetro({ keep: '', drop: '', try: '', action: '' });
 setError(null);
 } catch (err) {
 setError(err instanceof ValidationError ? Object.values(err.fields)[0] ?? err.message : 'Complete the retro before logging it.');
 }
            }}
          >
            <div className="retro-grid">
              <div className="field">
                <label htmlFor="retro-keep">Keep</label>
                <textarea id="retro-keep" value={retro.keep} onChange={(event) => setRetro({ ...retro, keep: event.target.value })} placeholder="What worked, specifically?" rows={3} required minLength={3} maxLength={600} />
              </div>
              <div className="field">
                <label htmlFor="retro-drop">Drop</label>
                <textarea id="retro-drop" value={retro.drop} onChange={(event) => setRetro({ ...retro, drop: event.target.value })} placeholder="What cost more than it returned?" rows={3} required minLength={3} maxLength={600} />
              </div>
              <div className="field">
                <label htmlFor="retro-try">Try</label>
                <textarea id="retro-try" value={retro.try} onChange={(event) => setRetro({ ...retro, try: event.target.value })} placeholder="One change for the next cycle." rows={3} required minLength={3} maxLength={600} />
              </div>
            </div>
 {error && <div className="field-error" role="alert">{error}</div>}
            <div className="retro-action-row">
              <label htmlFor="retro-action">One owned action</label>
              <input id="retro-action" value={retro.action} onChange={(event) => setRetro({ ...retro, action: event.target.value })} placeholder="Write the definition of done before kickoff — owner you" />
              <button className="btn gold" type="submit">Log retro</button>
            </div>
          </form>

          <div className="retro-list">
            {retros.length === 0 ? (
              <p className="small muted">No retros yet. Fifteen minutes after the next sprint is enough.</p>
            ) : retros.map((entry) => (
              <article className="retro-card" key={entry.id}>
                <div className="row between">
                  <strong>{entry.authorName}</strong>
                  <span className="tiny muted">{relativeTime(entry.createdAt)}{entry.sprintId && liveSprint ? ' · ' + liveSprint.name : ''}</span>
                </div>
                <div className="retro-tags">
                  {entry.keep && <p><span className="retro-key keep">KEEP</span>{entry.keep}</p>}
                  {entry.drop && <p><span className="retro-key drop">DROP</span>{entry.drop}</p>}
                  {entry.try && <p><span className="retro-key try">TRY</span>{entry.try}</p>}
                </div>
                {entry.actions.length > 0 && (
                  <div className="retro-actions">
                    {entry.actions.map((action) => (
                      <label className={'retro-action' + (action.done ? ' done' : '')} key={action.id}>
                        <input type="checkbox" checked={action.done} onChange={() => onToggleAction(entry.id, action.id)} />
                        <span>{action.text}</span>
                        {action.ownerName && <span className="tiny muted">{action.ownerName}</span>}
                      </label>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>

        <aside className="stack">
          <section className="panel">
            <div className="row between">
              <h2 className="serif">Announcements</h2>
              <span className="tiny muted">{announcements.length}</span>
            </div>
            {announcements.length === 0 ? (
              <p className="small muted">No announcements yet.</p>
            ) : (
              <div className="announcement-list">
                {announcements.map((item) => (
                  <article className={'announcement tier-' + item.tier} key={item.id}>
                    <span className="tiny gold">{item.tier === 'celebration' ? 'CELEBRATION' : item.tier === 'action' ? 'ACTION' : 'NOTE'}</span>
                    <strong>{item.title}</strong>
                    <p className="small">{item.body}</p>
                    <span className="tiny muted">{item.authorName} · {relativeTime(item.createdAt)}</span>
                  </article>
                ))}
              </div>
            )}
          </section>

          {canPost && (
            <form
              className="panel inline-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (!announcement.title.trim()) return;
                onAnnounce(announcement);
                setAnnouncement({ title: '', body: '', tier: 'info' });
              }}
            >
              <h3 className="serif">Post an announcement</h3>
              <div className="field">
                <label htmlFor="an-title">Title</label>
                <input id="an-title" required maxLength={120} value={announcement.title} onChange={(event) => setAnnouncement({ ...announcement, title: event.target.value })} placeholder="Sprint review moved to Friday" />
              </div>
              <div className="field">
                <label htmlFor="an-body">Message</label>
                <textarea id="an-body" required maxLength={500} value={announcement.body} onChange={(event) => setAnnouncement({ ...announcement, body: event.target.value })} placeholder="What changed, and what people should do." rows={3} />
              </div>
              <div className="field">
                <label htmlFor="an-tier">Kind</label>
                <select id="an-tier" value={announcement.tier} onChange={(event) => setAnnouncement({ ...announcement, tier: event.target.value as Announcement['tier'] })}>
                  <option value="info">Note</option>
                  <option value="action">Action needed</option>
                  <option value="celebration">Celebration</option>
                </select>
              </div>
              <div className="modal-actions">
                <button className="btn outline" type="submit" disabled={!announcement.title.trim()}>Post</button>
              </div>
            </form>
          )}

          <section className="panel mentor-card">
            <span className="tiny gold">MENTORSHIP</span>
            <h2 className="serif">Matched, not assigned</h2>
            <p className="small muted">Mentors are suggested by overlapping goals and complementary skills. Either side can decline without it becoming a performance issue.</p>
            <div className="mentor-match">
              <span className="avatar">LF</span>
              <div><strong>Lina Farouk</strong><span className="tiny muted">Design systems · 2 years ahead · goal overlap: product ownership</span></div>
            </div>
            <div className="tag-row">
              <span className="tag">Weekly 20 min</span>
              <span className="tag">No score impact</span>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
