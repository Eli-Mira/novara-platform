import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Idea, IdeaApplication, Profile } from '../types';
import { initials } from '../lib/ui';
import { cleanText, ValidationError, validateIdea, validateIdeaApplication } from '../lib/validation';

export interface IdeaDraft {
  title: string;
  body: string;
  category: string;
  major: string;
  skills: string;
}

const categories = ['Web apps', 'AI / ML', 'Mobile', 'Cybersecurity', 'Open source', 'Hackathon MVPs', 'Research'];
const majors = ['Computer Science', 'Data Science', 'Design', 'Business', 'Engineering', 'Medicine', 'Law', 'Humanities', 'Other'];
const empty: IdeaDraft = { title: '', body: '', category: 'Web apps', major: 'Computer Science', skills: '' };

export default function IdeaBoard({
  ideas,
  profile,
  onVote,
  onCreate,
  onStatus,
  onApply,
  onDecideApplication,
}: {
  ideas: Idea[];
  profile: Profile;
  onVote: (id: string) => void;
  onCreate: (draft: IdeaDraft) => void;
  onStatus: (id: string, status: Idea['status']) => void;
  onApply: (ideaId: string, draft: { role: string; note: string }) => void;
  onDecideApplication: (ideaId: string, applicationId: string, status: IdeaApplication['status']) => void;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [applyingTo, setApplyingTo] = useState<string | null>(null);
  const [appDraft, setAppDraft] = useState({ role: '', note: '' });
  const [appError, setAppError] = useState<string | null>(null);
  const [draft, setDraft] = useState<IdeaDraft>(empty);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [sort, setSort] = useState<'votes' | 'new'>('votes');
  useEffect(() => {
 if (!open) return;
 const onKey = (event: KeyboardEvent) => {
 if (event.key === 'Escape') setOpen(false);
 };
 window.addEventListener('keydown', onKey);
 return () => window.removeEventListener('keydown', onKey);
 }, [open]);

 const canCurate = profile.role === 'admin' || profile.role === 'lead';

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return ideas
      .filter((idea) => category === 'All' || idea.category === category)
      .filter((idea) => !term || (idea.title + ' ' + idea.body + ' ' + idea.skills.join(' ') + ' ' + idea.major).toLowerCase().includes(term))
      .sort((a, b) => (sort === 'votes' ? b.votes - a.votes : +new Date(b.createdAt) - +new Date(a.createdAt)));
  }, [ideas, query, category, sort]);

  const picks = useMemo(() => {
    const skills = (profile.skills ?? []).map((skill) => skill.toLowerCase());
    return ideas
      .map((idea) => ({
        idea,
        score: (idea.skills.some((skill) => skills.includes(skill.toLowerCase())) ? 3 : 0)
          + (idea.major === profile.major ? 2 : 0)
          + idea.votes,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
      .map((entry) => entry.idea);
  }, [ideas, profile]);

  function submit(event: FormEvent) {
 event.preventDefault();
 const clean = {
 ...draft,
 title: cleanText(draft.title, 120),
 body: cleanText(draft.body, 2000),
 category: cleanText(draft.category, 60),
 major: cleanText(draft.major, 80),
 skills: cleanText(draft.skills, 240),
 };
 try {
 validateIdea(clean, ideas);
 onCreate(clean);
 setError(null);
 setDraft(empty);
 setOpen(false);
 } catch (err) {
 setError(err instanceof ValidationError ? Object.values(err.fields)[0] ?? err.message : 'Check the form and try again.');
 }
 }

  return (
    <section className="panel discover-panel">

      <div className="picked">
        <div className="picked-head">
          <span className="tiny gold">✦ Picked for you</span>
          <span className="small muted">Matched on {profile.major ?? 'your major'}, skills, and votes</span>
        </div>
        <div className="picked-grid">
          {picks.map((idea) => (
            <button type="button" className="pick-card" key={idea.id} onClick={() => onVote(idea.id)}>
              <strong>{idea.title}</strong>
              <span>{idea.votes} votes · {idea.category}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="board-tools idea-tools">
        <label className="search-field">
          <span aria-hidden="true">⌕</span>
          <input aria-label="Search ideas" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search ideas, skills, majors, people..." />
        </label>
        <select aria-label="Sort ideas" value={sort} onChange={(event) => setSort(event.target.value as 'votes' | 'new')}>
          <option value="votes">Most voted</option>
          <option value="new">Newest</option>
        </select>
 <button className="btn gold small" type="button" onClick={() => { setError(null); setOpen(true); }}>+ Post an idea</button>
      </div>
      <div className="chip-row" role="toolbar" aria-label="Idea categories">
        {['All', ...categories].map((item) => (
          <button key={item} type="button" className={'chip' + (category === item ? ' on' : '')} onClick={() => setCategory(item)} aria-pressed={category === item}>
            {item}
          </button>
        ))}
      </div>

      <p className="small muted" style={{ marginTop: 14 }}>{visible.length} ideas · votes are a signal, not a commitment</p>
      <div className="idea-grid">
        {visible.length === 0 && <div className="empty-state">No ideas match yet. Post the first honest problem.</div>}
        {visible.map((idea) => {
          const voted = idea.votedBy.includes(profile.id);
          return (
            <article className="idea-card" key={idea.id}>
              <div className="idea-top">
                <span className="pill">{idea.category}</span>
                <button className={'vote' + (voted ? ' on' : '')} type="button" onClick={() => onVote(idea.id)} aria-pressed={voted} aria-label={(voted ? 'Remove vote from ' : 'Vote for ') + idea.title}>
                  ↑ {idea.votes}
                </button>
              </div>
              <h3 className="serif">{idea.title}</h3>
              <p>{idea.body}</p>
              <div className="idea-meta">⌂ {idea.major}</div>
              <div className="tag-row">
                {idea.skills.map((skill) => <span className="tag" key={skill}>{skill}</span>)}
              </div>
              <div className="idea-foot">
                <span className="task-owner">
                  <span className="avatar xs">{initials(idea.authorName)}</span>
                  <span>{idea.authorName}</span>
                </span>
                <div className="row">
                  {idea.authorId !== profile.id && !(idea.applications ?? []).some((app) => app.applicantId === profile.id) && (
                    <button
                      className="btn ghost small"
                      type="button"
                      onClick={() => {
                        setApplyingTo(applyingTo === idea.id ? null : idea.id);
                        setAppError(null);
                      }}
                    >
                      {applyingTo === idea.id ? 'Close' : 'Apply to join'}
                    </button>
                  )}
                  {canCurate ? (
                    <select aria-label={'Status for ' + idea.title} value={idea.status} onChange={(event) => onStatus(idea.id, event.target.value as Idea['status'])}>
                      <option value="new">New</option>
                      <option value="exploring">Exploring</option>
                      <option value="planned">Planned</option>
                      <option value="parked">Parked</option>
                    </select>
                  ) : (
                    <span className={'status-dot status-' + idea.status}>{idea.status}</span>
                  )}
                </div>
              </div>

              {applyingTo === idea.id && (
                <form
                  className="apply-inline"
                  onSubmit={(event) => {
                    event.preventDefault();
                    try {
                      validateIdeaApplication(appDraft);
                      onApply(idea.id, { role: cleanText(appDraft.role, 80), note: cleanText(appDraft.note, 600) });
                      setAppDraft({ role: '', note: '' });
                      setApplyingTo(null);
                      setAppError(null);
                    } catch (err) {
                      setAppError(err instanceof ValidationError ? Object.values(err.fields)[0] ?? err.message : 'Check your application.');
                    }
                  }}
                >
                  {appError && <div className="field-error" role="alert">{appError}</div>}
                  <input
                    aria-label="Role you want to play"
                    value={appDraft.role}
                    onChange={(event) => setAppDraft({ ...appDraft, role: event.target.value })}
                    placeholder="Role (e.g. Frontend, ML, Growth)"
                    maxLength={80}
                    required
                  />
                  <textarea
                    aria-label="Short pitch note"
                    rows={2}
                    value={appDraft.note}
                    onChange={(event) => setAppDraft({ ...appDraft, note: event.target.value })}
                    placeholder="What specific slice can you ship in week one?"
                    maxLength={600}
                    required
                  />
                  <button className="btn gold small" type="submit">Send application</button>
                </form>
              )}

              {(idea.applications ?? []).length > 0 && (
                <div className="idea-apps">
                  <span className="tiny muted">{(idea.applications ?? []).length} application{(idea.applications ?? []).length > 1 ? 's' : ''}</span>
                  {(idea.applications ?? []).map((app) => {
                    const canDecide = canCurate || idea.authorId === profile.id;
                    return (
                      <div className="idea-app-row" key={app.id}>
                        <div>
                          <strong>{app.applicantName}</strong> <span className="tiny muted">· {app.role}</span>
                          <p className="tiny muted">{app.note}</p>
                        </div>
                        {canDecide && app.status === 'pending' ? (
                          <div className="row">
                            <button className="btn gold small" type="button" onClick={() => onDecideApplication(idea.id, app.id, 'accepted')}>Accept</button>
                            <button className="btn ghost small" type="button" onClick={() => onDecideApplication(idea.id, app.id, 'declined')}>Decline</button>
                          </div>
                        ) : (
                          <span className="pill">{app.status}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {open && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="idea-modal-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <div>
                <span className="tiny gold">Discovery</span>
                <h2 id="idea-modal-title" className="serif">Post an idea</h2>
              </div>
              <button className="icon-btn" type="button" aria-label="Close" onClick={() => setOpen(false)}>×</button>
            </div>
            <form onSubmit={submit}>
 {error && <div className="field-error" role="alert">{error}</div>}
              <div className="field">
                <label htmlFor="idea-title">Working title</label>
                <input id="idea-title" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="StudyLoop" required minLength={4} maxLength={120} autoFocus />
              </div>
              <div className="field">
                <label htmlFor="idea-body">The problem and the honest scope</label>
                <textarea id="idea-body" value={draft.body} onChange={(event) => setDraft({ ...draft, body: event.target.value })} placeholder="Who is hurting, what is the smallest useful version, and what is out of scope?" maxLength={2000} />
              </div>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="idea-category">Category</label>
                  <select id="idea-category" value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })}>
                    {categories.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="idea-major">Primary major</label>
                  <select id="idea-major" value={draft.major} onChange={(event) => setDraft({ ...draft, major: event.target.value })}>
                    {majors.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </div>
              </div>
              <div className="field">
                <label htmlFor="idea-skills">Skills needed</label>
                <input id="idea-skills" value={draft.skills} onChange={(event) => setDraft({ ...draft, skills: event.target.value })} placeholder="React, Python, Figma" maxLength={240} />
              </div>
              <div className="modal-actions">
                <button className="btn ghost" type="button" onClick={() => setOpen(false)}>Cancel</button>
                <button className="btn gold" type="submit" disabled={!draft.title.trim()}>Post idea</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
