import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Profile, Rating, Recurrence, Task, TaskPriority, TaskStatus } from '../types';
import { DIFFICULTY_LABELS, EFFORT_LABELS, rewardFor, UNIQUENESS_LABELS } from '../lib/score';
import { dueLabel, initials, priorityRank } from '../lib/ui';
import { ValidationError, validateTask } from '../lib/validation';

export interface TaskDraft {
  title: string;
  description: string;
  priority: TaskPriority;
  assigneeId: string;
  dueDate: string;
  tags: string;
  recurrence: Recurrence;
  difficulty: Rating;
  effort: Rating;
  uniqueness: Rating;
  githubRepoUrl: string;
}

const RATINGS: Rating[] = [1, 2, 3, 4, 5];

const columns: { id: TaskStatus; label: string; hint: string }[] = [
  { id: 'todo', label: 'To do', hint: 'Ready to pick up' },
  { id: 'in_progress', label: 'In progress', hint: 'Happening now' },
  { id: 'review', label: 'In review', hint: 'Waiting on a lead' },
  { id: 'done', label: 'Done', hint: 'Shipped and reviewed' },
  { id: 'blocked', label: 'Blocked', hint: 'Needs a human' },
];

const empty: TaskDraft = {
  title: '',
  description: '',
  priority: 'medium',
  assigneeId: '',
  dueDate: '',
  tags: '',
  recurrence: 'none',
  difficulty: 3,
  effort: 3,
  uniqueness: 2,
  githubRepoUrl: '',
};

export default function TaskList({
  tasks,
  members,
  profile,
  onCreate,
  onOpen,
  onStatus,
  onDelete,
}: {
  tasks: Task[];
  members: Profile[];
  profile: Profile;
  onCreate: (draft: TaskDraft) => void;
  onOpen: (task: Task) => void;
  onStatus: (task: Task, status: TaskStatus) => void;
  onDelete: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
 const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<TaskDraft>(empty);
  const [query, setQuery] = useState('');
  const [owner, setOwner] = useState('all');
  const [mine, setMine] = useState(false);
  useEffect(() => {
 if (!open) return;
 const onKey = (event: KeyboardEvent) => {
 if (event.key === 'Escape') setOpen(false);
 };
 window.addEventListener('keydown', onKey);
 return () => window.removeEventListener('keydown', onKey);
 }, [open]);

 const canManage = profile.role === 'admin' || profile.role === 'lead';

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return tasks
      .filter((task) => (owner === 'all' ? true : task.assigneeId === owner))
      .filter((task) => (mine ? task.assigneeId === profile.id : true))
      .filter((task) => !term || (task.title + ' ' + task.description + ' ' + task.tags.join(' ')).toLowerCase().includes(term))
      .sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);
  }, [tasks, query, owner, mine, profile.id]);

  function submit(event: FormEvent) {
    event.preventDefault();
    try {
      const clean = validateTask({ ...draft, tags: draft.tags.split(',') });
      onCreate({
        ...draft,
        title: clean.title,
        description: clean.description ?? '',
        tags: (clean.tags ?? []).join(', '),
        githubRepoUrl: clean.githubRepoUrl ?? '',
      });
      setError(null);
      setDraft(empty);
      setOpen(false);
    } catch (err) {
      setError(err instanceof ValidationError ? Object.values(err.fields)[0] ?? err.message : 'Check the form and try again.');
    }
  }

  const estimatedReward = rewardFor(
    {
      id: 'preview',
      projectId: 'p-1',
      title: draft.title || 'Task',
      description: draft.description,
      status: 'review',
      priority: draft.priority,
      createdBy: profile.id,
      createdAt: '',
      updatedAt: '',
      tags: [],
      recurrence: draft.recurrence,
      difficulty: draft.difficulty,
      effort: draft.effort,
      uniqueness: draft.uniqueness,
      githubRepoUrl: draft.githubRepoUrl || undefined,
      evidence: 'proof',
      comments: [],
    },
    true,
  );

  return (
    <section className="panel board-panel">
      <div className="board-tools">
        <label className="search-field">
          <span aria-hidden="true">⌕</span>
          <input
            aria-label="Search tasks"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tasks, tags, people..."
          />
        </label>
        <select aria-label="Filter by assignee" value={owner} onChange={(event) => setOwner(event.target.value)}>
          <option value="all">Everyone</option>
          {members.map((member) => (
            <option key={member.id} value={member.id}>{member.fullName}</option>
          ))}
        </select>
        <button
          type="button"
          className={'filter-pill' + (mine ? ' on' : '')}
          onClick={() => setMine((value) => !value)}
          aria-pressed={mine}
        >
          Only mine
        </button>
        <span className="board-count">{visible.length} tasks</span>
 <button className="btn gold small" type="button" onClick={() => { setError(null); setOpen(true); }}>+ New task</button>
      </div>

      <div className="board" role="list" aria-label="Task board columns">
        {columns.map((column) => {
          const items = visible.filter((task) => task.status === column.id);
          return (
            <div className={'column ' + column.id} key={column.id} role="listitem">
 <div className="column-head">
 <strong>{column.label}</strong>
 <span className="count">{items.length}</span>
 </div>
 <div className="column-hint">{column.hint}</div>
 <div className="kanban-list">
                {items.length === 0 && <button className="add-task" type="button" onClick={() => { setError(null); setOpen(true); }}>Nothing here yet · add one</button>}
                {items.map((task) => (
 <article className={'task-card' + (task.status === 'done' ? ' is-done' : '')} key={task.id}>
 <div className="task-top">
 <span className={'priority priority-' + task.priority}>{task.priority}</span>
 {task.recurrence !== 'none' && <span className="repeat-mark" title={'Repeats ' + task.recurrence}>↻ {task.recurrence}</span>}
 {(task.comments.length > 0 || task.evidence) && (
 <span className="task-signals" title="Thread and evidence">
 {task.comments.length > 0 && <span>◌ {task.comments.length}</span>}
 {task.evidence && <span>▣</span>}
 </span>
 )}
 </div>
 <button className="task-open" type="button" onClick={() => onOpen(task)}>
 <h3>{task.title}</h3>
 {task.description && <p>{task.description}</p>}
 </button>
 {(task.tags.length > 0 || task.difficulty || task.githubRepoUrl) && (
 <div className="tag-row">
 {task.difficulty && <span className="tag">D{task.difficulty} · E{task.effort ?? 3} · U{task.uniqueness ?? 2}</span>}
 {task.githubRepoUrl && <span className="tag">GitHub ✓</span>}
 {task.tags.slice(0, 2).map((tag) => <span className="tag" key={tag}>{tag}</span>)}
 </div>
 )}
 <div className="task-foot">
 <span className="task-owner">
 <span className="avatar xs">{initials(task.assigneeName ?? 'Unassigned')}</span>
 <span>{task.assigneeName?.split(' ')[0] ?? 'Open'}</span>
 </span>
 <span className={'task-date' + (task.status !== 'done' && dueLabel(task.dueDate) === 'Overdue' ? ' overdue' : '')}>
 {task.dueDate ? dueLabel(task.dueDate) : 'No date'}
 </span>
 </div>
 <div className="task-status">
 <select
 aria-label={'Status for ' + task.title}
 value={task.status}
 onChange={(event) => onStatus(task, event.target.value as TaskStatus)}
 >
 {columns.map((option) => (
 <option key={option.id} value={option.id} disabled={option.id === 'done' && !canManage}>
 {option.label}
 </option>
 ))}
 </select>
 {canManage && (
 <button className="task-delete" type="button" aria-label={'Delete ' + task.title} onClick={() => onDelete(task.id)}>
 ⌫
 </button>
 )}
 </div>
 </article>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {open && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="task-modal-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <div>
                <span className="tiny gold">New commitment</span>
                <h2 id="task-modal-title" className="serif">Create a task</h2>
              </div>
              <button className="icon-btn" type="button" aria-label="Close" onClick={() => setOpen(false)}>×</button>
            </div>
            <form onSubmit={submit}>
 {error && <div className="field-error" role="alert">{error}</div>}
              <div className="field">
                <label htmlFor="task-title">Title</label>
                <input id="task-title" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="Write the smallest shippable version" required minLength={3} maxLength={120} autoFocus />
              </div>
              <div className="field">
                <label htmlFor="task-desc">Definition of done</label>
                <textarea id="task-desc" value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="What does finished look like? Link the evidence expected." maxLength={1200} />
              </div>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="task-priority">Priority</label>
                  <select id="task-priority" value={draft.priority} onChange={(event) => setDraft({ ...draft, priority: event.target.value as TaskPriority })}>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="task-owner">Assignee</label>
                  <select id="task-owner" value={draft.assigneeId} onChange={(event) => setDraft({ ...draft, assigneeId: event.target.value })}>
                    <option value="">Unassigned</option>
                    {members.map((member) => <option key={member.id} value={member.id}>{member.fullName}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="task-due">Due date</label>
                  <input id="task-due" type="date" value={draft.dueDate} onChange={(event) => setDraft({ ...draft, dueDate: event.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="task-repeat">Repeat</label>
                  <select id="task-repeat" value={draft.recurrence} onChange={(event) => setDraft({ ...draft, recurrence: event.target.value as Recurrence })}>
                    <option value="none">Does not repeat</option>
                    <option value="daily">Daily goal</option>
                    <option value="weekly">Weekly goal</option>
                    <option value="monthly">Monthly goal</option>
                  </select>
                </div>
              </div>
              <div className="rating-grid">
                <div className="field">
                  <label htmlFor="task-difficulty">Difficulty</label>
                  <select id="task-difficulty" value={draft.difficulty} onChange={(event) => setDraft({ ...draft, difficulty: Number(event.target.value) as Rating })}>
                    {RATINGS.map((value) => <option key={value} value={value}>{value} · {DIFFICULTY_LABELS[value]}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="task-effort">Effort</label>
                  <select id="task-effort" value={draft.effort} onChange={(event) => setDraft({ ...draft, effort: Number(event.target.value) as Rating })}>
                    {RATINGS.map((value) => <option key={value} value={value}>{value} · {EFFORT_LABELS[value]}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="task-uniqueness">Uniqueness</label>
                  <select id="task-uniqueness" value={draft.uniqueness} onChange={(event) => setDraft({ ...draft, uniqueness: Number(event.target.value) as Rating })}>
                    {RATINGS.map((value) => <option key={value} value={value}>{value} · {UNIQUENESS_LABELS[value]}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="task-tags">Tags</label>
                  <input id="task-tags" value={draft.tags} onChange={(event) => setDraft({ ...draft, tags: event.target.value })} placeholder="design, react, research" maxLength={240} />
                </div>
                <div className="field">
                  <label htmlFor="task-gh">GitHub repo / PR URL (+4 proof)</label>
                  <input id="task-gh" type="url" value={draft.githubRepoUrl} onChange={(event) => setDraft({ ...draft, githubRepoUrl: event.target.value })} placeholder="https://github.com/you/repo" maxLength={300} />
                </div>
              </div>
              <p className="hint" style={{ marginBottom: 12 }}>
                Estimated verified reward: <strong>+{estimatedReward.total} pts</strong> ({estimatedReward.reason})
              </p>
              <div className="modal-actions">
                <button className="btn ghost" type="button" onClick={() => setOpen(false)}>Cancel</button>
                <button className="btn gold" type="submit" disabled={!draft.title.trim()}>Create task</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
