import { useState } from 'react';
import type { PortfolioItem, Profile, Sprint, Task } from '../types';
import { relativeTime } from '../lib/score';
import { ValidationError, validatePortfolioItem } from '../lib/validation';

export default function PortfolioView({
  profile,
  items,
  tasks,
  sprints,
  onCreate,
}: {
  profile: Profile;
  items: PortfolioItem[];
  tasks: Task[];
  sprints: Sprint[];
  onCreate: (draft: { title: string; summary: string; skills: string; link: string }) => void;
}) {
  const [open, setOpen] = useState(false);
 const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState({ title: '', summary: '', skills: '', link: '' });
  const shipped = tasks.filter((task) => task.assigneeId === profile.id && task.status === 'done' && task.evidence);
  const published = sprints.flatMap((sprint) => sprint.submissions.filter((submission) => submission.authorId === profile.id && submission.review).map((submission) => ({ sprint, submission })));

  return (
    <section className="panel portfolio-panel">
      <div className="row between">
        <div>
          <span className="tiny gold">PUBLIC PROOF</span>
          <h2 className="serif">Portfolio</h2>
          <p className="small muted">Reviewed work, written for a reader who was not in the room. Nothing here is auto-published.</p>
        </div>
        <button className="btn gold" type="button" onClick={() => { setError(null); setOpen((value) => !value); }}>{open ? 'Close' : '+ Add work'}</button>
      </div>

      {open && (
        <form
          className="stack-form portfolio-form"
          onSubmit={(event) => {
            event.preventDefault();
 try {
 validatePortfolioItem(draft);
 onCreate({ ...draft, title: draft.title.trim(), summary: draft.summary.trim(), link: draft.link.trim() });
 setDraft({ title: '', summary: '', skills: '', link: '' });
 setOpen(false);
 setError(null);
 } catch (err) {
 setError(err instanceof ValidationError ? Object.values(err.fields)[0] ?? err.message : 'Check the portfolio entry.');
 }
          }}
        >
          <div className="form-grid">
            <div className="field">
              <label htmlFor="pf-title">Title</label>
              <input id="pf-title" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="Idea board UX case study" required minLength={3} maxLength={120} />
            </div>
            <div className="field">
              <label htmlFor="pf-link">Link</label>
              <input id="pf-link" type="url" maxLength={500} value={draft.link} onChange={(event) => setDraft({ ...draft, link: event.target.value })} placeholder="https://" />
            </div>
          </div>
          <div className="field">
            <label htmlFor="pf-summary">What changed because of this work?</label>
            <textarea id="pf-summary" value={draft.summary} onChange={(event) => setDraft({ ...draft, summary: event.target.value })} placeholder="Three sentences: the problem, your part, and the result." required minLength={20} maxLength={800} />
          </div>
          <div className="field">
            <label htmlFor="pf-skills">Skills</label>
            <input id="pf-skills" value={draft.skills} onChange={(event) => setDraft({ ...draft, skills: event.target.value })} placeholder="Research, Figma, React" maxLength={240} />
          </div>
 {error && <div className="field-error" role="alert">{error}</div>}
          <div className="modal-actions">
            <button className="btn ghost" type="button" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn gold" type="submit" disabled={!draft.title.trim()}>Save to portfolio</button>
          </div>
        </form>
      )}

      {items.length === 0 ? (
        <div className="empty-portfolio">
          <p className="small muted">No published pieces yet. Your reviewed tasks and sprint submissions are the raw material.</p>
        </div>
      ) : (
        <div className="portfolio-grid">
          {items.map((item) => (
            <article className="portfolio-card" key={item.id}>
              <div className="row between">
                <span className="tiny gold">CASE STUDY</span>
                <span className="tiny muted">{relativeTime(item.createdAt)}</span>
              </div>
              <h3 className="serif">{item.title}</h3>
              <p className="small muted">{item.summary}</p>
              <div className="tag-row">
                {item.skills.map((skill) => <span className="tag" key={skill}>{skill}</span>)}
              </div>
              {item.link && <a className="text-link" href={item.link} target="_blank" rel="noreferrer">Open the work ↗</a>}
            </article>
          ))}
        </div>
      )}

      <div className="proof-foot">
        <span>{shipped.length} shipped tasks with evidence</span>
        <span>{published.length} reviewed sprint submissions</span>
        <span>Visible to your team, not the public web</span>
      </div>
    </section>
  );
}
