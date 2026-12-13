import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import type { CopyKey } from '../lib/i18n';
import { loadDemo, saveDemo, uid } from '../lib/demoStore';
import type { DemoState } from '../lib/demoStore';
import { createTaskRepository } from '../lib/taskRepository';
import { supabase as supabaseClient } from '../lib/supabase';
import {
  canAdjustScore,
  canCreateTask,
  canEditTask,
  canManageSprint,
  canPostAnnouncement,
  canReviewSprint,
} from '../lib/permissions';
import type {
  Announcement,
  AppNotification,
  AuditEntry,
  GitHubRepo,
  Idea,
  IdeaApplication,
  PortfolioItem,
  Profile,
  RepoJudgeVerdict,
  RepoSubmission,
  Retro,
  Roadmap,
  Sprint,
  SprintFormat,
  SprintReview,
  SprintSubmission,
  SupportCase,
  Task,
  TaskStatus,
} from '../types';
import type { RepoInspection } from '../lib/githubApi';
import { initials, teamMembers } from '../lib/ui';
import {
  evaluateHackathonSubmission,
  HACKATHON_FORMATS,
  KUDOS_WEEKLY_LIMIT,
  kudosGivenThisWeek,
  pointsFor,
  relativeTime,
  rewardFor,
} from '../lib/score';
import { useScrollReveal } from '../lib/scrollReveal';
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
import GitHubAuthorizeModal from '../components/GitHubAuthorizeModal';
import GitHubLink from '../components/GitHubLink';
import NovaraMark from '../components/NovaraMark';
import UtilityControls from '../components/UtilityControls';

type Tab = WorkspaceTab;

const navGroups: { labelKey: CopyKey; items: { id: Tab; labelKey: CopyKey; icon: string; adminOnly?: boolean }[] }[] = [
  {
    labelKey: 'navWorkspace',
    items: [
      { id: 'overview', labelKey: 'tabOverview', icon: '◈' },
      { id: 'tasks', labelKey: 'tabTasks', icon: '☰' },
      { id: 'discover', labelKey: 'tabDiscover', icon: '◎' },
      { id: 'team', labelKey: 'tabTeams', icon: '⬡' },
      { id: 'sprints', labelKey: 'tabHackathons', icon: '✦' },
    ],
  },
  {
    labelKey: 'navAccount',
    items: [
      { id: 'scoreboard', labelKey: 'tabLeaderboard', icon: '♛' },
      { id: 'profile', labelKey: 'tabProfile', icon: '◯' },
      { id: 'notifications', labelKey: 'tabAlerts', icon: '◔' },
      { id: 'admin', labelKey: 'tabAdmin', icon: '◇', adminOnly: true },
    ],
  },
];

const titleKeys: Record<Tab, { eyebrow?: CopyKey; title?: CopyKey; sub?: CopyKey }> = {
  overview: {},
  tasks: { eyebrow: 'eyebrowTasks', title: 'titleTasks', sub: 'subTasks' },
  discover: { eyebrow: 'eyebrowDiscover', title: 'titleDiscover', sub: 'subDiscover' },
  team: { eyebrow: 'eyebrowTeams', title: 'titleTeams', sub: 'subTeams' },
  sprints: { eyebrow: 'eyebrowHackathons', title: 'titleHackathons', sub: 'subHackathons' },
  scoreboard: { eyebrow: 'eyebrowLeaderboard', title: 'titleLeaderboard', sub: 'subLeaderboard' },
  profile: { eyebrow: 'eyebrowProfile', title: 'titleProfile', sub: 'subProfile' },
  notifications: { eyebrow: 'eyebrowAlerts', title: 'titleAlerts', sub: 'subAlerts' },
  admin: { eyebrow: 'eyebrowAdmin', title: 'titleAdmin', sub: 'subAdmin' },
};

const nextDue = (recurrence: Task['recurrence'], dueDate?: string) => {
  const date = dueDate ? new Date(dueDate + 'T12:00:00') : new Date();
  if (recurrence === 'daily') date.setDate(date.getDate() + 1);
  if (recurrence === 'weekly') date.setDate(date.getDate() + 7);
  if (recurrence === 'monthly') date.setDate(date.getDate() + 30);
  return date.toISOString().slice(0, 10);
};

export default function Dashboard() {
  const { profile, signOut, mode, updateProfile, connectGitHub, disconnectGitHub, signInWithGitHub } = useAuth();
  const { t } = usePreferences();
  const contentRef = useRef<HTMLElement>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [state, setState] = useState<DemoState>(() => loadDemo());
  const [selected, setSelected] = useState<Task | null>(null);
  const [ghModalOpen, setGhModalOpen] = useState(false);
  const [ghBusy, setGhBusy] = useState(false);
  const [ghError, setGhError] = useState<string | null>(null);
  useScrollReveal(contentRef, tab);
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
    const requestedAssigneeId = canReview ? draft.assigneeId : profile!.id;
    if (!canCreateTask(profile!, requestedAssigneeId || undefined).allowed) return;
    const assignee = members.find((member) => member.id === requestedAssigneeId);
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
      // Difficulty, effort, and uniqueness are NEVER self-chosen; rated independently by a reviewer
      githubRepoUrl: draft.githubRepoUrl.trim() || undefined,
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

    // Only an independent Lead/Admin reviewer (never the assignee or a member) may set scoring ratings
    const allowRatingPatch = canReview && original.assigneeId !== profile!.id && original.status !== 'done';
    const {
      difficulty: reqDifficulty,
      effort: reqEffort,
      uniqueness: reqUniqueness,
      ...restPatch
    } = patch;

    const updated: Task = {
      ...original,
      ...restPatch,
      ...(allowRatingPatch && reqDifficulty !== undefined ? { difficulty: reqDifficulty } : {}),
      ...(allowRatingPatch && reqEffort !== undefined ? { effort: reqEffort } : {}),
      ...(allowRatingPatch && reqUniqueness !== undefined ? { uniqueness: reqUniqueness } : {}),
      ...(nextStatus ? { status: nextStatus as TaskStatus } : {}),
      updatedAt: now,
      ...(nextStatus === 'done' && original.status !== 'done'
        ? { completedAt: now }
        : nextStatus && nextStatus !== 'done'
          ? { completedAt: undefined }
          : {}),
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
    const target = state.tasks.find((task) => task.id === id);
    if (!target || !canEditTask(profile!, target).allowed) return;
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
    const target = state.ideas.find((idea) => idea.id === id);
    if (!target) return;
    if (profile!.role === 'member' && target.authorId !== profile!.id) return;
    commit({ ...state, ideas: state.ideas.map((idea) => (idea.id === id ? { ...idea, status } : idea)) });
  }

  function applyToIdea(ideaId: string, draft: { role: string; note: string }) {
    const target = state.ideas.find((idea) => idea.id === ideaId);
    if (!target) return;
    if ((target.applications ?? []).some((entry) => entry.applicantId === profile!.id)) return;
    const application: IdeaApplication = {
      id: uid('app'),
      ideaId,
      applicantId: profile!.id,
      applicantName: profile!.fullName,
      applicantMajor: profile!.major,
      role: draft.role,
      note: draft.note,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    const ideas = state.ideas.map((idea) =>
      idea.id === ideaId ? { ...idea, applications: [...(idea.applications ?? []), application] } : idea,
    );
    const notifications =
      target.authorId !== profile!.id
        ? [notify(target.authorId, 'New project application: ' + target.title, profile!.fullName + ' applied as ' + draft.role, 'review'), ...state.notifications]
        : state.notifications;
    commit({ ...state, ideas, notifications });
  }

  function decideIdeaApplication(ideaId: string, applicationId: string, status: IdeaApplication['status']) {
    const target = state.ideas.find((idea) => idea.id === ideaId);
    const app = target?.applications?.find((entry) => entry.id === applicationId);
    if (!target || !app) return;
    if (profile!.role === 'member' && target.authorId !== profile!.id) return;
    const ideas = state.ideas.map((idea) =>
      idea.id === ideaId
        ? {
            ...idea,
            applications: (idea.applications ?? []).map((entry) => (entry.id === applicationId ? { ...entry, status } : entry)),
          }
        : idea,
    );
    const notifications = [
      notify(app.applicantId, 'Application ' + status + ': ' + target.title, profile!.fullName + ' marked your ' + app.role + ' application as ' + status + '.', 'review'),
      ...state.notifications,
    ];
    commit({ ...state, ideas, notifications });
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
    // Whitelist safe user-editable fields (prevent role/id mass assignment)
    const safePatch: Partial<Profile> = {
      ...(patch.fullName !== undefined ? { fullName: patch.fullName } : {}),
      ...(patch.headline !== undefined ? { headline: patch.headline } : {}),
      ...(patch.major !== undefined ? { major: patch.major } : {}),
      ...(patch.skills !== undefined ? { skills: patch.skills } : {}),
      ...(patch.goals !== undefined ? { goals: patch.goals } : {}),
    };
    await updateProfile(safePatch);
    const updated = { ...profile!, ...safePatch };
    commit({ ...state, users: state.users.map((user) => (user.id === updated.id ? updated : user)), currentUser: updated });
  }

  function kudos(member: Profile) {
    if (member.id === profile!.id) return;
    if (kudosGivenThisWeek(state.audit, profile!.id) >= KUDOS_WEEKLY_LIMIT) return;
    const entry = auditEntry({ action: 'kudos', subject: member, delta: 2, reason: 'Recognised by a teammate for visible help.' });
    commit({
      ...state,
      audit: [entry, ...state.audit],
      notifications: [notify(member.id, 'You received kudos +2', profile!.fullName + ' recognised your help.', 'score'), ...state.notifications],
    });
  }

  function checkIn(member: Profile, note: string) {
    if (!canReview || !note.trim()) return;
    const entry = auditEntry({ action: 'check_in', subject: member, delta: 0, reason: 'Support check-in: ' + note.trim() });
    commit({
      ...state,
      audit: [entry, ...state.audit],
      notifications: [notify(member.id, 'A check-in from ' + profile!.fullName, note.trim(), 'support'), ...state.notifications],
    });
  }

  function adjust(member: Profile, delta: number, reason: string) {
    if (!canAdjustScore(profile!).allowed) return;
    const cleanReason = reason.trim();
    if (!Number.isInteger(delta) || delta === 0 || delta < -100 || delta > 100 || cleanReason.length < 5) return;
    const entry = auditEntry({ action: 'score_adjustment', subject: member, delta, reason: 'Manual adjustment: ' + cleanReason });
    commit({
      ...state,
      audit: [entry, ...state.audit],
      notifications: [notify(member.id, 'Your score was adjusted', (delta > 0 ? '+' : '') + delta + ' points · ' + cleanReason + ' · see the ledger for the reason.', 'score'), ...state.notifications],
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

  async function handleConnectGitHub(handle: string, repos: string[]) {
    const res = await connectGitHub(handle, repos);
    if (!res.error) {
      const updated: Profile = {
        ...profile!,
        githubHandle: handle.trim().replace(/^@/, ''),
        githubConnectedAt: new Date().toISOString(),
        githubRepos: repos,
      };
      commit({ ...state, users: state.users.map((user) => (user.id === updated.id ? updated : user)), currentUser: updated });
    }
    return res;
  }

  async function handleDisconnectGitHub() {
    const res = await disconnectGitHub();
    if (!res.error) {
      const updated: Profile = { ...profile!, githubHandle: undefined, githubConnectedAt: undefined, githubRepos: [] };
      commit({ ...state, users: state.users.map((user) => (user.id === updated.id ? updated : user)), currentUser: updated });
    }
    return res;
  }

  function submitRepo(inspection: RepoInspection, verdict: RepoJudgeVerdict) {
    const { repo, latestCommitSha } = inspection;
    const now = new Date().toISOString();
    const existing = state.repoSubmissions.find(
      (item) => item.ownerId === profile!.id && item.repoFullName.toLowerCase() === repo.fullName.toLowerCase(),
    );

    let delta = 0;
    if (!existing) {
      delta = verdict.pointsAwarded;
    } else if (existing.latestCommitSha !== latestCommitSha && verdict.pointsAwarded > existing.verdict.pointsAwarded) {
      // Anti-farming: award only the positive upgrade delta on genuinely new commits
      delta = verdict.pointsAwarded - existing.verdict.pointsAwarded;
    }

    const nextSub: RepoSubmission = {
      id: existing?.id ?? uid('repo'),
      ownerId: profile!.id,
      ownerName: profile!.fullName,
      repoFullName: repo.fullName,
      repoName: repo.name,
      htmlUrl: repo.htmlUrl,
      homepage: repo.homepage,
      description: repo.description,
      language: repo.language,
      stars: repo.stars,
      forks: repo.forks,
      topics: repo.topics,
      pushedAt: repo.pushedAt,
      lastSyncedAt: now,
      latestCommitSha: latestCommitSha ?? existing?.latestCommitSha,
      hasPendingUpdate: false,
      verdict: existing && delta === 0 && existing.verdict.pointsAwarded > verdict.pointsAwarded
        ? { ...verdict, pointsAwarded: existing.verdict.pointsAwarded }
        : verdict,
    };

    const repoSubmissions = existing
      ? state.repoSubmissions.map((item) => (item.id === existing.id ? nextSub : item))
      : [nextSub, ...state.repoSubmissions];

    const audit =
      delta > 0
        ? [
            auditEntry({
              action: 'repo_judged',
              subject: profile!,
              delta,
              reason: `GitHub repo verified: ${repo.fullName} · ${verdict.total}/100${latestCommitSha ? ' (#' + latestCommitSha.slice(0, 7) + ')' : ''}`,
            }),
            ...state.audit,
          ]
        : state.audit;

    const notifications =
      delta > 0
        ? [
            notify(
              profile!.id,
              `Repo verified: +${delta} pts`,
              `${repo.fullName} scored ${verdict.total}/100 (${verdict.engine === 'freellmapi' ? 'FreeLLMAPI' : 'Automated Rubric'}).`,
              'score',
            ),
            ...state.notifications,
          ]
        : state.notifications;

    commit({ ...state, repoSubmissions, audit, notifications });
  }

  function syncSubmittedRepos(liveRepos: GitHubRepo[]) {
    const byName = new Map(liveRepos.map((r) => [r.fullName.toLowerCase(), r]));
    let changed = false;
    const now = new Date().toISOString();
    const repoSubmissions = state.repoSubmissions.map((sub) => {
      if (sub.ownerId !== profile!.id) return sub;
      const live = byName.get(sub.repoFullName.toLowerCase());
      if (!live) return sub;
      const repoChanged =
        live.pushedAt !== sub.pushedAt ||
        live.description !== sub.description ||
        live.stars !== sub.stars ||
        live.forks !== sub.forks ||
        live.homepage !== sub.homepage ||
        live.language !== sub.language;
      if (!repoChanged) return sub;
      changed = true;
      const newerPush = new Date(live.pushedAt).getTime() > new Date(sub.verdict.judgedAt).getTime() + 60_000;
      return {
        ...sub,
        description: live.description,
        homepage: live.homepage,
        language: live.language,
        stars: live.stars,
        forks: live.forks,
        topics: live.topics,
        pushedAt: live.pushedAt,
        lastSyncedAt: now,
        hasPendingUpdate: newerPush || sub.hasPendingUpdate,
      };
    });
    if (changed) commit({ ...state, repoSubmissions });
  }

  function exportMyData() {
    const payload = {
      exportedAt: new Date().toISOString(),
      profile,
      tasks: state.tasks.filter((task) => task.assigneeId === profile!.id || task.createdBy === profile!.id),
      githubRepoSubmissions: state.repoSubmissions.filter((item) => item.ownerId === profile!.id),
      hackathonSubmissions: state.sprints.flatMap((sprint) =>
        sprint.submissions.filter((sub) => sub.authorId === profile!.id).map((sub) => ({ sprint: sprint.name, ...sub })),
      ),
      roadmap: state.roadmaps.filter((item) => item.ownerId === profile!.id),
      portfolio: state.portfolio.filter((item) => item.ownerId === profile!.id),
      scoreLedger: state.audit.filter((entry) => entry.subjectId === profile!.id),
      supportCases: state.supportCases.filter((item) => item.authorId === profile!.id),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'novara-' + (profile!.githubHandle || profile!.id) + '-export.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  function createSupportCase(draft: { kind: SupportCase['kind']; subject: string; details: string }) {
    const now = new Date().toISOString();
    const item: SupportCase = {
      id: uid('sc'),
      authorId: profile!.id,
      authorName: profile!.fullName,
      kind: draft.kind,
      subject: draft.subject,
      details: draft.details,
      status: 'open',
      createdAt: now,
      updatedAt: now,
    };
    const admins = members.filter((member) => member.role === 'admin' && member.id !== profile!.id);
    const notifications = [
      ...admins.map((admin) => notify(admin.id, 'New ' + draft.kind.replace('_', ' ') + ': ' + draft.subject, profile!.fullName + ': ' + draft.details.slice(0, 90), 'support')),
      ...state.notifications,
    ];
    commit({ ...state, supportCases: [item, ...state.supportCases], notifications });
  }

  function resolveSupportCase(id: string, status: SupportCase['status'], resolution: string) {
    if (profile!.role !== 'admin') return;
    const target = state.supportCases.find((item) => item.id === id);
    if (!target) return;
    const now = new Date().toISOString();
    const supportCases = state.supportCases.map((item) =>
      item.id === id ? { ...item, status, resolution, resolvedBy: profile!.fullName, updatedAt: now } : item,
    );
    const notifications = [
      notify(target.authorId, 'Case ' + status.replace('_', ' ') + ': ' + target.subject, resolution, 'support'),
      ...state.notifications,
    ];
    commit({ ...state, supportCases, notifications });
  }

  function toggleSprintRun(sprint: Sprint) {
    if (!canManageSprint(profile!).allowed) return;
    commit({ ...state, sprints: state.sprints.map((item) => (item.id === sprint.id ? { ...item, runMode: !item.runMode } : item)) });
  }

  function setSprintStatus(sprint: Sprint, status: Sprint['status']) {
    if (!canManageSprint(profile!).allowed) return;
    commit({ ...state, sprints: state.sprints.map((item) => (item.id === sprint.id ? { ...item, status } : item)) });
  }

  function toggleChecklist(sprintId: string, itemId: string) {
    commit({
      ...state,
      sprints: state.sprints.map((item) =>
        item.id === sprintId
          ? {
              ...item,
              checklist: (item.checklist ?? []).map((chk) => (chk.id === itemId ? { ...chk, done: !chk.done } : chk)),
            }
          : item,
      ),
    });
  }

  function createSprint(draft: { name: string; theme: string; format: SprintFormat; startAt: string; endAt: string }) {
    if (!canManageSprint(profile!).allowed) return;
    const today = new Date().toISOString().slice(0, 10);
    const defaultChecklist =
      draft.format === 'review'
        ? [
            { id: uid('chk'), text: 'Reproduce every finding with clear steps', done: false },
            { id: uid('chk'), text: 'Submit PRs or patches with regression checks', done: false },
            { id: uid('chk'), text: 'Record lessons and next-round hardening actions', done: false },
          ]
        : [
            { id: uid('chk'), text: 'State the target problem and what makes your approach unique', done: false },
            { id: uid('chk'), text: 'Attach working demo link and GitHub repository proof', done: false },
            { id: uid('chk'), text: 'Complete the session log (outcome, lessons, next action)', done: false },
          ];
    const sprint: Sprint = {
      id: uid('s'),
      name: draft.name.trim(),
      theme: draft.theme.trim(),
      format: draft.format,
      startAt: draft.startAt || today,
      endAt: draft.endAt || today,
      status: 'upcoming',
      joinCode: 'NOVA-' + uid('x').slice(-3).toUpperCase(),
      runMode: false,
      checklist: defaultChecklist,
      submissions: [],
    };
    commit({ ...state, sprints: [sprint, ...state.sprints] });
  }

  function submitSprint(draft: {
    sprintId: string;
    summary: string;
    evidence: string;
    demoUrl: string;
    githubUrl: string;
    outcome: string;
    lessons: string;
    nextAction: string;
  }) {
    const target = state.sprints.find((item) => item.id === draft.sprintId);
    if (!target || target.status === 'closed') return;
    // Enforce one submission per student per hackathon
    if (target.submissions.some((entry) => entry.authorId === profile!.id)) return;
    const submission: SprintSubmission = {
      id: uid('sub'),
      authorId: profile!.id,
      authorName: profile!.fullName,
      summary: draft.summary.trim(),
      evidence: draft.evidence.trim(),
      demoUrl: draft.demoUrl.trim() || undefined,
      githubUrl: draft.githubUrl.trim() || undefined,
      outcome: draft.outcome.trim() || undefined,
      lessons: draft.lessons.trim() || undefined,
      nextAction: draft.nextAction.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    const sprints = state.sprints.map((sprint) =>
      sprint.id === draft.sprintId ? { ...sprint, submissions: [...sprint.submissions, submission] } : sprint,
    );
    const leads = members.filter((member) => member.role !== 'member');
    const notifications = target.runMode
      ? state.notifications
      : [
          ...leads.map((lead) =>
            notify(lead.id, 'Hackathon submission ready for review', profile!.fullName + ': ' + submission.summary.slice(0, 90), 'review'),
          ),
          ...state.notifications,
        ];
    commit({ ...state, sprints, notifications });
  }

  function publishReview(submission: SprintSubmission, sprint: Sprint, _clientPreview: SprintReview) {
    if (!canReviewSprint(profile!).allowed) return;
    if (submission.authorId === profile!.id || submission.review) return;
    // Re-evaluate rubric deterministically at the boundary instead of trusting client-supplied score numbers
    const computed = evaluateHackathonSubmission(submission, sprint);
    const pointsAwarded = computed.pointsAwarded ?? 0;
    const review: SprintReview = {
      ...computed,
      lines: computed.lines.map((line) => ({ ...line })),
      publishedBy: profile!.fullName,
      publishedAt: new Date().toISOString(),
    };
    const sprints = state.sprints.map((item) =>
      item.id === sprint.id
        ? {
            ...item,
            submissions: item.submissions.map((entry) => (entry.id === submission.id ? { ...entry, review } : entry)),
          }
        : item,
    );
    const author = members.find((member) => member.id === submission.authorId);
    const formatLabel = HACKATHON_FORMATS[sprint.format ?? 'deep'].label;
    const audit = author
      ? [
          auditEntry({
            action: 'sprint_review',
            subject: author,
            delta: pointsAwarded,
            reason: sprint.name + ' (' + formatLabel + ') · ' + review.total + '/100' + (review.tier ? ' · ' + review.tier : ''),
          }),
          ...state.audit,
        ]
      : state.audit;
    const notifications =
      author && !sprint.runMode
        ? [
            notify(
              author.id,
              'Hackathon review published: +' + pointsAwarded + ' pts',
              sprint.name + ' · ' + review.total + '/100. ' + (review.studyNotes?.[0] ?? 'Keep pushing your ceiling.'),
              'score',
            ),
            ...state.notifications,
          ]
        : state.notifications;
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
 const alreadyAwarded =
   Boolean(step.awarded) ||
   state.audit.some(
     (entry) =>
       entry.subjectId === profile!.id &&
       entry.action === 'roadmap_milestone' &&
       entry.reason.includes(step.title),
   );
 const shouldAward = completing && !alreadyAwarded;
 const nextRoadmap: Roadmap = {
 ...roadmap,
 steps: roadmap.steps.map((item) =>
   item.id === stepId
     ? {
         ...item,
         done: completing,
         awarded: item.awarded || shouldAward,
         completedAt: completing ? new Date().toISOString() : undefined,
       }
     : item,
 ),
 };
 const roadmaps = state.roadmaps.map((item) => (item.id === roadmap.id ? nextRoadmap : item));
 const audit = shouldAward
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
  if (!canPostAnnouncement(profile!).allowed) return;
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

  async function handleModalGitHubAuthorize(input: { handle: string; fullName: string }) {
    setGhBusy(true);
    setGhError(null);
    const res =
      mode === 'supabase'
        ? await signInWithGitHub()
        : await handleConnectGitHub(input.handle, profile!.githubRepos ?? []);
    setGhBusy(false);
    if (res.error) {
      setGhError(res.error);
      return;
    }
    setGhModalOpen(false);
  }

  const activeTitle = titleKeys[tab];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="side-brand">
          <div className="brand-mark">
            <NovaraMark size={32} />
            <span>{t('brandName')}</span>
          </div>
          <span className="tiny side-sub">{t('studentOs')}</span>
        </div>

        <nav aria-label="Primary">
          {visibleGroups.map((group) => (
            <div className="nav-group" key={group.labelKey}>
              <span className="nav-label">{t(group.labelKey)}</span>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={'nav-item' + (tab === item.id ? ' active' : '')}
                  aria-current={tab === item.id ? 'page' : undefined}
                  onClick={() => setTab(item.id)}
                >
                  <span className="nav-icon" aria-hidden="true">{item.icon}</span>
                  <span className="nav-text"><span className="nav-long">{t(item.labelKey)}</span><span className="nav-short">{t(item.labelKey)}</span></span>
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
              <span className="tiny">{pointsFor(state.audit, profile.id)} {t('points')} · {profile.role}</span>
            </div>
          </div>
          <GitHubLink className="icon-btn light github-link" />
          <button className="icon-btn light" type="button" aria-label={t('signOut')} title={t('signOut')} onClick={() => void signOut()}>⇥</button>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-title">
            <span className="tiny muted">{profile.team ?? t('brandName')}</span>
            <strong>{activeTitle.title ? t(activeTitle.title) : t('navWorkspace')}</strong>
          </div>
          <div className="topbar-actions">
            <button
              className="btn ghost small topbar-gh-btn"
              type="button"
              onClick={() => {
                if (profile.githubHandle) {
                  setTab('profile');
                } else {
                  setGhError(null);
                  setGhModalOpen(true);
                }
              }}
              title={profile.githubHandle ? '@' + profile.githubHandle : t('connectGitHub')}
            >
              {profile.githubHandle ? '@' + profile.githubHandle : t('connectGitHub')}
            </button>
            <UtilityControls compact />
            <button className="icon-btn" type="button" aria-label={unread + ' ' + t('tabAlerts')} onClick={() => setTab('notifications')}>
              ◔{unread > 0 && <span className="dot" />}
            </button>
            <button className="topbar-user" type="button" onClick={() => setTab('profile')}>
              <span className="avatar xs">{initials(profile.fullName)}</span>
              <span className="tiny">{profile.fullName.split(' ')[0]}</span>
            </button>
          </div>
        </header>

        <main className="app-content" ref={contentRef}>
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
                  <span className="tiny gold">{t('eyebrowTasks')}</span>
                  <h1 className="serif">{t('titleTasks')}</h1>
                  <p className="lede">{t('subTasks')}</p>
                </div>
                <span className="tiny muted">{mode === 'demo' ? t('demoWorkspaceTag') : t('liveWorkspaceTag')}</span>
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
                  <span className="tiny gold">{t('eyebrowDiscover')}</span>
                  <h1 className="serif">{t('titleDiscover')}</h1>
                  <p className="lede">{t('subDiscover')}</p>
                </div>
              </header>
              <IdeaBoard
                ideas={state.ideas}
                profile={profile}
                onVote={voteIdea}
                onCreate={createIdea}
                onStatus={setIdeaStatus}
                onApply={applyToIdea}
                onDecideApplication={decideIdeaApplication}
              />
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
                  <span className="tiny gold">{t('eyebrowHackathons')}</span>
                  <h1 className="serif">{t('titleHackathons')}</h1>
                  <p className="lede">{t('subHackathons')}</p>
                </div>
                <span className="tiny muted">{t('rubricBadge')}</span>
              </header>
              <HackathonHub
                profile={profile}
                members={members}
                sprints={state.sprints}
                onToggleRunMode={toggleSprintRun}
                onSetSprintStatus={setSprintStatus}
                onToggleChecklist={toggleChecklist}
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
                  <span className="tiny gold">{t('eyebrowLeaderboard')}</span>
                  <h1 className="serif">{t('titleLeaderboard')}</h1>
                  <p className="lede">{t('subLeaderboard')}</p>
                </div>
              </header>
              <Scoreboard
                profile={profile}
                members={members}
                tasks={state.tasks}
                sprints={state.sprints}
                audit={state.audit}
                onOpenAppeal={() => setTab('profile')}
              />
            </div>
          )}

          {tab === 'profile' && (
            <div className="profile-page">
              <ProfileView
                profile={profile}
                tasks={state.tasks}
                audit={state.audit}
                supportCases={state.supportCases}
                repoSubmissions={state.repoSubmissions}
                onSave={saveProfile}
                onConnectGitHub={handleConnectGitHub}
                onDisconnectGitHub={handleDisconnectGitHub}
                onSubmitRepo={submitRepo}
                onSyncRepos={syncSubmittedRepos}
                onExportData={exportMyData}
                onCreateSupportCase={createSupportCase}
              />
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
                        <span className="avatar">{initials(other?.fullName ?? 'Mentor')}</span>
                        <div>
                          <strong>{note.mentorId === profile.id ? 'Mentoring ' : 'Mentored by '}{other?.fullName ?? 'a teammate'}</strong>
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
                  <span className="tiny gold">{t('eyebrowAlerts')}</span>
                  <h1 className="serif">{t('titleAlerts')}</h1>
                  <p className="lede">{t('subAlerts')}</p>
                </div>
                <button className="btn ghost" type="button" onClick={markNotifications} disabled={unread === 0}>{t('markAllRead')}</button>
              </header>
              <section className="panel">
                {notifications.length === 0 ? (
                  <div className="empty-state"><span className="empty-icon">◔</span><strong>{t('noNotifications')}</strong><p>{t('noNotificationsSub')}</p></div>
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
              supportCases={state.supportCases}
              onCheckIn={checkIn}
              onResolveCase={resolveSupportCase}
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

      <GitHubAuthorizeModal
        open={ghModalOpen}
        mode={mode}
        busy={ghBusy}
        error={ghError}
        initialHandle={profile.githubHandle ?? ''}
        onClose={() => setGhModalOpen(false)}
        onAuthorize={handleModalGitHubAuthorize}
      />
    </div>
  );
}
