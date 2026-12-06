import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { loadDemo, saveDemo, uid } from '../lib/demoStore';
import type { DemoState } from '../lib/demoStore';
import { createTaskRepository } from '../lib/taskRepository';
import { supabase as supabaseClient } from '../lib/supabase';
import type { Announcement, AppNotification, AuditEntry, Idea, PortfolioItem, Profile, Retro, Roadmap, Sprint, SprintSubmission, Task, TaskStatus } from '../types';
import { initials, teamMembers } from '../lib/ui';
import { pointsFor, relativeTime, rewardFor } from '../lib/score';
import TaskList, { type TaskDraft } from '../components/TaskList';
import IdeaBoard, { type IdeaDraft } from '../components/IdeaBoard';
import TaskDetail from '../components/TaskDetail';
import Overview, { type WorkspaceTab } from '../components/Overview';
import TeamView from '../components/TeamView';
import ProfileView from '../components/ProfileView';
import AdminView from '../components/AdminView';
import Scoreboard from '../components/Scoreboard';
import HackathonHub from '../components/HackathonHub';
import RoadmapView from '../components/RoadmapView';
import PortfolioView from '../components/PortfolioView';
import TeamRoom from '../components/TeamRoom';
import GitHubLink from '../components/GitHubLink';

type Tab = WorkspaceTab;

const navGroups: { label: string; items: { id: Tab; label: string; short?: string; icon: string; adminOnly?: boolean }[] }[] = [
  {
    label: 'Workspace',
    items: [
      { id: 'overview', label: 'Overview', icon: '◈' },
      { id: 'tasks', label: 'Tasks', icon: '☰' },
      { id: 'discover', label: 'Discover', icon: '◎' },
      { id: 'team', label: 'Teams', icon: '⬡' },
 { id: 'sprints', label: 'Sprints', icon: '✦' },
    ],
  },
  {
    label: 'Account',
    items: [
      { id: 'scoreboard', label: 'Scoreboard', short: 'Scores', icon: '♛' },
 { id: 'profile', label: 'Profile', icon: '◯' },
      { id: 'notifications', label: 'Notifications', short: 'Alerts', icon: '◔' },
      { id: 'admin', label: 'Admin', icon: '◇', adminOnly: true },
    ],
  },
];

const titles: Record<Tab, { eyebrow: string; title: string; sub: string }> = {
  overview: { eyebrow: '', title: '', sub: '' },
  tasks: { eyebrow: 'Sprint board', title: 'Tasks', sub: 'A shared definition of done, assigned to a person, with a date.' },
  discover: { eyebrow: 'Discovery', title: 'Project board', sub: 'Real problems, honest scopes, and the skills each idea still needs.' },
  team: { eyebrow: 'Workspace', title: 'Teams', sub: 'Small groups, explicit roles, shared accountability.' },
 sprints: { eyebrow: 'Novara', title: 'Micro-hackathons', sub: 'Short sprints with a real outcome, a transparent rubric, and a review you can learn from.' },
 scoreboard: { eyebrow: 'Recognition', title: 'Scoreboard', sub: 'Every point has a visible reason. Rank is context, never consequence.' },
  profile: { eyebrow: 'Profile', title: 'The proof, not the pitch.', sub: 'Skills, goals, and reviewed work.' },
  notifications: { eyebrow: 'Inbox', title: 'Notifications', sub: 'Reviews, score events, and support notes.' },
  admin: { eyebrow: 'Admin', title: 'Platform health', sub: 'Support signals, review queue, and every score change.' },
};

const nextDue = (recurrence: Task['recurrence'], dueDate?: string) => {
  const date = dueDate ? new Date(dueDate + 'T12:00:00') : new Date();
  if (recurrence === 'daily') date.setDate(date.getDate() + 1);
  if (recurrence === 'weekly') date.setDate(date.getDate() + 7);
  if (recurrence === 'monthly') date.setDate(date.getDate() + 30);
  return date.toISOString().slice(0, 10);
};

export default function Dashboard() {
  const { profile, signOut, mode, updateProfile } = useAuth();
  const [tab, setTab] = useState<Tab>('overview');
  const [state, setState] = useState<DemoState>(() => loadDemo());
  const [selected, setSelected] = useState<Task | null>(null);
  const [theme, setTheme] = useState<'paper' | 'midnight'>(() => {
    const saved = localStorage.getItem('novara_theme_v1');
    if (saved === 'midnight' || saved === 'paper') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'midnight' : 'paper';
  });
  const [focusMinutes, setFocusMinutes] = useState(() => {
    try {
      const raw = localStorage.getItem('novara_focus_v1');
      const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
      return map[profile?.id ?? 'guest'] ?? 0;
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    const html = document.scrollingElement;
    if (html) html.scrollTop = 0;
    window.scrollTo(0, 0);
  }, [tab]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('novara_theme_v1', theme);
  }, [theme]);

  const members = useMemo(
    () => (profile ? teamMembers(state.users, profile) : state.users),
    [state.users, profile],
  );

  const repo = useMemo(
    () =>
      mode === 'supabase' && supabaseClient
        ? createTaskRepository({ mode: 'supabase', supabase: supabaseClient, userId: profile?.id ?? 'guest' })
        : createTaskRepository({ mode: 'demo' }),
    [mode, profile?.id],
  );

  useEffect(() => {
    if (mode !== 'supabase') return;
    let alive = true;
    repo
      .listTasks()
      .then((tasks) => {
        if (alive) setState((current) => ({ ...current, tasks }));
      })
      .catch((error) => console.error('Task load failed', error));
    return () => {
      alive = false;
    };
  }, [mode, repo]);

  if (!profile) return null;

  const canReview = profile.role === 'admin' || profile.role === 'lead';
  const unread = state.notifications.filter((item) => item.userId === profile.id && !item.read).length;
  const visibleGroups = navGroups.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.adminOnly || profile.role === 'admin'),
  }));

  function commit(next: DemoState) {
    saveDemo(next);
    setState(next);
  }

  function commitTasks(next: DemoState) {
    repo.saveTasks(next).then(setState).catch((error) => console.error('Task save failed', error));
  }

  function notify(userId: string, title: string, body: string, kind: AppNotification['kind']) {
    return {
      id: uid('n'),
      userId,
      title,
      body,
      kind,
      read: false,
      createdAt: new Date().toISOString(),
    } as AppNotification;
  }

  function auditEntry(input: {
    action: AuditEntry['action'];
    subject: Profile;
    delta: number;
    reason: string;
  }): AuditEntry {
    return {
      id: uid('a'),
      actorId: profile!.id,
      actorName: profile!.fullName,
      action: input.action,
      subjectId: input.subject.id,
      subjectName: input.subject.fullName,
      delta: input.delta,
      reason: input.reason,
      createdAt: new Date().toISOString(),
    };
  }

  function createTask(draft: TaskDraft) {
    const now = new Date().toISOString();
    const assignee = members.find((member) => member.id === draft.assigneeId);
    const task: Task = {
      id: uid('t'),
      projectId: 'p-1',
      title: draft.title,
      description: draft.description,
      status: 'todo',
      priority: draft.priority,
      assigneeId: assignee?.id,
      assigneeName: assignee?.fullName,
      dueDate: draft.dueDate || undefined,
      createdBy: profile!.id,
      createdAt: now,
      updatedAt: now,
      tags: draft.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
      recurrence: draft.recurrence,
      comments: [],
    };
    const notifications = [...state.notifications];
    if (assignee && assignee.id !== profile!.id) {
      notifications.unshift(notify(assignee.id, 'A task was assigned to you', task.title + ' · due ' + (task.dueDate ?? 'no date'), 'review'));
    }
    commitTasks({ ...state, tasks: [task, ...state.tasks], notifications });
  }

  function updateTask(id: string, patch: Partial<Task>) {
    const original = state.tasks.find((task) => task.id === id);
    if (!original) return;
    const now = new Date().toISOString();
    let nextStatus = patch.status;
    let forcedReview = false;

    if (nextStatus === 'done' && !canReview) {
      nextStatus = 'review';
      forcedReview = true;
    }
    if (nextStatus === 'done' && original.assigneeId === profile!.id) {
      nextStatus = 'review';
      forcedReview = true;
    }

    const updated: Task = {
      ...original,
      ...patch,
      ...(nextStatus ? { status: nextStatus as TaskStatus } : {}),
      updatedAt: now,
      ...(nextStatus === 'done' && original.status !== 'done' ? { completedAt: now } : {}),
    };

    let tasks = state.tasks.map((task) => (task.id === id ? updated : task));
    let audit = [...state.audit];
    const notifications = [...state.notifications];

    if (nextStatus === 'done' && original.status !== 'done' && updated.assigneeId) {
      const subject = members.find((member) => member.id === updated.assigneeId);
      if (subject) {
        const reward = rewardFor(updated, true);
        audit = [auditEntry({ action: 'task_completed', subject, delta: reward.total, reason: updated.title + ' · ' + reward.reason }), ...audit];
        notifications.unshift(notify(subject.id, 'Task approved: +' + reward.total + ' points', updated.title + ' · ' + reward.reason, 'score'));
      }
      if (updated.recurrence !== 'none') {
        const followUp: Task = {
          ...updated,
          id: uid('t'),
          status: 'todo',
          completedAt: undefined,
          evidence: undefined,
          comments: [],
          dueDate: nextDue(updated.recurrence, updated.dueDate),
          createdAt: now,
          updatedAt: now,
        };
        tasks = [followUp, ...tasks];
      }
    }

    if (nextStatus !== 'done' && original.status === 'done') {
      const subject = members.find((member) => member.id === original.assigneeId);
      if (subject) {
        audit = [auditEntry({ action: 'task_reopened', subject, delta: 0, reason: original.title + ' · reopened; prior points stay in the ledger' }), ...audit];
      }
    }

    if (patch.comments && original.assigneeId && original.assigneeId !== profile!.id) {
      const latest = patch.comments[patch.comments.length - 1];
      if (latest) notifications.unshift(notify(original.assigneeId, 'New comment on ' + original.title, latest.authorName + ': ' + latest.body, 'review'));
    }

    if (forcedReview) {
      notifications.unshift(notify(profile!.id, 'Submitted for review', original.title + ' is waiting on another reviewer. Points are awarded after review.', 'review'));
    }

    commitTasks({ ...state, tasks, audit, notifications });
    if (selected?.id === id) setSelected(updated);
  }

  function deleteTask(id: string) {
    const next = { ...state, tasks: state.tasks.filter((task) => task.id !== id) };
    repo.deleteTask(id, next).then(setState).catch((error) => console.error('Task delete failed', error));
    if (selected?.id === id) setSelected(null);
  }

  function createIdea(draft: IdeaDraft) {
    const idea: Idea = {
      id: uid('i'),
      projectId: 'p-1',
      authorId: profile!.id,
      authorName: profile!.fullName,
      title: draft.title,
      body: draft.body,
      votes: 0,
      votedBy: [],
      status: 'new',
      createdAt: new Date().toISOString(),
      category: draft.category,
      major: draft.major,
      skills: draft.skills.split(',').map((skill) => skill.trim()).filter(Boolean),
    };
    commit({ ...state, ideas: [idea, ...state.ideas] });
  }

  function voteIdea(id: string) {
    commit({
      ...state,
      ideas: state.ideas.map((idea) => {
        if (idea.id !== id) return idea;
        const voted = idea.votedBy.includes(profile!.id);
        const votedBy = voted ? idea.votedBy.filter((userId) => userId !== profile!.id) : [...idea.votedBy, profile!.id];
        return { ...idea, votedBy, votes: votedBy.length };
      }),
    });
  }

  function setIdeaStatus(id: string, status: Idea['status']) {
    commit({ ...state, ideas: state.ideas.map((idea) => (idea.id === id ? { ...idea, status } : idea)) });
  }

  function addComment(body: string) {
    if (!selected) return;
    const comment = {
      id: uid('c'),
      taskId: selected.id,
      authorId: profile!.id,
      authorName: profile!.fullName,
      body,
      createdAt: new Date().toISOString(),
    };
    updateTask(selected.id, { comments: [...selected.comments, comment] });
  }

  async function saveProfile(patch: Partial<Profile>) {
    await updateProfile(patch);
    const updated = { ...profile!, ...patch };
    commit({ ...state, users: state.users.map((user) => (user.id === updated.id ? updated : user)), currentUser: updated });
  }

  function kudos(member: Profile) {
    const entry = auditEntry({ action: 'kudos', subject: member, delta: 2, reason: 'Recognised by a teammate for visible help.' });
    commit({
      ...state,
      audit: [entry, ...state.audit],
      notifications: [notify(member.id, 'You received kudos +2', profile!.fullName + ' recognised your help.', 'score'), ...state.notifications],
    });
  }

  function checkIn(member: Profile, note: string) {
    const entry = auditEntry({ action: 'check_in', subject: member, delta: 0, reason: 'Support check-in: ' + note });
    commit({
      ...state,
      audit: [entry, ...state.audit],
      notifications: [notify(member.id, 'A check-in from ' + profile!.fullName, note, 'support'), ...state.notifications],
    });
  }

  function adjust(member: Profile, delta: number, reason: string) {
    const entry = auditEntry({ action: 'score_adjustment', subject: member, delta, reason: 'Manual adjustment: ' + reason });
    commit({
      ...state,
      audit: [entry, ...state.audit],
      notifications: [notify(member.id, 'Your score was adjusted', (delta > 0 ? '+' : '') + delta + ' points · ' + reason + ' · see the ledger for the reason.', 'score'), ...state.notifications],
    });
  }

  function markNotifications() {
    commit({ ...state, notifications: state.notifications.map((item) => (item.userId === profile!.id ? { ...item, read: true } : item)) });
  }

  function exportReport() {
    const rows = [
      ['Member', 'Role', 'Major', 'Points', 'Open tasks', 'Done tasks', 'Blocked'],
      ...members.map((member) => {
        const owned = state.tasks.filter((task) => task.assigneeId === member.id);
        return [
          member.fullName,
          member.role,
          member.major ?? '',
          String(pointsFor(state.audit, member.id)),
          String(owned.filter((task) => task.status !== 'done').length),
          String(owned.filter((task) => task.status === 'done').length),
          String(owned.filter((task) => task.status === 'blocked').length),
        ];
      }),
      [],
      ['Date', 'Member', 'Action', 'Points', 'Reason', 'Actor'],
      ...state.audit.map((entry) => [entry.createdAt, entry.subjectName, entry.action, String(entry.delta), entry.reason, entry.actorName]),
    ];
    const csv = rows.map((row) => row.map((cell) => '"' + String(cell).replace(/"/g, '""') + '"').join(',')).join(String.fromCharCode(10));
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'novara-progress-report.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  function addFocus(minutes: number) {
    const next = focusMinutes + minutes;
    setFocusMinutes(next);
    try {
      const raw = localStorage.getItem('novara_focus_v1');
      const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
      localStorage.setItem('novara_focus_v1', JSON.stringify({ ...map, [profile!.id]: next }));
    } catch {
      // local persistence is best-effort in demo mode
    }
  }

function toggleSprintRun(sprint: Sprint) {
 commit({ ...state, sprints: state.sprints.map((item) => (item.id === sprint.id ? { ...item, runMode: !item.runMode } : item)) });
}

function createSprint(draft: { name: string; theme: string; startAt: string; endAt: string }) {
 const today = new Date().toISOString().slice(0, 10);
 const sprint: Sprint = {
 id: uid('s'),
 name: draft.name.trim(),
 theme: draft.theme.trim(),
 startAt: draft.startAt || today,
 endAt: draft.endAt || today,
 status: 'upcoming',
 joinCode: 'NOVA-' + uid('x').slice(-3).toUpperCase(),
 runMode: false,
 submissions: [],
 };
 commit({ ...state, sprints: [sprint, ...state.sprints] });
}

function submitSprint(draft: { sprintId: string; summary: string; evidence: string; demoUrl: string }) {
 const submission: SprintSubmission = {
 id: uid('sub'),
 authorId: profile!.id,
 authorName: profile!.fullName,
 summary: draft.summary.trim(),
 evidence: draft.evidence.trim(),
 demoUrl: draft.demoUrl.trim() || undefined,
 createdAt: new Date().toISOString(),
 };
 const sprints = state.sprints.map((sprint) => (sprint.id === draft.sprintId ? { ...sprint, submissions: [...sprint.submissions, submission] } : sprint));
 const leads = members.filter((member) => member.role !== 'member');
 const notifications = [
 ...leads.map((lead) => notify(lead.id, 'A sprint submission needs review', profile!.fullName + ': ' + submission.summary.slice(0, 90), 'review')),
 ...state.notifications,
 ];
 commit({ ...state, sprints, notifications });
}

function publishReview(submission: SprintSubmission, sprint: Sprint, result: { total: number; confidence: 'low' | 'medium' | 'high'; lines: { id: string; label: string; score: number; comment: string }[]; strengths: string[]; focusNext: string[] }) {
 const review = {
   ...result,
   lines: result.lines.map((line) => ({ ...line })),
   publishedBy: profile!.fullName,
   publishedAt: new Date().toISOString(),
 };
 const sprints = state.sprints.map((item) => (item.id === sprint.id
 ? { ...item, submissions: item.submissions.map((entry) => (entry.id === submission.id ? { ...entry, review } : entry)) }
 : item));
 const author = members.find((member) => member.id === submission.authorId);
 const audit = author
 ? [auditEntry({ action: 'sprint_review', subject: author, delta: 0, reason: sprint.name + ' · ' + review.total + '/100 · ' + review.focusNext.join(' ') }), ...state.audit]
 : state.audit;
 const notifications = [
 ...(author ? [notify(author.id, 'Your sprint review is published', sprint.name + ' · ' + review.total + '/100. Focus next: ' + (review.focusNext[0] ?? 'keep building.'), 'review')] : []),
 ...state.notifications,
 ];
 commit({ ...state, sprints, audit, notifications });
}

function createRoadmap(track: string, goal: string) {
 const tracks: Record<string, { title: string; hours: number; resource?: string }[]> = {
 frontend: [
   { title: 'Layout primitives and spacing scales', hours: 3, resource: 'Every Layout, chapters 1–2' },
   { title: 'Accessible form patterns', hours: 4, resource: 'MDN forms guide' },
   { title: 'Design tokens in CSS', hours: 2, resource: 'Novara design notes' },
   { title: 'State that survives a refresh', hours: 3, resource: 'React docs' },
   { title: 'Ship one reviewed surface', hours: 6, resource: 'Sprint board' },
 ],
 backend: [
   { title: 'Model the domain before the tables', hours: 3, resource: 'Supabase schema guide' },
   { title: 'Row-level security from day one', hours: 4, resource: 'Supabase RLS guide' },
   { title: 'Write the audit trail first', hours: 3, resource: 'Decision log' },
   { title: 'Idempotent endpoints', hours: 4 },
   { title: 'Ship one reviewed endpoint', hours: 6, resource: 'Sprint board' },
 ],
 product: [
   { title: 'Write a one-page problem brief', hours: 2 },
   { title: 'Run three student interviews', hours: 4 },
   { title: 'Define the smallest shippable slice', hours: 2 },
   { title: 'Instrument the outcome', hours: 3 },
   { title: 'Run a retrospective with evidence', hours: 3, resource: 'Retro board' },
 ],
 research: [
   { title: 'Frame the question without a solution', hours: 2 },
   { title: 'Recruit five representative students', hours: 3 },
   { title: 'Synthesise without flattening people', hours: 4 },
   { title: 'Turn findings into one decision', hours: 2 },
   { title: 'Present evidence to the team', hours: 3 },
 ],
 };
 const labels: Record<string, string> = { frontend: 'Frontend systems', backend: 'Backend and data', product: 'Product thinking', research: 'Research and discovery' };
 const roadmap: Roadmap = {
 id: uid('rm'),
 ownerId: profile!.id,
 track: labels[track] ?? 'Frontend systems',
 goal: goal.trim(),
 createdAt: new Date().toISOString(),
 steps: (tracks[track] ?? tracks.frontend).map((step) => ({ id: uid('step'), ...step, done: false })),
 };
 commit({ ...state, roadmaps: [roadmap, ...state.roadmaps] });
}

function toggleRoadmapStep(stepId: string) {
 const roadmap = state.roadmaps.find((item) => item.ownerId === profile!.id);
 if (!roadmap) return;
 const step = roadmap.steps.find((item) => item.id === stepId);
 if (!step) return;
 const completing = !step.done;
 const nextRoadmap: Roadmap = {
 ...roadmap,
 steps: roadmap.steps.map((item) => (item.id === stepId ? { ...item, done: completing, completedAt: completing ? new Date().toISOString() : undefined } : item)),
 };
 const roadmaps = state.roadmaps.map((item) => (item.id === roadmap.id ? nextRoadmap : item));
 const audit = completing
 ? [auditEntry({ action: 'roadmap_milestone', subject: profile!, delta: 5, reason: roadmap.track + ' · completed “' + step.title + '”' }), ...state.audit]
 : state.audit;
 commit({ ...state, roadmaps, audit });
}

function createRetro(draft: { keep: string; drop: string; try: string; action: string }) {
 const retro: Retro = {
 id: uid('retro'),
 authorId: profile!.id,
 authorName: profile!.fullName,
 sprintId: state.sprints.find((sprint) => sprint.status === 'live')?.id,
 keep: draft.keep.trim(),
 drop: draft.drop.trim(),
 try: draft.try.trim(),
 actions: draft.action.trim()
   ? [{ id: uid('ra'), text: draft.action.trim(), ownerId: profile!.id, ownerName: profile!.fullName, done: false }]
   : [],
 createdAt: new Date().toISOString(),
 };
 commit({ ...state, retros: [retro, ...state.retros] });
}

function toggleRetroAction(retroId: string, actionId: string) {
 commit({
 ...state,
 retros: state.retros.map((retro) => (retro.id === retroId
 ? { ...retro, actions: retro.actions.map((action) => (action.id === actionId ? { ...action, done: !action.done } : action)) }
 : retro)),
 });
}

function announce(draft: { title: string; body: string; tier: Announcement['tier'] }) {
 const item: Announcement = {
 id: uid('an'),
 authorId: profile!.id,
 authorName: profile!.fullName,
 title: draft.title.trim(),
 body: draft.body.trim(),
 tier: draft.tier,
 createdAt: new Date().toISOString(),
 };
 const notifications = members
   .filter((member) => member.id !== profile!.id)
   .map((member) => notify(member.id, 'Announcement: ' + item.title, item.body, 'system'));
 commit({ ...state, announcements: [item, ...state.announcements], notifications: [...notifications, ...state.notifications] });
}

function createPortfolioItem(draft: { title: string; summary: string; skills: string; link: string }) {
 const item: PortfolioItem = {
 id: uid('pf'),
 ownerId: profile!.id,
 title: draft.title.trim(),
 summary: draft.summary.trim(),
 skills: draft.skills.split(',').map((skill) => skill.trim()).filter(Boolean),
 link: draft.link.trim() || undefined,
 createdAt: new Date().toISOString(),
 };
 commit({ ...state, portfolio: [item, ...state.portfolio] });
}

  const notifications = state.notifications.filter((item) => item.userId === profile.id);
 const myRoadmap = state.roadmaps.find((roadmap) => roadmap.ownerId === profile.id);
 const myPortfolio = state.portfolio.filter((item) => item.ownerId === profile.id);
 const myMentorship = state.mentorship.filter((note) => note.mentorId === profile.id || note.menteeId === profile.id);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="side-brand">
          <div className="brand-mark">
            <span className="brand-dot">N</span>
            <span>Novara</span>
          </div>
          <span className="tiny side-sub">Student OS</span>
        </div>

        <nav aria-label="Primary">
          {visibleGroups.map((group) => (
            <div className="nav-group" key={group.label}>
              <span className="nav-label">{group.label}</span>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={'nav-item' + (tab === item.id ? ' active' : '')}
                  aria-current={tab === item.id ? 'page' : undefined}
                  onClick={() => setTab(item.id)}
                >
                  <span className="nav-icon" aria-hidden="true">{item.icon}</span>
                  <span className="nav-text"><span className="nav-long">{item.label}</span><span className="nav-short">{item.short ?? item.label}</span></span>
                  {item.id === 'notifications' && unread > 0 && <span className="nav-badge">{unread}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="side-user">
            <span className="avatar">{initials(profile.fullName)}</span>
            <div>
              <strong>{profile.fullName}</strong>
              <span className="tiny">{pointsFor(state.audit, profile.id)} points · {profile.role}</span>
            </div>
          </div>
          <GitHubLink className="icon-btn light github-link" />
 <button className="icon-btn light theme-side" type="button" aria-label="Toggle dark theme" onClick={() => setTheme(theme === 'paper' ? 'midnight' : 'paper')}>
 {theme === 'paper' ? '◐' : '☼'}
 </button>
          <button className="icon-btn light" type="button" aria-label="Sign out" onClick={() => void signOut()}>⇥</button>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-title">
            <span className="tiny muted">{profile.team ?? 'Novara workspace'}</span>
 <strong>{titles[tab].title || 'Workspace'}</strong>
          </div>
          <div className="topbar-actions">
            <button className="icon-btn" type="button" aria-label="Toggle dark theme" onClick={() => setTheme(theme === 'paper' ? 'midnight' : 'paper')}>
              {theme === 'paper' ? '◐' : '☼'}
            </button>
            <button className="icon-btn" type="button" aria-label={unread + ' unread notifications'} onClick={() => setTab('notifications')}>
              ◔{unread > 0 && <span className="dot" />}
            </button>
            <button className="topbar-user" type="button" onClick={() => setTab('profile')}>
              <span className="avatar xs">{initials(profile.fullName)}</span>
              <span className="tiny">{profile.fullName.split(' ')[0]}</span>
            </button>
          </div>
        </header>

        <main className="app-content">
          {tab === 'overview' && (
            <Overview
              profile={profile}
              tasks={state.tasks}
              ideas={state.ideas}
              audit={state.audit}
              members={members}
              focusMinutes={focusMinutes}
              onFocus={addFocus}
              onOpenTask={setSelected}
              onGo={setTab}
            />
          )}

          {tab === 'tasks' && (
            <div className="tasks-view">
              <header className="page-head">
                <div>
                  <span className="tiny gold">{titles.tasks.eyebrow}</span>
                  <h1 className="serif">{titles.tasks.title}</h1>
                  <p className="lede">{titles.tasks.sub}</p>
                </div>
                <span className="tiny muted">{mode === 'demo' ? 'Demo workspace · local persistence' : 'Live workspace'}</span>
              </header>
              <TaskList
                tasks={state.tasks}
                members={members}
                profile={profile}
                onCreate={createTask}
                onOpen={setSelected}
                onStatus={(task, status) => updateTask(task.id, { status })}
                onDelete={deleteTask}
              />
            </div>
          )}

          {tab === 'discover' && (
            <div className="discover-view">
              <header className="page-head">
                <div>
                  <span className="tiny gold">{titles.discover.eyebrow}</span>
                  <h1 className="serif">{titles.discover.title}</h1>
                  <p className="lede">{titles.discover.sub}</p>
                </div>
              </header>
              <IdeaBoard ideas={state.ideas} profile={profile} onVote={voteIdea} onCreate={createIdea} onStatus={setIdeaStatus} />
            </div>
          )}

          {tab === 'team' && (
 <div className="team-view">
 <TeamView profile={profile} members={members} tasks={state.tasks} audit={state.audit} onKudos={kudos} onGoTasks={() => setTab('tasks')} />
 <TeamRoom
 profile={profile}
 retros={state.retros}
 announcements={state.announcements}
 sprints={state.sprints}
 onCreateRetro={createRetro}
 onToggleAction={toggleRetroAction}
 onAnnounce={announce}
 />
 </div>
          )}

 {tab === 'sprints' && (
 <div className="sprints-view">
 <header className="page-head">
 <div>
 <span className="tiny gold">{titles.sprints.eyebrow}</span>
 <h1 className="serif">{titles.sprints.title}</h1>
 <p className="lede">{titles.sprints.sub}</p>
 </div>
 <span className="tiny muted">AI rubric · human publish</span>
 </header>
 <HackathonHub
 profile={profile}
 members={members}
 sprints={state.sprints}
 onToggleRunMode={toggleSprintRun}
 onCreateSprint={createSprint}
 onSubmit={submitSprint}
 onPublishReview={publishReview}
 />
 </div>
 )}

 {tab === 'scoreboard' && (
 <div className="scoreboard-view">
 <header className="page-head">
 <div>
 <span className="tiny gold">{titles.scoreboard.eyebrow}</span>
 <h1 className="serif">{titles.scoreboard.title}</h1>
 <p className="lede">{titles.scoreboard.sub}</p>
 </div>
 </header>
 <Scoreboard profile={profile} members={members} tasks={state.tasks} audit={state.audit} />
 </div>
 )}

 {tab === 'profile' && (
 <div className="profile-page">
 <ProfileView profile={profile} tasks={state.tasks} audit={state.audit} onSave={saveProfile} />
 <div className="growth-grid">
 <RoadmapView roadmap={myRoadmap} skills={profile.skills ?? []} onCreate={createRoadmap} onToggle={toggleRoadmapStep} />
 <PortfolioView profile={profile} items={myPortfolio} tasks={state.tasks} sprints={state.sprints} onCreate={createPortfolioItem} />
 </div>
 {myMentorship.length > 0 && (
 <section className="panel mentorship-panel">
 <div className="row between">
 <div>
 <span className="tiny gold">MENTORSHIP</span>
 <h2 className="serif">A second perspective</h2>
 </div>
 <span className="pill">{myMentorship[0].status}</span>
 </div>
 {myMentorship.map((note) => {
 const other = members.find((member) => member.id === (note.mentorId === profile.id ? note.menteeId : note.mentorId));
 return (
 <div className="mentorship-note" key={note.id}>
 <span className="avatar">{initials(other?.fullName ?? "Mentor")}</span>
 <div>
 <strong>{note.mentorId === profile.id ? "Mentoring " : "Mentored by "}{other?.fullName ?? "a teammate"}</strong>
 <p className="small muted">{note.body}</p>
 </div>
 </div>
 );
 })}
 </section>
 )}
 </div>
          )}

          {tab === 'notifications' && (
            <div className="notifications-view">
              <header className="page-head">
                <div>
                  <span className="tiny gold">Inbox</span>
                  <h1 className="serif">Notifications</h1>
                  <p className="lede">Reviews, score events, and support notes. Nothing here changes access on its own.</p>
                </div>
                <button className="btn ghost" type="button" onClick={markNotifications} disabled={unread === 0}>Mark all read</button>
              </header>
              <section className="panel">
                {notifications.length === 0 ? (
                  <div className="empty-state"><span className="empty-icon">◔</span><strong>No notifications yet</strong><p>Reviews, score changes, and check-ins will appear here.</p></div>
                ) : (
                  <div className="notification-list">
                    {notifications.map((item) => (
                      <div className={'notification' + (item.read ? '' : ' unread')} key={item.id}>
                        <span className={'notif-icon ' + item.kind} aria-hidden="true">{item.kind === 'score' ? '♛' : item.kind === 'review' ? '◌' : item.kind === 'support' ? '✧' : '◈'}</span>
                        <div>
                          <strong>{item.title}</strong>
                          <p>{item.body}</p>
                          <span className="tiny muted">{relativeTime(item.createdAt)}</span>
                        </div>
                        {!item.read && <span className="unread-dot" />}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {tab === 'admin' && profile.role === 'admin' && (
            <AdminView
              profile={profile}
              members={members}
              tasks={state.tasks}
              audit={state.audit}
              onCheckIn={checkIn}
              onAdjust={adjust}
              onExport={exportReport}
            />
          )}
        </main>
      </div>

      {selected && (
        <TaskDetail
          task={state.tasks.find((task) => task.id === selected.id) ?? selected}
          profile={profile}
          onClose={() => setSelected(null)}
          onPatch={(patch) => updateTask(selected.id, patch)}
          onComment={addComment}
        />
      )}
    </div>
  );
}
