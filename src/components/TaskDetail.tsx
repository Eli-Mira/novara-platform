import { useEffect, useState } from 'react';
import type { Profile, Rating, Task } from '../types';
import { initials, shortDate } from '../lib/ui';
import { DIFFICULTY_LABELS, EFFORT_LABELS, relativeTime, rewardFor, UNIQUENESS_LABELS } from '../lib/score';
import { validGitHubUrl } from '../lib/validation';

const RATINGS: Rating[] = [1, 2, 3, 4, 5];

export default function TaskDetail({
  task,
  profile,
  onClose,
  onPatch,
  onComment,
}: {
  task: Task;
  profile: Profile;
  onClose: () => void;
  onPatch: (patch: Partial<Task>) => void;
  onComment: (body: string) => void;
}) {
  const [comment, setComment] = useState('');
  const [evidence, setEvidence] = useState(task.evidence ?? '');
  const [githubRepoUrl, setGithubRepoUrl] = useState(task.githubRepoUrl ?? '');
  const [ghError, setGhError] = useState<string | null>(null);
  const canReview = profile.role === 'admin' || profile.role === 'lead';
  const canRate = canReview && task.assigneeId !== profile.id && task.status !== 'done';
  const reward = rewardFor({ ...task, evidence: evidence.trim() || task.evidence, githubRepoUrl: githubRepoUrl.trim() || undefined }, true);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div className="modal task-detail" role="dialog" aria-modal="true" aria-labelledby="task-detail-title" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <div>
            <span className="tiny gold">Task detail</span>
            <h2 id="task-detail-title" className="serif">{task.title}</h2>
          </div>
          <button className="icon-btn" type="button" aria-label="Close" onClick={onClose}>×</button>
        </div>

        <div className="detail-meta">
          <span className={'priority priority-' + task.priority}>{task.priority}</span>
          <span>{task.status.replace('_', ' ')}</span>
          <span>{task.dueDate ? 'Due ' + shortDate(task.dueDate) : 'No due date'}</span>
          {task.recurrence !== 'none' && <span>Repeats {task.recurrence}</span>}
          <span className="pill gold-pill">Est. +{reward.total} pts</span>
        </div>

        <p className="detail-desc">{task.description || 'No definition of done yet. Add one so a reviewer knows what to check.'}</p>

        {canRate ? (
          <div style={{ marginBottom: 16 }}>
            <span className="tiny gold" style={{ display: 'block', marginBottom: 8 }}>
              Independent reviewer scoring (lead / admin only)
            </span>
            <div className="rating-grid">
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="detail-diff">Difficulty</label>
                <select id="detail-diff" value={task.difficulty ?? 3} onChange={(event) => onPatch({ difficulty: Number(event.target.value) as Rating })}>
                  {RATINGS.map((v) => <option key={v} value={v}>{v} · {DIFFICULTY_LABELS[v]}</option>)}
                </select>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="detail-effort">Effort</label>
                <select id="detail-effort" value={task.effort ?? 3} onChange={(event) => onPatch({ effort: Number(event.target.value) as Rating })}>
                  {RATINGS.map((v) => <option key={v} value={v}>{v} · {EFFORT_LABELS[v]}</option>)}
                </select>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="detail-unique">Uniqueness</label>
                <select id="detail-unique" value={task.uniqueness ?? 2} onChange={(event) => onPatch({ uniqueness: Number(event.target.value) as Rating })}>
                  {RATINGS.map((v) => <option key={v} value={v}>{v} · {UNIQUENESS_LABELS[v]}</option>)}
                </select>
              </div>
            </div>
          </div>
        ) : (
          <div className="dim-pills" style={{ marginBottom: 16 }}>
            <span>Difficulty: {task.difficulty ? `${task.difficulty}/5 · ${DIFFICULTY_LABELS[task.difficulty]}` : 'Rated by reviewer'}</span>
            <span>Effort: {task.effort ? `${task.effort}/5 · ${EFFORT_LABELS[task.effort]}` : 'Rated by reviewer'}</span>
            <span>Uniqueness: {task.uniqueness ? `${task.uniqueness}/5 · ${UNIQUENESS_LABELS[task.uniqueness]}` : 'Rated by reviewer'}</span>
          </div>
        )}

        <div className="detail-grid">
          <div>
            <span className="tiny muted">Owner</span>
            <div className="task-owner" style={{ marginTop: 8 }}>
              <span className="avatar xs">{initials(task.assigneeName ?? 'Open')}</span>
              <span>{task.assigneeName ?? 'Unassigned'}</span>
            </div>
          </div>
          <div>
            <span className="tiny muted">Created</span>
            <p className="small">{shortDate(task.createdAt)}</p>
          </div>
          <div>
            <span className="tiny muted">Evidence</span>
            <p className="small">{task.evidence ? 'Attached' : 'Not yet'}</p>
          </div>
        </div>

        <div className="field">
          <label htmlFor="task-github-url">GitHub repository or PR URL (+4 verified proof)</label>
          <input
            id="task-github-url"
            type="url"
            maxLength={300}
            value={githubRepoUrl}
            onChange={(event) => { setGithubRepoUrl(event.target.value); setGhError(null); }}
            placeholder="https://github.com/you/project/pull/12"
          />
          {ghError && <div className="field-error" role="alert">{ghError}</div>}
        </div>

        <div className="field">
          <label htmlFor="task-evidence">Evidence or submission note</label>
          <textarea
            id="task-evidence" maxLength={600}
            value={evidence}
            onChange={(event) => setEvidence(event.target.value)}
            placeholder="Link the PR, screenshot, test count, or describe what changed. Evidence earns +3 points when reviewed."
          />
          <div className="row between" style={{ marginTop: 8 }}>
            <span className="hint">{reward.reason}</span>
            <button
              className="btn ghost small"
              type="button"
              onClick={() => {
                const cleanUrl = githubRepoUrl.trim();
                if (cleanUrl && !validGitHubUrl(cleanUrl)) {
                  setGhError('Use a valid https://github.com/... link.');
                  return;
                }
                setGhError(null);
                onPatch({ evidence: evidence.trim(), githubRepoUrl: cleanUrl || undefined });
              }}
            >
              Save evidence
            </button>
          </div>
        </div>

        <div className="detail-actions">
          {task.status !== 'review' && task.status !== 'done' && (
            <button className="btn" type="button" onClick={() => onPatch({ status: 'review' })}>Submit for review</button>
          )}
          {canReview && task.status === 'review' && task.assigneeId !== profile.id && (
            <button className="btn gold" type="button" onClick={() => onPatch({ status: 'done' })}>Approve and award points</button>
          )}
          {canReview && task.status === 'blocked' && (
            <button className="btn" type="button" onClick={() => onPatch({ status: 'in_progress' })}>Unblock</button>
          )}
        </div>

        <div className="comment-block">
          <h3>Thread <span className="count-badge">{task.comments.length}</span></h3>
          {task.comments.length === 0 && <p className="small muted">No comments yet. Ask a precise question or leave review context.</p>}
          {task.comments.map((entry) => (
            <div className="comment" key={entry.id}>
              <span className="avatar xs">{initials(entry.authorName)}</span>
              <div>
                <p className="comment-head"><strong>{entry.authorName}</strong> <span className="muted tiny">{relativeTime(entry.createdAt)}</span></p>
                <p>{entry.body}</p>
              </div>
            </div>
          ))}
          <form
            className="comment-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!comment.trim()) return;
              onComment(comment.trim());
              setComment('');
            }}
          >
            <input aria-label="Add a comment" maxLength={500} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Add context, a blocker, or a review note..." />
            <button className="btn ghost small" type="submit" disabled={!comment.trim()}>Comment</button>
          </form>
        </div>
      </div>
    </div>
  );
}
