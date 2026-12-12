import { useState } from 'react';
import { usePreferences } from '../context/PreferencesContext';
import type { Profile, Rating, Sprint, SprintFormat, SprintReview, SprintSubmission } from '../types';
import {
  DIFFICULTY_LABELS,
  EFFORT_LABELS,
  evaluateHackathonSubmission,
  HACKATHON_CRITERIA,
  HACKATHON_FORMATS,
  relativeTime,
  UNIQUENESS_LABELS,
} from '../lib/score';
import { initials } from '../lib/ui';
import { ValidationError, validateSprint, validateSubmission } from '../lib/validation';

const RATINGS: Rating[] = [1, 2, 3, 4, 5];

export default function HackathonHub({
  profile,
  members,
  sprints,
  onToggleRunMode,
  onSetSprintStatus,
  onToggleChecklist,
  onCreateSprint,
  onSubmit,
  onPublishReview,
}: {
  profile: Profile;
  members: Profile[];
  sprints: Sprint[];
  onToggleRunMode: (sprint: Sprint) => void;
  onSetSprintStatus: (sprint: Sprint, status: Sprint['status']) => void;
  onToggleChecklist: (sprintId: string, itemId: string) => void;
  onCreateSprint: (draft: { name: string; theme: string; format: SprintFormat; startAt: string; endAt: string }) => void;
  onSubmit: (draft: {
    sprintId: string;
    summary: string;
    evidence: string;
    demoUrl: string;
    githubUrl: string;
    outcome: string;
    lessons: string;
    nextAction: string;
    difficulty: Rating;
    effort: Rating;
    uniqueness: Rating;
  }) => void;
  onPublishReview: (submission: SprintSubmission, sprint: Sprint, review: SprintReview) => void;
}) {
  const { t } = usePreferences();
  const canManage = profile.role !== 'member';
  const [viewMode, setViewMode] = useState<'active' | 'archive'>('active');
  const visibleSprints = sprints.filter((item) => (viewMode === 'archive' ? item.status === 'closed' : item.status !== 'closed'));
  const [activeId, setActiveId] = useState(visibleSprints[0]?.id ?? sprints[0]?.id ?? '');
  const sprint = visibleSprints.find((item) => item.id === activeId) ?? visibleSprints[0];

  const [form, setForm] = useState({
    summary: '',
    evidence: '',
    demoUrl: '',
    githubUrl: '',
    outcome: '',
    lessons: '',
    nextAction: '',
    difficulty: 3 as Rating,
    effort: 3 as Rating,
    uniqueness: 3 as Rating,
  });
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ name: '', theme: '', format: 'light' as SprintFormat, startAt: '', endAt: '' });
  const [sprintError, setSprintError] = useState<string | null>(null);
  const [submissionError, setSubmissionError] = useState<string | null>(null);

  const mySubmission = sprint?.submissions.find((item) => item.authorId === profile.id);
  const formatMeta = HACKATHON_FORMATS[sprint?.format ?? 'deep'];
  const archivedCount = sprints.filter((item) => item.status === 'closed').length;

  return (
    <div className="hackathon">
      <div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="seg-toggle" role="group" aria-label="Hackathon filter">
          <button type="button" className={viewMode === 'active' ? 'on' : ''} onClick={() => setViewMode('active')}>
            {t('active')} ({sprints.length - archivedCount})
          </button>
          <button type="button" className={viewMode === 'archive' ? 'on' : ''} onClick={() => setViewMode('archive')}>
            {t('archive')} ({archivedCount})
          </button>
        </div>
        {canManage && (
          <button className="btn gold small" type="button" onClick={() => { setSprintError(null); setCreating((value) => !value); }}>
            {creating ? t('closeForm') : t('launchHackathon')}
          </button>
        )}
      </div>

      {creating && canManage && (
        <form
          className="panel inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            try {
              validateSprint(draft);
              onCreateSprint(draft);
              setDraft({ name: '', theme: '', format: 'light', startAt: '', endAt: '' });
              setCreating(false);
              setSprintError(null);
            } catch (err) {
              setSprintError(err instanceof ValidationError ? Object.values(err.fields)[0] ?? err.message : 'Check the hackathon details.');
            }
          }}
        >
          <h3 className="serif">Launch a local hackathon</h3>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="sprint-name">Name</label>
              <input id="sprint-name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="2-Hour CLI Polish" required minLength={3} maxLength={120} />
            </div>
            <div className="field">
              <label htmlFor="sprint-format">Format</label>
              <select id="sprint-format" value={draft.format} onChange={(event) => setDraft({ ...draft, format: event.target.value as SprintFormat })}>
                <option value="light">Light Hack (2h · Solo/Pair · up to +25 pts)</option>
                <option value="deep">Deep Hack (4–8h · Team · up to +45 pts)</option>
                <option value="review">Review Hack (1–3h · Review Crew · up to +30 pts)</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="sprint-start">Starts</label>
              <input id="sprint-start" type="date" required value={draft.startAt} onChange={(event) => setDraft({ ...draft, startAt: event.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="sprint-end">Ends</label>
              <input id="sprint-end" type="date" required value={draft.endAt} onChange={(event) => setDraft({ ...draft, endAt: event.target.value })} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="sprint-theme">Challenge brief</label>
            <input id="sprint-theme" value={draft.theme} onChange={(event) => setDraft({ ...draft, theme: event.target.value })} placeholder="One measurable build target that raises your team's ceiling" required maxLength={240} />
          </div>
          {sprintError && <div className="field-error" role="alert">{sprintError}</div>}
          <div className="modal-actions">
            <button className="btn ghost" type="button" onClick={() => setCreating(false)}>Cancel</button>
            <button className="btn gold" type="submit" disabled={!draft.name.trim()}>Create hackathon</button>
          </div>
        </form>
      )}

      {!sprint ? (
        <section className="panel empty-state">
          <h2 className="serif">{viewMode === 'archive' ? 'No archived hackathons yet' : 'No active hackathons'}</h2>
          <p className="small muted">
            {viewMode === 'archive'
              ? 'Closed hackathons and their published scores appear here as a permanent record.'
              : 'Launch a Light (2h), Deep (4–8h), or Review (1–3h) hackathon to compete and push your level.'}
          </p>
        </section>
      ) : (
        <>
          <div className="sprint-tabs" role="tablist" aria-label="Hackathons">
            {visibleSprints.map((item) => {
              const meta = HACKATHON_FORMATS[item.format ?? 'deep'];
              return (
                <button
                  key={item.id}
                  role="tab"
                  aria-selected={item.id === sprint.id}
                  type="button"
                  className={'sprint-tab' + (item.id === sprint.id ? ' active' : '')}
                  onClick={() => { setSprintError(null); setSubmissionError(null); setActiveId(item.id); }}
                >
                  <strong>{item.name}</strong>
                  <span className="tiny muted">{meta.label} · {item.status}</span>
                </button>
              );
            })}
          </div>

          <section className={'panel sprint-hero' + (sprint.runMode ? ' run-mode' : '')} data-reveal>
            <div>
              <div className="row" style={{ marginBottom: 6 }}>
                <span className="pill gold-pill">{formatMeta.label} · {formatMeta.duration}</span>
                <span className="tiny gold">{sprint.status.toUpperCase()}</span>
                <span className="tiny muted">Up to +{formatMeta.maxPoints} leaderboard pts</span>
              </div>
              <h2 className="serif">{sprint.name}</h2>
              <p className="small muted">{sprint.theme}</p>
              <div className="sprint-meta">
                <span>{new Date(sprint.startAt).toLocaleDateString()} → {new Date(sprint.endAt).toLocaleDateString()}</span>
                <span>{sprint.submissions.length} builds</span>
                <span>{members.length} students on network</span>
                <span>Code <code>{sprint.joinCode}</code></span>
              </div>
            </div>
            <div className="sprint-actions">
              {canManage && sprint.status !== 'closed' && (
                <button className={'btn ' + (sprint.runMode ? 'ghost' : 'outline')} type="button" onClick={() => onToggleRunMode(sprint)}>
                  {sprint.runMode ? 'Exit focus run' : 'Start focus run'}
                </button>
              )}
              {canManage && sprint.status === 'upcoming' && (
                <button className="btn gold small" type="button" onClick={() => onSetSprintStatus(sprint, 'live')}>Go live</button>
              )}
              {canManage && sprint.status === 'live' && (
                <button className="btn ghost small" type="button" onClick={() => onSetSprintStatus(sprint, 'review')}>Move to review</button>
              )}
              {canManage && sprint.status === 'review' && (
                <button className="btn ghost small" type="button" onClick={() => onSetSprintStatus(sprint, 'closed')}>Close &amp; archive</button>
              )}
              <span className="pill">{sprint.runMode ? 'Focus run: alerts muted' : formatMeta.crew}</span>
            </div>
          </section>

          <div className="two-col wide-left">
            <section className="panel" data-reveal>
              <div className="row between">
                <h2 className="serif">Submit your build</h2>
                <span className="tiny muted">Scored on uniqueness, difficulty &amp; effort</span>
              </div>
              {mySubmission ? (
                <div className="submission-summary">
                  <p className="small">{mySubmission.summary}</p>
                  <div className="tag-row">
                    <span className="tag">Submitted {relativeTime(mySubmission.createdAt)}</span>
                    {mySubmission.difficulty && <span className="tag">Diff {mySubmission.difficulty}/5</span>}
                    {mySubmission.effort && <span className="tag">Effort {mySubmission.effort}/5</span>}
                    {mySubmission.uniqueness && <span className="tag">Unique {mySubmission.uniqueness}/5</span>}
                    {mySubmission.demoUrl && <a className="tag link" href={mySubmission.demoUrl} target="_blank" rel="noreferrer noopener">Live demo ↗</a>}
                    {mySubmission.githubUrl && <a className="tag link" href={mySubmission.githubUrl} target="_blank" rel="noreferrer noopener">GitHub source ↗</a>}
                  </div>
                  {(mySubmission.outcome || mySubmission.lessons || mySubmission.nextAction) && (
                    <div className="session-log">
                      {mySubmission.outcome && <p className="small"><strong>Outcome:</strong> {mySubmission.outcome}</p>}
                      {mySubmission.lessons && <p className="small"><strong>Lesson:</strong> {mySubmission.lessons}</p>}
                      {mySubmission.nextAction && <p className="small"><strong>Next round:</strong> {mySubmission.nextAction}</p>}
                    </div>
                  )}
                  {mySubmission.review ? (
                    <div className="review-block">
                      <div className="review-head">
                        <strong>{mySubmission.review.total}/100</strong>
                        {mySubmission.review.pointsAwarded ? (
                          <span className="pill gold-pill">+{mySubmission.review.pointsAwarded} leaderboard pts</span>
                        ) : null}
                        <span className="pill" data-tone={mySubmission.review.confidence}>{mySubmission.review.tier ?? mySubmission.review.confidence}</span>
                      </div>
                      {mySubmission.review.lines.map((line) => (
                        <div className="review-line" key={line.id}>
                          <span>{line.label}</span>
                          <div className="review-bar"><span style={{ width: line.score + '%' }} /></div>
                          <span className="tiny muted">{line.score}</span>
                        </div>
                      ))}
                      {mySubmission.review.strengths.length > 0 && (
                        <p className="small" style={{ marginTop: 10 }}>
                          <strong>Strengths:</strong> {mySubmission.review.strengths.join(' · ')}
                        </p>
                      )}
                      {mySubmission.review.studyNotes && mySubmission.review.studyNotes.length > 0 && (
                        <ul className="review-notes">
                          {mySubmission.review.studyNotes.map((note) => <li key={note}>{note}</li>)}
                        </ul>
                      )}
                    </div>
                  ) : (
                    <p className="hint">Waiting for a reviewer to verify your build and publish leaderboard points.</p>
                  )}
                </div>
              ) : sprint.status === 'closed' ? (
                <p className="small muted">This hackathon is closed and archived. Review published builds on the right to study top approaches.</p>
              ) : (
                <form
                  className="stack-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    try {
                      validateSubmission(form);
                      onSubmit({ sprintId: sprint.id, ...form });
                      setForm({
                        summary: '',
                        evidence: '',
                        demoUrl: '',
                        githubUrl: '',
                        outcome: '',
                        lessons: '',
                        nextAction: '',
                        difficulty: 3,
                        effort: 3,
                        uniqueness: 3,
                      });
                      setSubmissionError(null);
                    } catch (err) {
                      setSubmissionError(err instanceof ValidationError ? Object.values(err.fields)[0] ?? err.message : 'Check the submission.');
                    }
                  }}
                >
                  <div className="field">
                    <label htmlFor="sub-summary">What did you ship, and what makes it original?</label>
                    <textarea id="sub-summary" required minLength={20} maxLength={600} value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} placeholder="State the problem, what you built, and why it beats a boilerplate template." />
                  </div>
                  <div className="field">
                    <label htmlFor="sub-evidence">Verifiable evidence (one line each)</label>
                    <textarea id="sub-evidence" required minLength={3} maxLength={600} value={form.evidence} onChange={(event) => setForm({ ...form, evidence: event.target.value })} placeholder={'Test suite passing (12 cases)\nBenchmarked response time\nTested with 3 students'} rows={3} />
                  </div>
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="sub-github">GitHub repository URL</label>
                      <input id="sub-github" type="url" maxLength={300} value={form.githubUrl} onChange={(event) => setForm({ ...form, githubUrl: event.target.value })} placeholder="https://github.com/you/repo" />
                    </div>
                    <div className="field">
                      <label htmlFor="sub-demo">Live demo URL</label>
                      <input id="sub-demo" type="url" maxLength={300} value={form.demoUrl} onChange={(event) => setForm({ ...form, demoUrl: event.target.value })} placeholder="https://..." />
                    </div>
                  </div>
                  <div className="rating-grid">
                    <div className="field">
                      <label htmlFor="sub-diff">Difficulty</label>
                      <select id="sub-diff" value={form.difficulty} onChange={(event) => setForm({ ...form, difficulty: Number(event.target.value) as Rating })}>
                        {RATINGS.map((value) => <option key={value} value={value}>{value} · {DIFFICULTY_LABELS[value]}</option>)}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="sub-effort">Effort</label>
                      <select id="sub-effort" value={form.effort} onChange={(event) => setForm({ ...form, effort: Number(event.target.value) as Rating })}>
                        {RATINGS.map((value) => <option key={value} value={value}>{value} · {EFFORT_LABELS[value]}</option>)}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="sub-unique">Uniqueness</label>
                      <select id="sub-unique" value={form.uniqueness} onChange={(event) => setForm({ ...form, uniqueness: Number(event.target.value) as Rating })}>
                        {RATINGS.map((value) => <option key={value} value={value}>{value} · {UNIQUENESS_LABELS[value]}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="sub-outcome">Session outcome</label>
                      <input id="sub-outcome" maxLength={240} value={form.outcome} onChange={(event) => setForm({ ...form, outcome: event.target.value })} placeholder="What concrete result did you hit?" />
                    </div>
                    <div className="field">
                      <label htmlFor="sub-lessons">Key lesson learned</label>
                      <input id="sub-lessons" maxLength={240} value={form.lessons} onChange={(event) => setForm({ ...form, lessons: event.target.value })} placeholder="What surprised you or broke?" />
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="sub-next">Next-round upgrade</label>
                    <input id="sub-next" maxLength={240} value={form.nextAction} onChange={(event) => setForm({ ...form, nextAction: event.target.value })} placeholder="One specific way you will beat this build next round" />
                  </div>
                  {submissionError && <div className="field-error" role="alert">{submissionError}</div>}
                  <div className="modal-actions">
                    <button className="btn gold" type="submit" disabled={form.summary.trim().length < 10}>Submit for review</button>
                  </div>
                </form>
              )}
            </section>

            <aside className="stack">
              {(sprint.checklist ?? []).length > 0 && (
                <section className="panel" data-reveal>
                  <div className="row between">
                    <h2 className="serif">Definition of done</h2>
                    <span className="tiny muted">
                      {(sprint.checklist ?? []).filter((item) => item.done).length}/{(sprint.checklist ?? []).length}
                    </span>
                  </div>
                  <div className="checklist-list">
                    {(sprint.checklist ?? []).map((item) => (
                      <label className={'checklist-row' + (item.done ? ' done' : '')} key={item.id}>
                        <input
                          type="checkbox"
                          checked={item.done}
                          onChange={() => onToggleChecklist(sprint.id, item.id)}
                        />
                        <span>{item.text}</span>
                      </label>
                    ))}
                  </div>
                </section>
              )}

              <section className="panel" data-reveal>
                <h2 className="serif">5-Dimension rubric</h2>
                <p className="small muted">Deterministic rubric — same submission produces the same baseline score and study plan.</p>
                <ul className="points-key">
                  {HACKATHON_CRITERIA.map((criterion) => (
                    <li key={criterion.id}><span>{criterion.label}</span><span>{criterion.weight}%</span></li>
                  ))}
                </ul>
                <p className="hint">Published results post up to +{formatMeta.maxPoints} pts directly to the public leaderboard.</p>
              </section>

              <section className="panel" data-reveal>
                <div className="row between">
                  <h2 className="serif">Published standings</h2>
                  <span className="tiny muted">{sprint.submissions.filter((item) => item.review).length} ranked</span>
                </div>
                {sprint.submissions.filter((item) => item.review).length === 0 ? (
                  <p className="small muted">No published results yet for this hackathon.</p>
                ) : (
                  <div className="result-list">
                    {sprint.submissions
                      .filter((item) => item.review)
                      .sort((a, b) => (b.review?.total ?? 0) - (a.review?.total ?? 0))
                      .map((item) => (
                        <div className="result-row" key={item.id}>
                          <span className="avatar xs">{initials(item.authorName)}</span>
                          <div className="result-info">
                            <strong>{item.authorName}</strong>
                            <span className="tiny muted">{item.summary.slice(0, 88)}</span>
                            {item.githubUrl && (
                              <a className="tiny gh-handle-link" href={item.githubUrl} target="_blank" rel="noreferrer noopener">
                                GitHub source ↗
                              </a>
                            )}
                          </div>
                          <div className="score-points">
                            <strong className="result-score">{item.review?.total}</strong>
                            {item.review?.pointsAwarded ? <span>+{item.review.pointsAwarded} pts</span> : null}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </section>

              {canManage && sprint.submissions.some((item) => !item.review) && (
                <section className="panel" data-reveal>
                  <h2 className="serif">Awaiting review</h2>
                  <p className="small muted">Inspect the draft rubric score and publish points to the leaderboard.</p>
                  <div className="stack-form">
                    {sprint.submissions.filter((item) => !item.review).map((item) => {
                      const result = evaluateHackathonSubmission(item, sprint);
                      const isSelf = item.authorId === profile.id;
                      return (
                        <div className="pending-review" key={item.id}>
                          <div className="row between">
                            <strong>{item.authorName}</strong>
                            <span className="pill gold-pill">{result.total}/100 · +{result.pointsAwarded} pts</span>
                          </div>
                          <p className="tiny muted">{item.summary}</p>
                          <button
                            className="btn outline"
                            type="button"
                            disabled={isSelf}
                            title={isSelf ? 'Ask another lead or admin to publish your own submission.' : undefined}
                            onClick={() => onPublishReview(item, sprint, result)}
                          >
                            {isSelf ? 'Needs another reviewer' : 'Publish review & award points'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
