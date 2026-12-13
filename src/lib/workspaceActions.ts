import type { DemoState } from './demoStore';
import { uid } from './demoStore';
import type { RepoInspection } from './githubApi';
import {
  canAdjustScore,
  canCreateTask,
  canManageSprint,
  canPostAnnouncement,
  canReviewSprint,
} from './permissions';
import {
  evaluateHackathonSubmission,
  HACKATHON_FORMATS,
  KUDOS_WEEKLY_LIMIT,
  kudosGivenThisWeek,
  pointsFor,
  rewardFor,
} from './score';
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
import type { TaskDraft } from '../components/TaskList';
import type { IdeaDraft } from '../components/IdeaBoard';

const ROADMAP_TRACKS: Record<string, { label: string; steps: { title: string; hours: number; resource?: string }[] }> = {
  frontend: {
    label: 'Frontend systems',
    steps: [
      { title: 'Layout primitives and spacing scales', hours: 3, resource: 'Every Layout, chapters 1–2' },
      { title: 'Accessible form patterns', hours: 4, resource: 'MDN forms guide' },
      { title: 'Design tokens in CSS', hours: 2, resource: 'Novara design notes' },
      { title: 'State that survives a refresh', hours: 3, resource: 'React docs' },
      { title: 'Ship one reviewed surface', hours: 6, resource: 'Sprint board' },
    ],
  },
  backend: {
    label: 'Backend and data',
    steps: [
      { title: 'Model the domain before the tables', hours: 3, resource: 'Supabase schema guide' },
      { title: 'Row-level security from day one', hours: 4, resource: 'Supabase RLS guide' },
      { title: 'Write the audit trail first', hours: 3, resource: 'Decision log' },
      { title: 'Idempotent endpoints', hours: 4 },
      { title: 'Ship one reviewed endpoint', hours: 6, resource: 'Sprint board' },
    ],
  },
  product: {
    label: 'Product thinking',
    steps: [
      { title: 'Write a one-page problem brief', hours: 2 },
      { title: 'Run three student interviews', hours: 4 },
      { title: 'Define the smallest shippable slice', hours: 2 },
      { title: 'Instrument the outcome', hours: 3 },
      { title: 'Run a retrospective with evidence', hours: 3, resource: 'Retro board' },
    ],
  },
  research: {
    label: 'Research and discovery',
    steps: [
      { title: 'Frame the question without a solution', hours: 2 },
      { title: 'Recruit five representative students', hours: 3 },
      { title: 'Synthesise without flattening people', hours: 4 },
      { title: 'Turn findings into one decision', hours: 2 },
      { title: 'Present evidence to the team', hours: 3 },
    ],
  },
};

const isReviewer = (actor: Profile) => actor.role === 'admin' || actor.role === 'lead';

function nextDue(recurrence: Task['recurrence'], dueDate?: string) {
  const date = dueDate ? new Date(dueDate + 'T12:00:00') : new Date();
  if (recurrence === 'daily') date.setDate(date.getDate() + 1);
  if (recurrence === 'weekly') date.setDate(date.getDate() + 7);
  if (recurrence === 'monthly') date.setDate(date.getDate() + 30);
  return date.toISOString().slice(0, 10);
}

export function makeNotification(
  userId: string,
  title: string,
  body: string,
  kind: AppNotification['kind'],
): AppNotification {
  return { id: uid('n'), userId, title, body, kind, read: false, createdAt: new Date().toISOString() };
}

export function makeAuditEntry(
  actor: Profile,
  input: { action: AuditEntry['action']; subject: Profile; delta: number; reason: string },
): AuditEntry {
  return {
    id: uid('a'),
    actorId: actor.id,
    actorName: actor.fullName,
    action: input.action,
    subjectId: input.subject.id,
    subjectName: input.subject.fullName,
    delta: input.delta,
    reason: input.reason,
    createdAt: new Date().toISOString(),
  };
}

export function applyTaskCreate(state: DemoState, actor: Profile, members: Profile[], draft: TaskDraft): DemoState | null {
  const requestedAssigneeId = isReviewer(actor) ? draft.assigneeId : actor.id;
  if (!canCreateTask(actor, requestedAssigneeId || undefined).allowed) return null;
  const now = new Date().toISOString();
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
    createdBy: actor.id,
    createdAt: now,
    updatedAt: now,
    tags: draft.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
    recurrence: draft.recurrence,
    // Difficulty, effort, and uniqueness are NEVER self-chosen; rated independently by a reviewer
    githubRepoUrl: draft.githubRepoUrl.trim() || undefined,
    comments: [],
  };
  const notifications = [...state.notifications];
  if (assignee && assignee.id !== actor.id) {
    notifications.unshift(makeNotification(assignee.id, 'A task was assigned to you', task.title + ' · due ' + (task.dueDate ?? 'no date'), 'review'));
  }
  return { ...state, tasks: [task, ...state.tasks], notifications };
}

export function applyTaskUpdate(
  state: DemoState,
  actor: Profile,
  members: Profile[],
  id: string,
  patch: Partial<Task>,
): { next: DemoState; updated: Task } | null {
  const original = state.tasks.find((task) => task.id === id);
  if (!original) return null;
  const now = new Date().toISOString();
  const canReview = isReviewer(actor);
  let nextStatus = patch.status;
  let forcedReview = false;

  if (nextStatus === 'done' && (!canReview || original.assigneeId === actor.id)) {
    nextStatus = 'review';
    forcedReview = true;
  }

  const allowRatingPatch = canReview && original.assigneeId !== actor.id && original.status !== 'done';
  const { difficulty: reqDiff, effort: reqEffort, uniqueness: reqUnique, ...restPatch } = patch;

  const updated: Task = {
    ...original,
    ...restPatch,
    ...(allowRatingPatch && reqDiff !== undefined ? { difficulty: reqDiff } : {}),
    ...(allowRatingPatch && reqEffort !== undefined ? { effort: reqEffort } : {}),
    ...(allowRatingPatch && reqUnique !== undefined ? { uniqueness: reqUnique } : {}),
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
      audit = [makeAuditEntry(actor, { action: 'task_completed', subject, delta: reward.total, reason: updated.title + ' · ' + reward.reason }), ...audit];
      notifications.unshift(makeNotification(subject.id, 'Task approved: +' + reward.total + ' points', updated.title + ' · ' + reward.reason, 'score'));
    }
    if (updated.recurrence !== 'none') {
      tasks = [
        {
          ...updated,
          id: uid('t'),
          status: 'todo',
          completedAt: undefined,
          evidence: undefined,
          comments: [],
          dueDate: nextDue(updated.recurrence, updated.dueDate),
          createdAt: now,
          updatedAt: now,
        },
        ...tasks,
      ];
    }
  }

  if (nextStatus !== 'done' && original.status === 'done') {
    const subject = members.find((member) => member.id === original.assigneeId);
    if (subject) {
      audit = [makeAuditEntry(actor, { action: 'task_reopened', subject, delta: 0, reason: original.title + ' · reopened; prior points stay in the ledger' }), ...audit];
    }
  }

  if (patch.comments && original.assigneeId && original.assigneeId !== actor.id) {
    const latest = patch.comments[patch.comments.length - 1];
    if (latest) notifications.unshift(makeNotification(original.assigneeId, 'New comment on ' + original.title, latest.authorName + ': ' + latest.body, 'review'));
  }

  if (forcedReview) {
    notifications.unshift(makeNotification(actor.id, 'Submitted for review', original.title + ' is waiting on another reviewer. Points are awarded after review.', 'review'));
  }

  return { next: { ...state, tasks, audit, notifications }, updated };
}

export function applyIdeaCreate(state: DemoState, actor: Profile, draft: IdeaDraft): DemoState {
  const idea: Idea = {
    id: uid('i'),
    projectId: 'p-1',
    authorId: actor.id,
    authorName: actor.fullName,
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
  return { ...state, ideas: [idea, ...state.ideas] };
}

export function applyIdeaApplication(state: DemoState, actor: Profile, ideaId: string, draft: { role: string; note: string }): DemoState | null {
  const target = state.ideas.find((idea) => idea.id === ideaId);
  if (!target || (target.applications ?? []).some((entry) => entry.applicantId === actor.id)) return null;
  const application: IdeaApplication = {
    id: uid('app'),
    ideaId,
    applicantId: actor.id,
    applicantName: actor.fullName,
    applicantMajor: actor.major,
    role: draft.role,
    note: draft.note,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  const ideas = state.ideas.map((idea) =>
    idea.id === ideaId ? { ...idea, applications: [...(idea.applications ?? []), application] } : idea,
  );
  const notifications =
    target.authorId !== actor.id
      ? [makeNotification(target.authorId, 'New project application: ' + target.title, actor.fullName + ' applied as ' + draft.role, 'review'), ...state.notifications]
      : state.notifications;
  return { ...state, ideas, notifications };
}

export function applyIdeaApplicationDecision(
  state: DemoState,
  actor: Profile,
  ideaId: string,
  applicationId: string,
  status: IdeaApplication['status'],
): DemoState | null {
  const target = state.ideas.find((idea) => idea.id === ideaId);
  const app = target?.applications?.find((entry) => entry.id === applicationId);
  if (!target || !app || (actor.role === 'member' && target.authorId !== actor.id)) return null;
  const ideas = state.ideas.map((idea) =>
    idea.id === ideaId
      ? { ...idea, applications: (idea.applications ?? []).map((entry) => (entry.id === applicationId ? { ...entry, status } : entry)) }
      : idea,
  );
  const notifications = [
    makeNotification(app.applicantId, 'Application ' + status + ': ' + target.title, actor.fullName + ' marked your ' + app.role + ' application as ' + status + '.', 'review'),
    ...state.notifications,
  ];
  return { ...state, ideas, notifications };
}

export function applyKudos(state: DemoState, actor: Profile, member: Profile): DemoState | null {
  if (member.id === actor.id || kudosGivenThisWeek(state.audit, actor.id) >= KUDOS_WEEKLY_LIMIT) return null;
  const entry = makeAuditEntry(actor, { action: 'kudos', subject: member, delta: 2, reason: 'Recognised by a teammate for visible help.' });
  return {
    ...state,
    audit: [entry, ...state.audit],
    notifications: [makeNotification(member.id, 'You received kudos +2', actor.fullName + ' recognised your help.', 'score'), ...state.notifications],
  };
}

export function applyCheckIn(state: DemoState, actor: Profile, member: Profile, note: string): DemoState | null {
  if (!isReviewer(actor) || !note.trim()) return null;
  const clean = note.trim();
  const entry = makeAuditEntry(actor, { action: 'check_in', subject: member, delta: 0, reason: 'Support check-in: ' + clean });
  return {
    ...state,
    audit: [entry, ...state.audit],
    notifications: [makeNotification(member.id, 'A check-in from ' + actor.fullName, clean, 'support'), ...state.notifications],
  };
}

export function applyScoreAdjustment(state: DemoState, actor: Profile, member: Profile, delta: number, reason: string): DemoState | null {
  if (!canAdjustScore(actor).allowed) return null;
  const clean = reason.trim();
  if (!Number.isInteger(delta) || delta === 0 || delta < -100 || delta > 100 || clean.length < 5) return null;
  const entry = makeAuditEntry(actor, { action: 'score_adjustment', subject: member, delta, reason: 'Manual adjustment: ' + clean });
  return {
    ...state,
    audit: [entry, ...state.audit],
    notifications: [makeNotification(member.id, 'Your score was adjusted', (delta > 0 ? '+' : '') + delta + ' points · ' + clean + ' · see the ledger for the reason.', 'score'), ...state.notifications],
  };
}

export function applyRepoSubmission(state: DemoState, actor: Profile, inspection: RepoInspection, verdict: RepoJudgeVerdict): DemoState {
  const { repo, latestCommitSha } = inspection;
  const now = new Date().toISOString();
  const existing = state.repoSubmissions.find(
    (item) => item.ownerId === actor.id && item.repoFullName.toLowerCase() === repo.fullName.toLowerCase(),
  );

  let delta = 0;
  if (!existing) {
    delta = verdict.pointsAwarded;
  } else if (existing.latestCommitSha !== latestCommitSha && verdict.pointsAwarded > existing.verdict.pointsAwarded) {
    delta = verdict.pointsAwarded - existing.verdict.pointsAwarded;
  }

  const nextSub: RepoSubmission = {
    id: existing?.id ?? uid('repo'),
    ownerId: actor.id,
    ownerName: actor.fullName,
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
    verdict:
      existing && delta === 0
        ? { ...verdict, pointsAwarded: existing.verdict.pointsAwarded }
        : verdict,
  };

  const repoSubmissions = existing
    ? state.repoSubmissions.map((item) => (item.id === existing.id ? nextSub : item))
    : [nextSub, ...state.repoSubmissions];

  const audit =
    delta > 0
      ? [
          makeAuditEntry(actor, {
            action: 'repo_judged',
            subject: actor,
            delta,
            reason: `GitHub repo verified: ${repo.fullName} · ${verdict.total}/100${latestCommitSha ? ' (#' + latestCommitSha.slice(0, 7) + ')' : ''}`,
          }),
          ...state.audit,
        ]
      : state.audit;

  const notifications =
    delta > 0
      ? [
          makeNotification(
            actor.id,
            `Repo verified: +${delta} pts`,
            `${repo.fullName} scored ${verdict.total}/100 (${verdict.engine === 'freellmapi' ? 'FreeLLMAPI' : 'Automated Rubric'}).`,
            'score',
          ),
          ...state.notifications,
        ]
      : state.notifications;

  return { ...state, repoSubmissions, audit, notifications };
}

export function applyRepoSync(state: DemoState, actor: Profile, liveRepos: GitHubRepo[]): DemoState | null {
  const byName = new Map(liveRepos.map((r) => [r.fullName.toLowerCase(), r]));
  let changed = false;
  const now = new Date().toISOString();
  const repoSubmissions = state.repoSubmissions.map((sub) => {
    if (sub.ownerId !== actor.id) return sub;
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
  return changed ? { ...state, repoSubmissions } : null;
}

export function applySupportCaseCreate(
  state: DemoState,
  actor: Profile,
  members: Profile[],
  draft: { kind: SupportCase['kind']; subject: string; details: string },
): DemoState {
  const now = new Date().toISOString();
  const item: SupportCase = {
    id: uid('sc'),
    authorId: actor.id,
    authorName: actor.fullName,
    kind: draft.kind,
    subject: draft.subject,
    details: draft.details,
    status: 'open',
    createdAt: now,
    updatedAt: now,
  };
  const admins = members.filter((member) => member.role === 'admin' && member.id !== actor.id);
  const notifications = [
    ...admins.map((admin) => makeNotification(admin.id, 'New ' + draft.kind.replace('_', ' ') + ': ' + draft.subject, actor.fullName + ': ' + draft.details.slice(0, 90), 'support')),
    ...state.notifications,
  ];
  return { ...state, supportCases: [item, ...state.supportCases], notifications };
}

export function applySupportCaseResolve(
  state: DemoState,
  actor: Profile,
  id: string,
  status: SupportCase['status'],
  resolution: string,
): DemoState | null {
  if (actor.role !== 'admin') return null;
  const target = state.supportCases.find((item) => item.id === id);
  if (!target) return null;
  const now = new Date().toISOString();
  const supportCases = state.supportCases.map((item) =>
    item.id === id ? { ...item, status, resolution, resolvedBy: actor.fullName, updatedAt: now } : item,
  );
  const notifications = [makeNotification(target.authorId, 'Case ' + status.replace('_', ' ') + ': ' + target.subject, resolution, 'support'), ...state.notifications];
  return { ...state, supportCases, notifications };
}

export function applySprintCreate(
  state: DemoState,
  actor: Profile,
  draft: { name: string; theme: string; format: SprintFormat; startAt: string; endAt: string },
): DemoState | null {
  if (!canManageSprint(actor).allowed) return null;
  const today = new Date().toISOString().slice(0, 10);
  const checklist =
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
    checklist,
    submissions: [],
  };
  return { ...state, sprints: [sprint, ...state.sprints] };
}

export function applySprintSubmission(
  state: DemoState,
  actor: Profile,
  members: Profile[],
  draft: { sprintId: string; summary: string; evidence: string; demoUrl: string; githubUrl: string; outcome: string; lessons: string; nextAction: string },
): DemoState | null {
  const target = state.sprints.find((item) => item.id === draft.sprintId);
  if (!target || target.status === 'closed' || target.submissions.some((entry) => entry.authorId === actor.id)) return null;
  const submission: SprintSubmission = {
    id: uid('sub'),
    authorId: actor.id,
    authorName: actor.fullName,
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
        ...leads.map((lead) => makeNotification(lead.id, 'Hackathon submission ready for review', actor.fullName + ': ' + submission.summary.slice(0, 90), 'review')),
        ...state.notifications,
      ];
  return { ...state, sprints, notifications };
}

export function applySprintReview(
  state: DemoState,
  actor: Profile,
  members: Profile[],
  submission: SprintSubmission,
  sprint: Sprint,
): DemoState | null {
  if (!canReviewSprint(actor).allowed || submission.authorId === actor.id || submission.review) return null;
  const computed = evaluateHackathonSubmission(submission, sprint);
  const pointsAwarded = computed.pointsAwarded ?? 0;
  const review: SprintReview = {
    ...computed,
    lines: computed.lines.map((line) => ({ ...line })),
    publishedBy: actor.fullName,
    publishedAt: new Date().toISOString(),
  };
  const sprints = state.sprints.map((item) =>
    item.id === sprint.id
      ? { ...item, submissions: item.submissions.map((entry) => (entry.id === submission.id ? { ...entry, review } : entry)) }
      : item,
  );
  const author = members.find((member) => member.id === submission.authorId);
  const formatLabel = HACKATHON_FORMATS[sprint.format ?? 'deep'].label;
  const audit = author
    ? [
        makeAuditEntry(actor, {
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
          makeNotification(
            author.id,
            'Hackathon review published: +' + pointsAwarded + ' pts',
            sprint.name + ' · ' + review.total + '/100. ' + (review.studyNotes?.[0] ?? 'Keep pushing your ceiling.'),
            'score',
          ),
          ...state.notifications,
        ]
      : state.notifications;
  return { ...state, sprints, audit, notifications };
}

export function applyRoadmapCreate(state: DemoState, actor: Profile, track: string, goal: string): DemoState {
  const chosen = ROADMAP_TRACKS[track] ?? ROADMAP_TRACKS.frontend;
  const roadmap: Roadmap = {
    id: uid('rm'),
    ownerId: actor.id,
    track: chosen.label,
    goal: goal.trim(),
    createdAt: new Date().toISOString(),
    steps: chosen.steps.map((step) => ({ id: uid('step'), ...step, done: false })),
  };
  return { ...state, roadmaps: [roadmap, ...state.roadmaps] };
}

export function applyRoadmapToggle(state: DemoState, actor: Profile, stepId: string): DemoState | null {
  const roadmap = state.roadmaps.find((item) => item.ownerId === actor.id);
  const step = roadmap?.steps.find((item) => item.id === stepId);
  if (!roadmap || !step) return null;
  const completing = !step.done;
  const alreadyAwarded =
    Boolean(step.awarded) ||
    state.audit.some(
      (entry) => entry.subjectId === actor.id && entry.action === 'roadmap_milestone' && entry.reason.includes(step.title),
    );
  const shouldAward = completing && !alreadyAwarded;
  const nextRoadmap: Roadmap = {
    ...roadmap,
    steps: roadmap.steps.map((item) =>
      item.id === stepId
        ? { ...item, done: completing, awarded: item.awarded || shouldAward, completedAt: completing ? new Date().toISOString() : undefined }
        : item,
    ),
  };
  const roadmaps = state.roadmaps.map((item) => (item.id === roadmap.id ? nextRoadmap : item));
  const audit = shouldAward
    ? [makeAuditEntry(actor, { action: 'roadmap_milestone', subject: actor, delta: 5, reason: roadmap.track + ' · completed “' + step.title + '”' }), ...state.audit]
    : state.audit;
  return { ...state, roadmaps, audit };
}

export function applyRetroCreate(state: DemoState, actor: Profile, draft: { keep: string; drop: string; try: string; action: string }): DemoState {
  const retro: Retro = {
    id: uid('retro'),
    authorId: actor.id,
    authorName: actor.fullName,
    sprintId: state.sprints.find((sprint) => sprint.status === 'live')?.id,
    keep: draft.keep.trim(),
    drop: draft.drop.trim(),
    try: draft.try.trim(),
    actions: draft.action.trim() ? [{ id: uid('ra'), text: draft.action.trim(), ownerId: actor.id, ownerName: actor.fullName, done: false }] : [],
    createdAt: new Date().toISOString(),
  };
  return { ...state, retros: [retro, ...state.retros] };
}

export function applyAnnouncement(
  state: DemoState,
  actor: Profile,
  members: Profile[],
  draft: { title: string; body: string; tier: Announcement['tier'] },
): DemoState | null {
  if (!canPostAnnouncement(actor).allowed) return null;
  const item: Announcement = {
    id: uid('an'),
    authorId: actor.id,
    authorName: actor.fullName,
    title: draft.title.trim(),
    body: draft.body.trim(),
    tier: draft.tier,
    createdAt: new Date().toISOString(),
  };
  const notifications = members
    .filter((member) => member.id !== actor.id)
    .map((member) => makeNotification(member.id, 'Announcement: ' + item.title, item.body, 'system'));
  return { ...state, announcements: [item, ...state.announcements], notifications: [...notifications, ...state.notifications] };
}

export function applyPortfolioCreate(
  state: DemoState,
  actor: Profile,
  draft: { title: string; summary: string; skills: string; link: string },
): DemoState {
  const item: PortfolioItem = {
    id: uid('pf'),
    ownerId: actor.id,
    title: draft.title.trim(),
    summary: draft.summary.trim(),
    skills: draft.skills.split(',').map((skill) => skill.trim()).filter(Boolean),
    link: draft.link.trim() || undefined,
    createdAt: new Date().toISOString(),
  };
  return { ...state, portfolio: [item, ...state.portfolio] };
}

export function buildCsvReport(state: DemoState, members: Profile[]): string {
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
  return rows.map((row) => row.map((cell) => '"' + String(cell).replace(/"/g, '""') + '"').join(',')).join('\n');
}

export function buildUserExportJson(state: DemoState, actor: Profile): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      profile: actor,
      tasks: state.tasks.filter((task) => task.assigneeId === actor.id || task.createdBy === actor.id),
      githubRepoSubmissions: state.repoSubmissions.filter((item) => item.ownerId === actor.id),
      hackathonSubmissions: state.sprints.flatMap((sprint) =>
        sprint.submissions.filter((sub) => sub.authorId === actor.id).map((sub) => ({ sprint: sprint.name, ...sub })),
      ),
      roadmap: state.roadmaps.filter((item) => item.ownerId === actor.id),
      portfolio: state.portfolio.filter((item) => item.ownerId === actor.id),
      scoreLedger: state.audit.filter((entry) => entry.subjectId === actor.id),
      supportCases: state.supportCases.filter((item) => item.authorId === actor.id),
    },
    null,
    2,
  );
}
