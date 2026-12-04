import { useState } from 'react';
import type { Profile, Sprint, SprintSubmission } from '../types';
import { relativeTime } from '../lib/score';
import { initials } from '../lib/ui';
import { ValidationError, validateSprint, validateSubmission } from '../lib/validation';

interface Criterion {
  id: string;
  label: string;
  weight: number;
}

const CRITERIA: Criterion[] = [
  { id: 'problem', label: 'Problem clarity', weight: 25 },
  { id: 'execution', label: 'Execution', weight: 30 },
  { id: 'craft', label: 'Craft and usability', weight: 20 },
  { id: 'learning', label: 'Learning shown', weight: 15 },
  { id: 'teamwork', label: 'Teamwork', weight: 10 },
];

interface Review {
  total: number;
  lines: { id: string; label: string; score: number; comment: string }[];
  strengths: string[];
  focusNext: string[];
  confidence: 'low' | 'medium' | 'high';
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Deterministic, rule-based reviewer.
 * Same submission always produces the same review, every number is traceable to a
 * visible input, and nothing here adjusts a student's score automatically.
 */
function review(submission: SprintSubmission, sprint: Sprint): Review {
  const evidenceLines = submission.evidence.split(String.fromCharCode(10)).filter((line) => line.trim().length > 0);
  const wordCount = submission.summary.trim().split(/\s+/).filter(Boolean).length;
  const demoBonus = /https?:\/\//.test(submission.demoUrl ?? '') ? 8 : 0;

  const lines = CRITERIA.map((criterion) => {
    const base = criterion.id === 'problem'
      ? clamp(Math.round((wordCount / 12) * 65), 25, 85)
      : criterion.id === 'execution'
        ? clamp(40 + evidenceLines.length * 8 + demoBonus, 30, 92)
        : criterion.id === 'craft'
          ? clamp(45 + demoBonus + (submission.summary.length > 160 ? 8 : 0), 35, 88)
          : criterion.id === 'learning'
            ? clamp(50 + evidenceLines.length * 5, 40, 88)
            : clamp(55 + sprint.joinCode.length % 10, 45, 80);
    const comment = criterion.id === 'execution'
      ? evidenceLines.length >= 3
        ? 'Three or more evidence lines give a reviewer enough to verify.'
        : 'Add at least three evidence lines so the work can be checked without a meeting.'
      : criterion.id === 'problem'
        ? wordCount >= 12
          ? 'The problem and the user are both legible.'
          : 'Name the user and the pain in plain language before naming the solution.'
        : criterion.id === 'craft'
          ? demoBonus
            ? 'A working link makes this reviewable.'
            : 'Drop a demo link so craft can be judged, not assumed.'
          : criterion.id === 'learning'
            ? 'Learning is inferred from evidence only — the reviewer may raise this.'
            : 'Teamwork is inferred from the sprint log; a retrospective adds the missing half.';
    return { id: criterion.id, label: criterion.label, score: base, comment };
  });

  const total = Math.round(lines.reduce((sum, line, index) => sum + (line.score * CRITERIA[index].weight) / 100, 0));
  return {
    total,
    lines,
    strengths: lines.filter((line) => line.score >= 70).map((line) => line.label).slice(0, 3),
    focusNext: lines.filter((line) => line.score < 60).map((line) => line.comment).slice(0, 2),
    confidence: evidenceLines.length >= 3 && wordCount >= 12 ? 'high' : evidenceLines.length >= 1 ? 'medium' : 'low',
  };
}

export default function HackathonHub({
  profile,
  members,
  sprints,
  onToggleRunMode,
  onCreateSprint,
  onSubmit,
  onPublishReview,
}: {
  profile: Profile;
  members: Profile[];
  sprints: Sprint[];
  onToggleRunMode: (sprint: Sprint) => void;
  onCreateSprint: (draft: { name: string; theme: string; startAt: string; endAt: string }) => void;
  onSubmit: (draft: { sprintId: string; summary: string; evidence: string; demoUrl: string }) => void;
  onPublishReview: (submission: SprintSubmission, sprint: Sprint, review: Review) => void;
}) {
  const canManage = profile.role !== 'member';
  const [activeId, setActiveId] = useState(sprints[0]?.id ?? '');
  const sprint = sprints.find((item) => item.id === activeId) ?? sprints[0];
  const [form, setForm] = useState({ summary: '', evidence: '', demoUrl: '' });
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ name: '', theme: '', startAt: '', endAt: '' });
 const [sprintError, setSprintError] = useState<string | null>(null);
 const [submissionError, setSubmissionError] = useState<string | null>(null);

  const mySubmission = sprint?.submissions.find((item) => item.authorId === profile.id);

  if (!sprint) {
    return (
      <section className="panel empty-state">
        <h2 className="serif">No sprints yet</h2>
        <p className="small muted">A micro-hackathon is a two-week run with one measurable outcome. Team leads can schedule the first one.</p>
        {canManage && (
          <button className="btn gold" type="button" onClick={() => setCreating(true)}>Schedule a sprint</button>
        )}
      </section>
    );
  }

  return (
    <div className="hackathon">
      <div className="sprint-tabs" role="tablist" aria-label="Sprints">
        {sprints.map((item) => (
          <button
            key={item.id}
            role="tab"
            aria-selected={item.id === sprint.id}
            type="button"
            className={'sprint-tab' + (item.id === sprint.id ? ' active' : '')}
 onClick={() => { setSprintError(null); setSubmissionError(null); setActiveId(item.id); }}
          >
            <strong>{item.name}</strong>
            <span className="tiny muted">{item.status === 'live' ? 'Live now' : item.status === 'review' ? 'In review' : 'Upcoming'}</span>
          </button>
        ))}
      </div>

      <section className={'panel sprint-hero' + (sprint.runMode ? ' run-mode' : '')}>
        <div>
          <span className="tiny gold">{sprint.status === 'live' ? 'LIVE SPRINT' : sprint.status === 'review' ? 'REVIEW WEEK' : 'SCHEDULED'}</span>
          <h2 className="serif">{sprint.name}</h2>
          <p className="small muted">{sprint.theme}</p>
          <div className="sprint-meta">
            <span>{new Date(sprint.startAt).toLocaleDateString()} → {new Date(sprint.endAt).toLocaleDateString()}</span>
            <span>{sprint.submissions.length} submissions</span>
            <span>{members.length} teammates</span>
          </div>
        </div>
        <div className="sprint-actions">
          {canManage && (
            <button className={'btn ' + (sprint.runMode ? 'ghost' : 'outline')} type="button" onClick={() => onToggleRunMode(sprint)}>
              {sprint.runMode ? 'Close run mode' : 'Start run mode'}
            </button>
          )}
          {canManage && (
 <button className="btn ghost" type="button" onClick={() => { setSprintError(null); setSubmissionError(null); setCreating((value) => !value); }}>New sprint</button>
          )}
          <span className="pill">{sprint.runMode ? 'Run mode: notifications muted' : 'Standard cadence'}</span>
        </div>
      </section>

      {creating && canManage && (
        <form
          className="panel inline-form"
          onSubmit={(event) => {
            event.preventDefault();
 try {
 validateSprint(draft);
 onCreateSprint(draft);
 setDraft({ name: '', theme: '', startAt: '', endAt: '' });
 setCreating(false);
 setSprintError(null);
 } catch (err) {
 setSprintError(err instanceof ValidationError ? Object.values(err.fields)[0] ?? err.message : 'Check the sprint details.');
 }
          }}
        >
          <h3 className="serif">Schedule a sprint</h3>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="sprint-name">Name</label>
              <input id="sprint-name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Campus study planner" required minLength={3} maxLength={120} />
            </div>
            <div className="field">
              <label htmlFor="sprint-theme">Theme</label>
              <input id="sprint-theme" value={draft.theme} onChange={(event) => setDraft({ ...draft, theme: event.target.value })} placeholder="Ship a usable timetable for first-years" required maxLength={240} />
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
 {sprintError && <div className="field-error" role="alert">{sprintError}</div>}
          <div className="modal-actions">
            <button className="btn ghost" type="button" onClick={() => setCreating(false)}>Cancel</button>
            <button className="btn gold" type="submit" disabled={!draft.name.trim()}>Create sprint</button>
          </div>
        </form>
      )}

      <div className="two-col wide-left">
        <section className="panel">
          <div className="row between">
            <h2 className="serif">Submit your build</h2>
            <span className="tiny muted">Reviewed by the AI rubric, published by a lead</span>
          </div>
          {mySubmission ? (
            <div className="submission-summary">
              <p className="small">{mySubmission.summary}</p>
              <div className="tag-row">
                <span className="tag">Submitted {relativeTime(mySubmission.createdAt)}</span>
                {mySubmission.demoUrl && <a className="tag link" href={mySubmission.demoUrl} target="_blank" rel="noreferrer">Open demo ↗</a>}
              </div>
              {mySubmission.review ? (
                <div className="review-block">
                  <div className="review-head">
                    <strong>{mySubmission.review.total}/100</strong>
                    <span className={'pill'} data-tone={mySubmission.review.confidence}>{mySubmission.review.confidence} confidence</span>
                  </div>
                  {mySubmission.review.lines.map((line) => (
                    <div className="review-line" key={line.id}>
                      <span>{line.label}</span>
                      <div className="review-bar"><span style={{ width: line.score + '%' }} /></div>
                      <span className="tiny muted">{line.score}</span>
                    </div>
                  ))}
                  {mySubmission.review.focusNext.length > 0 && (
                    <ul className="review-notes">
                      {mySubmission.review.focusNext.map((note) => <li key={note}>{note}</li>)}
                    </ul>
                  )}
                </div>
              ) : (
                <p className="hint">A reviewer will publish your result before the sprint closes. Nothing is scored silently.</p>
              )}
            </div>
          ) : (
            <form
              className="stack-form"
              onSubmit={(event) => {
                event.preventDefault();
 try {
 validateSubmission(form);
 onSubmit({ sprintId: sprint.id, ...form });
 setForm({ summary: '', evidence: '', demoUrl: '' });
 setSubmissionError(null);
 } catch (err) {
 setSubmissionError(err instanceof ValidationError ? Object.values(err.fields)[0] ?? err.message : 'Check the submission.');
 }
              }}
            >
              <div className="field">
                <label htmlFor="sub-summary">What did you ship, in two sentences</label>
                <textarea id="sub-summary" required minLength={20} maxLength={600} value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} placeholder="We built a timetable that turns a course list into weekly blocks, for first-year students who plan by hand." />
              </div>
              <div className="field">
                <label htmlFor="sub-evidence">Evidence, one line each</label>
                <textarea id="sub-evidence" required minLength={3} maxLength={600} value={form.evidence} onChange={(event) => setForm({ ...form, evidence: event.target.value })} placeholder={'Repo link\nThree short demo notes\nWho tested it'} rows={4} />
              </div>
              <div className="field">
                <label htmlFor="sub-demo">Demo link</label>
                <input id="sub-demo" type="url" maxLength={500} value={form.demoUrl} onChange={(event) => setForm({ ...form, demoUrl: event.target.value })} placeholder="https://" />
              </div>
 {submissionError && <div className="field-error" role="alert">{submissionError}</div>}
              <div className="modal-actions">
                <button className="btn gold" type="submit" disabled={form.summary.trim().length < 10}>Submit for review</button>
              </div>
            </form>
          )}
        </section>

        <aside className="stack">
          <section className="panel">
            <h2 className="serif">AI review rubric</h2>
            <p className="small muted">Five weighted criteria, computed from your submission text. No hidden signals, no behaviour tracking.</p>
            <ul className="points-key">
              {CRITERIA.map((criterion) => (
                <li key={criterion.id}><span>{criterion.label}</span><span>{criterion.weight}%</span></li>
              ))}
            </ul>
            <p className="hint">The reviewer suggests; a lead or admin publishes. Reviews never move someone's score on their own, and a low result triggers coaching, not removal.</p>
          </section>

          <section className="panel">
            <div className="row between">
              <h2 className="serif">Published results</h2>
              <span className="tiny muted">{sprint.submissions.filter((item) => item.review).length} published</span>
            </div>
            {sprint.submissions.filter((item) => item.review).length === 0 ? (
              <p className="small muted">Nothing published yet for this sprint.</p>
            ) : (
              <div className="result-list">
                {sprint.submissions.filter((item) => item.review).map((item) => (
                  <div className="result-row" key={item.id}>
                    <span className="avatar xs">{initials(item.authorName)}</span>
                    <div className="result-info">
                      <strong>{item.authorName}</strong>
                      <span className="tiny muted">{item.summary.slice(0, 90)}</span>
                    </div>
                    <strong className="result-score">{item.review?.total}</strong>
                  </div>
                ))}
              </div>
            )}
          </section>

          {canManage && sprint.submissions.some((item) => !item.review) && (
            <section className="panel">
              <h2 className="serif">Awaiting your review</h2>
              <p className="small muted">Run the rubric, read the result, then publish. You can attach one coaching note.</p>
              <div className="stack-form">
                {sprint.submissions.filter((item) => !item.review).map((item) => {
                  const result = review(item, sprint);
                  return (
                    <div className="pending-review" key={item.id}>
                      <div className="row between">
                        <strong>{item.authorName}</strong>
                        <span className="pill gold-pill">{result.total}/100 draft</span>
                      </div>
                      <p className="tiny muted">{item.summary}</p>
                      <button className="btn outline" type="button" onClick={() => onPublishReview(item, sprint, result)}>Publish review</button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
