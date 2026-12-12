import type {
  Announcement,
  AppNotification,
  AuditEntry,
  Idea,
  MentorshipNote,
  PortfolioItem,
  Profile,
  RepoSubmission,
  Retro,
  Roadmap,
  Sprint,
  SupportCase,
  Task,
} from '../types';

const KEY = 'novara_live_v1';

export interface DemoState {
  currentUser: Profile | null;
  users: Profile[];
  tasks: Task[];
  ideas: Idea[];
  audit: AuditEntry[];
  notifications: AppNotification[];
  sprints: Sprint[];
  roadmaps: Roadmap[];
  retros: Retro[];
  mentorship: MentorshipNote[];
  portfolio: PortfolioItem[];
  announcements: Announcement[];
  supportCases: SupportCase[];
  repoSubmissions: RepoSubmission[];
}

const isoDays = (offset: number, hour = 10) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
};

const dateDays = (offset: number) => isoDays(offset).slice(0, 10);

/**
 * Clean newcomer workspace: zero fake students, zero fake scores.
 * Includes one live starter Light Hack so incoming friends can submit immediately.
 */
export function emptyWorkspace(): DemoState {
  return {
    currentUser: null,
    users: [],
    tasks: [],
    ideas: [],
    audit: [],
    notifications: [],
    sprints: [
      {
        id: 's-welcome-light',
        name: 'First Ship — 2-Hour Light Hack',
        theme: 'Build one sharp, original tool or feature in two hours and link your GitHub proof.',
        format: 'light',
        startAt: dateDays(0),
        endAt: dateDays(7),
        status: 'live',
        joinCode: 'NOVA-001',
        runMode: false,
        checklist: [
          { id: 'chk-w1', text: 'Define the problem and what makes your build original', done: false },
          { id: 'chk-w2', text: 'Attach a live demo link or GitHub repository URL', done: false },
          { id: 'chk-w3', text: 'Fill in the session log (outcome, lesson, next action)', done: false },
        ],
        submissions: [],
      },
    ],
    roadmaps: [],
    retros: [],
    mentorship: [],
    portfolio: [],
    announcements: [
      {
        id: 'an-welcome',
        authorId: 'system',
        authorName: 'Novara',
        title: 'Welcome to the Novara student network',
        body: 'Create your account or sign in with GitHub, pitch a project, ship tasks with repo proof, and claim the #1 spot on the public leaderboard.',
        tier: 'info',
        createdAt: isoDays(0, 8),
      },
    ],
    supportCases: [],
    repoSubmissions: [],
  };
}

/**
 * Optional populated preview dataset (only loaded if explicitly requested for presentations).
 */
export function sampleShowcase(): DemoState {
  const now = new Date().toISOString();
  const admin: Profile = {
    id: 'u-admin',
    email: 'admin@novara.local',
    fullName: 'Eli Mira',
    role: 'admin',
    team: 'Orbit Studio',
    onboarded: true,
    createdAt: isoDays(-14),
    major: 'Computer Science',
    headline: 'Building Novara for student teams that actually ship.',
    skills: ['TypeScript', 'React', 'SQL', 'Systems'],
    goals: 'Launch the campus network and run weekly local hackathons.',
    githubHandle: 'Eli-Mira',
    githubConnectedAt: isoDays(-14),
    githubRepos: ['Eli-Mira/novara-platform'],
  };
  const lina: Profile = {
    id: 'u-lead',
    email: 'lina@novara.local',
    fullName: 'Lina Farouk',
    role: 'lead',
    team: 'Orbit Studio',
    onboarded: true,
    createdAt: isoDays(-10),
    major: 'Computer Science',
    headline: 'Design systems and fast vertical slices.',
    skills: ['Figma', 'React', 'TypeScript'],
    goals: 'Lead a Deep Hack and mentor first-year builders.',
    githubHandle: 'linafarouk',
    githubConnectedAt: isoDays(-10),
    githubRepos: ['linafarouk/timetable-rescue'],
  };
  const omar: Profile = {
    id: 'u-omar',
    email: 'omar@novara.local',
    fullName: 'Omar Nabil',
    role: 'member',
    team: 'Atlas AI',
    onboarded: true,
    createdAt: isoDays(-9),
    major: 'Data Science',
    headline: 'Algorithms, SQL, and verifiable benchmarks.',
    skills: ['Python', 'SQL', 'PyTorch'],
    goals: 'Rank #1 in uniqueness and difficulty this term.',
    githubHandle: 'omarnabil-ml',
    githubConnectedAt: isoDays(-9),
    githubRepos: ['omarnabil-ml/clash-solver'],
  };

  return {
    ...emptyWorkspace(),
    users: [admin, lina, omar],
    tasks: [
      {
        id: 't-sample-1',
        projectId: 'p-1',
        title: 'Constraint solver for timetable clashes',
        description: 'Detect overlapping course labs and suggest two conflict-free swaps under 20ms.',
        status: 'done',
        priority: 'urgent',
        difficulty: 5,
        effort: 4,
        uniqueness: 5,
        githubRepoUrl: 'https://github.com/omarnabil-ml/clash-solver',
        assigneeId: 'u-omar',
        assigneeName: 'Omar Nabil',
        createdBy: 'u-lead',
        dueDate: dateDays(-1),
        completedAt: isoDays(-1, 15),
        createdAt: isoDays(-5),
        updatedAt: now,
        tags: ['algorithms', 'sql'],
        recurrence: 'none',
        evidence: '14 passing unit tests and 18ms benchmark log.',
        comments: [],
      },
      {
        id: 't-sample-2',
        projectId: 'p-1',
        title: 'Responsive public leaderboard podium',
        description: 'Ship Top-3 podium, major filters, and reduced-motion scroll reveals.',
        status: 'done',
        priority: 'high',
        difficulty: 4,
        effort: 4,
        uniqueness: 4,
        githubRepoUrl: 'https://github.com/linafarouk/timetable-rescue',
        assigneeId: 'u-lead',
        assigneeName: 'Lina Farouk',
        createdBy: 'u-admin',
        dueDate: dateDays(-2),
        completedAt: isoDays(-2, 16),
        createdAt: isoDays(-6),
        updatedAt: now,
        tags: ['frontend', 'css'],
        recurrence: 'none',
        evidence: 'Verified at 1440px and 390px with zero overflow.',
        comments: [],
      },
    ],
    ideas: [
      {
        id: 'i-sample-1',
        projectId: 'p-1',
        authorId: 'u-omar',
        authorName: 'Omar Nabil',
        title: 'Campus Shuttle Radar',
        body: 'Live shuttle delay tracker powered by student check-ins and schedule estimates.',
        votes: 3,
        votedBy: ['u-admin', 'u-lead', 'u-omar'],
        status: 'exploring',
        createdAt: isoDays(-4),
        category: 'Hackathon MVPs',
        major: 'Data Science',
        skills: ['Python', 'SQL', 'React'],
        applications: [],
      },
    ],
    audit: [
      {
        id: 'a-sample-1',
        actorId: 'u-lead',
        actorName: 'Lina Farouk',
        action: 'task_completed',
        subjectId: 'u-omar',
        subjectName: 'Omar Nabil',
        delta: 63,
        reason: 'Constraint solver for timetable clashes · 20 base · +12 difficulty · +6 effort · +12 uniqueness · +3 reviewed quality · +3 evidence · +4 GitHub proof · +5 on time',
        createdAt: isoDays(-1, 15),
      },
      {
        id: 'a-sample-2',
        actorId: 'u-admin',
        actorName: 'Eli Mira',
        action: 'task_completed',
        subjectId: 'u-lead',
        subjectName: 'Lina Farouk',
        delta: 54,
        reason: 'Responsive public leaderboard podium · 15 base · +9 difficulty · +6 effort · +9 uniqueness · +3 reviewed quality · +3 evidence · +4 GitHub proof · +5 on time',
        createdAt: isoDays(-2, 16),
      },
    ],
  };
}

function normalize(state: DemoState): DemoState {
  return {
    ...state,
    users: (state.users ?? []).map((user) => ({ skills: [], githubRepos: [], ...user })),
    tasks: (state.tasks ?? []).map(({ recurrence, comments, ...task }) => ({
      ...task,
      recurrence: recurrence ?? 'none',
      comments: comments ?? [],
    })),
    ideas: (state.ideas ?? []).map(({ category, major, skills, applications, ...idea }) => ({
      ...idea,
      category: category ?? 'Web apps',
      major: major ?? 'Computer Science',
      skills: skills ?? [],
      applications: applications ?? [],
    })),
    audit: state.audit ?? [],
    notifications: state.notifications ?? [],
    sprints: (state.sprints ?? []).map((sprint) => ({
      format: 'light' as const,
      checklist: [],
      ...sprint,
    })),
    roadmaps: state.roadmaps ?? [],
    retros: state.retros ?? [],
    mentorship: state.mentorship ?? [],
    portfolio: state.portfolio ?? [],
    announcements: state.announcements ?? [],
    supportCases: state.supportCases ?? [],
    repoSubmissions: state.repoSubmissions ?? [],
  };
}

export function loadDemo(): DemoState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyWorkspace();
    return normalize(JSON.parse(raw) as DemoState);
  } catch {
    return emptyWorkspace();
  }
}

export function saveDemo(state: DemoState) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function resetDemo() {
  localStorage.removeItem(KEY);
}

export function loadSampleDemo(): DemoState {
  const sample = sampleShowcase();
  saveDemo(sample);
  return sample;
}

export function uid(prefix: string) {
  return prefix + '-' + Math.random().toString(36).slice(2, 10);
}
