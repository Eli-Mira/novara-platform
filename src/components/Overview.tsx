import { useMemo } from 'react';
import { usePreferences } from '../context/PreferencesContext';
import type { AuditEntry, Idea, Profile, Task } from '../types';
import { activityBuckets, badgesFor, completionRate, levelFor, pointsFor, relativeTime, streakFor } from '../lib/score';
import { dueLabel, initials } from '../lib/ui';
import { deadlineRisk, isOverloaded, workloadFor } from '../lib/plan';
import FocusTimer from './FocusTimer';

export type WorkspaceTab = 'overview' | 'tasks' | 'discover' | 'team' | 'sprints' | 'scoreboard' | 'profile' | 'notifications' | 'admin';

export default function Overview({
  profile,
  tasks,
  ideas,
  audit,
  members,
  focusMinutes,
  onFocus,
  onOpenTask,
  onGo,
}: {
  profile: Profile;
  tasks: Task[];
  ideas: Idea[];
  audit: AuditEntry[];
  members: Profile[];
  focusMinutes: number;
  onFocus: (minutes: number) => void;
  onOpenTask: (task: Task) => void;
  onGo: (tab: WorkspaceTab) => void;
}) {
  const { t, lang, dir } = usePreferences();
  const points = pointsFor(audit, profile.id);
  const level = levelFor(points);
  const streak = streakFor(tasks, profile.id);
  const rate = completionRate(tasks);
  const buckets = activityBuckets(audit, profile.id);
  const max = Math.max(10, ...buckets.map((bucket) => bucket.value));
  const badges = badgesFor(profile, tasks, audit);
  const mine = tasks.filter((task) => task.assigneeId === profile.id);
  const upcoming = useMemo(
    () => mine
      .filter((task) => task.status !== 'done' && task.dueDate)
      .sort((a, b) => +new Date(a.dueDate!) - +new Date(b.dueDate!))
      .slice(0, 3),
    [mine],
  );
  const picks = useMemo(() => {
    const skills = (profile.skills ?? []).map((skill) => skill.toLowerCase());
    return [...ideas]
      .map((idea) => ({ idea, score: idea.votes + (idea.skills.some((skill) => skills.includes(skill.toLowerCase())) ? 3 : 0) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
      .map((entry) => entry.idea);
  }, [ideas, profile.skills]);
  const recent = audit.filter((entry) => entry.subjectId === profile.id).slice(0, 3);
 const risks = deadlineRisk(mine).slice(0, 3);
 const load = workloadFor(tasks, profile.id);
  const today = new Date().toLocaleDateString(lang === 'ar' ? 'ar-EG' : undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const hour = new Date().getHours();
  const greeting = hour < 12 ? t('greetMorning') : hour < 18 ? t('greetAfternoon') : t('greetEvening');

  return (
    <div className="overview">
      <header className="page-head">
        <div>
          <span className="tiny gold">{today}</span>
          <h1 className="serif">{greeting}, {profile.fullName.split(' ')[0]}.</h1>
          <p className="lede">{t('overviewLede')}</p>
        </div>
        <button className="btn" type="button" onClick={() => onGo('tasks')}>{t('goToTasks')} {dir === 'rtl' ? '←' : '→'}</button>
      </header>

      <div className="stat-grid">
        <div className="stat-card">
          <span className="tiny muted">{t('statPoints')} <i aria-hidden="true">♛</i></span>
          <strong>{points}</strong>
          <p>{level.name} · {Number.isFinite(level.next) ? level.next : '—'}</p>
        </div>
        <div className="stat-card">
          <span className="tiny muted">{t('statCompletion')} <i aria-hidden="true">◎</i></span>
          <strong>{rate}%</strong>
          <p>{tasks.filter((task) => task.status === 'done').length} / {tasks.length}</p>
        </div>
        <div className="stat-card">
          <span className="tiny muted">{t('statStreak')} <i aria-hidden="true">◉</i></span>
          <strong>{streak}d</strong>
          <p>{streak > 0 ? 'Keep the rhythm gentle.' : 'One finished task starts it.'}</p>
        </div>
        <div className="stat-card">
          <span className="tiny muted">{t('statFocus')} <i aria-hidden="true">◷</i></span>
          <strong>{focusMinutes} min</strong>
          <p>{focusMinutes > 0 ? 'Logged in focus blocks.' : '25 / 45 / 60 min'}</p>
        </div>
      </div>

      <div className="overview-grid">
        <div className="overview-main">
          <section className="panel rhythm-card">
            <div className="row between">
              <div>
                <h2 className="serif">{t('yourRhythm')}</h2>
                <p className="small muted">{t('rhythmSub')}</p>
              </div>
              <div className="rhythm-total"><strong>{points}</strong><span className="tiny">{t('totalPointsLabel')}</span></div>
            </div>
            <div className="chart" role="img" aria-label="Points earned over the last eight weeks">
              {buckets.map((bucket) => (
                <div className="chart-col" key={bucket.label}>
                  <div className="chart-track">
                    <div className="chart-bar" style={{ height: Math.max(3, (bucket.value / max) * 100) + '%' }} title={bucket.value + ' points'}>
                      <span>{bucket.value > 0 ? bucket.value : ''}</span>
                    </div>
                  </div>
                  <span className="chart-label">{bucket.label}</span>
                </div>
              ))}
            </div>
            <div className="rhythm-foot">
              <span>↗ On-time rate {tasks.filter((task) => task.status === 'done' && task.dueDate).length > 0 ? Math.round((tasks.filter((task) => task.status === 'done' && task.dueDate && new Date(task.completedAt ?? task.updatedAt) <= new Date(task.dueDate + 'T23:59:59')).length / tasks.filter((task) => task.status === 'done' && task.dueDate).length) * 100) : 0}%</span>
              <span>✧ {audit.filter((entry) => entry.subjectId === profile.id && entry.action === 'kudos').length} kudos received</span>
            </div>
          </section>

          <section className="panel">
            <div className="row between">
              <div>
                <h2 className="serif">Coming up</h2>
                <p className="small muted">Your next deadlines, in order.</p>
              </div>
              <button className="text-link" type="button" onClick={() => onGo('tasks')}>All tasks</button>
            </div>
            {upcoming.length === 0 ? (
              <div className="empty-state compact">
                <span className="empty-icon">▤</span>
                <strong>No upcoming deadlines</strong>
                <p>Nothing assigned with a date yet. A quiet week is allowed — or pick up a task from the board.</p>
                <button className="btn ghost small" type="button" onClick={() => onGo('tasks')}>Open task board</button>
              </div>
            ) : (
              <div className="deadline-list">
                {upcoming.map((task) => (
                  <button className="deadline" key={task.id} type="button" onClick={() => onOpenTask(task)}>
                    <span className={'date-chip' + (dueLabel(task.dueDate) === 'Overdue' ? ' overdue' : '')}>{dueLabel(task.dueDate)}</span>
                    <span className="deadline-body"><strong>{task.title}</strong><span>{task.status.replace('_', ' ')} · {task.priority}</span></span>
                    <span aria-hidden="true">→</span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="row between">
              <div>
                <h2 className="serif">Picked for you</h2>
                <p className="small muted">Matched to your major, skills, and load.</p>
              </div>
              <button className="text-link" type="button" onClick={() => onGo('discover')}>Discover</button>
            </div>
            <div className="pick-list">
              {picks.map((idea) => (
                <button type="button" className="pick-row" key={idea.id} onClick={() => onGo('discover')}>
                  <span>
                    <strong>{idea.title}</strong>
                    <span className="small muted">{idea.category} · {idea.major}</span>
                  </span>
                  <span className="pill">{idea.votes} votes</span>
                </button>
              ))}
            </div>
          </section>
        </div>

        <aside className="overview-side">
          <section className="panel risk-panel">
 <div className="row between">
 <h2 className="serif">Deadline radar</h2>
 <span className={'pill' + (risks.some((item) => item.level === 'overdue') ? ' danger' : '')}>{risks.length === 0 ? 'Clear' : risks.length === 1 ? '1 flag' : risks.length + ' flags'}</span>
 </div>
 <p className="small muted">A planning hint, never a mark against you.</p>
 {risks.length === 0 ? (
 <p className="small muted">No deadlines need attention. Keep the pace sustainable.</p>
 ) : (
 <div className="risk-list">
 {risks.map((item) => (
 <button className={'risk-row ' + item.level} type="button" key={item.task.id} onClick={() => onOpenTask(item.task)}>
 <span className="risk-dot" aria-hidden="true" />
 <span className="risk-body"><strong>{item.task.title}</strong><span>{item.reason}</span></span>
 <span className="risk-day">{item.days === 0 ? 'Today' : item.days < 0 ? Math.abs(item.days) + 'd late' : item.days + 'd'}</span>
 </button>
 ))}
 </div>
 )}
 {isOverloaded(tasks, profile.id) && (
 <div className="risk-load">
 <strong>{load} open tasks</strong>
 <span>That is a full plate. Ask a lead to reprioritize before taking more.</span>
 </div>
 )}
 </section>

 <FocusTimer minutesToday={focusMinutes} onComplete={onFocus} />

          <section className="panel">
            <div className="row between">
              <h2 className="serif">Your team</h2>
              <button className="text-link" type="button" onClick={() => onGo('team')}>Manage</button>
            </div>
            <p className="small muted">{profile.team ?? 'No team yet'} · {members.length} people</p>
            <div className="avatar-stack">
              {members.slice(0, 5).map((member) => (
                <span className="avatar" key={member.id} title={member.fullName}>{initials(member.fullName)}</span>
              ))}
            </div>
            <button className="btn ghost block small" type="button" onClick={() => onGo('team')}>Open team room</button>
          </section>

          <section className="panel">
            <div className="row between">
              <h2 className="serif">Badges</h2>
              <span className="tiny muted">{badges.filter((badge) => badge.unlocked).length}/{badges.length}</span>
            </div>
            <div className="badge-list">
              {badges.map((badge) => (
                <div className={'badge' + (badge.unlocked ? ' on' : '')} key={badge.id}>
                  <span className="badge-dot">{badge.unlocked ? '✓' : '◇'}</span>
                  <span><strong>{badge.label}</strong><span>{badge.description}</span></span>
                </div>
              ))}
            </div>
            <p className="hint">Badges mark habits. They never unlock roles or access.</p>
          </section>

          <section className="panel">
            <div className="row between">
              <h2 className="serif">Score activity</h2>
              <span className="tiny muted">Audited</span>
            </div>
            {recent.length === 0 ? (
              <p className="small muted">No score events yet. Your first reviewed task will show up here with its full reason.</p>
            ) : (
              <div className="audit-mini">
                {recent.map((entry) => (
                  <div className="audit-mini-row" key={entry.id}>
                    <span className="delta">+{entry.delta}</span>
                    <span><strong>{entry.action.replace('_', ' ')}</strong><span>{entry.reason}</span></span>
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
