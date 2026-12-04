import type { Announcement, AppNotification, AuditEntry, Comment, Idea, MentorshipNote, PortfolioItem, Profile, Retro, Roadmap, Sprint, Task } from '../types';

const KEY = 'novara_demo_v3';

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
}

const isoDays = (offset: number, hour = 10) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
};

const dateDays = (offset: number) => isoDays(offset).slice(0, 10);

const comment = (id: string, taskId: string, authorId: string, authorName: string, body: string, offset: number): Comment => ({
  id,
  taskId,
  authorId,
  authorName,
  body,
  createdAt: isoDays(offset),
});

const seed = (): DemoState => {
  const now = new Date().toISOString();
  const admin: Profile = {
    id: 'u-admin',
    email: 'admin@novara.local',
    fullName: 'Mira Admin',
    role: 'admin',
    team: 'Orbit Studio',
    onboarded: true,
    createdAt: isoDays(-40),
    major: 'Operations',
    headline: 'Keeping the support loop human.',
    skills: ['Operations', 'Product', 'Research'],
    goals: 'Ship one production web app and build a portfolio I am not embarrassed by.',
  };
  const lead: Profile = {
    id: 'u-lead',
    email: 'lina@novara.local',
    fullName: 'Lina Farouk',
    role: 'lead',
    team: 'Orbit Studio',
    onboarded: true,
    createdAt: isoDays(-38),
    major: 'Computer Science',
    headline: 'Design systems, then the product.',
    skills: ['Figma', 'React', 'Research'],
    goals: 'Lead one sprint end to end and mentor two first-year students.',
  };
  const member: Profile = {
    id: 'u-member',
    email: 'alex@novara.local',
    fullName: 'Alex Member',
    role: 'member',
    team: 'Orbit Studio',
    onboarded: true,
    createdAt: isoDays(-36),
    major: 'Computer Science',
    headline: 'Frontend that gets out of the way.',
    skills: ['React', 'TypeScript', 'Product'],
    goals: 'Ship the onboarding flow and learn enough SQL to own a feature.',
  };
  const omar: Profile = {
    id: 'u-omar',
    email: 'omar@novara.local',
    fullName: 'Omar Nabil',
    role: 'member',
    team: 'Orbit Studio',
    onboarded: true,
    createdAt: isoDays(-34),
    major: 'Data Science',
    headline: 'APIs, pipelines, and honest evidence.',
    skills: ['Python', 'SQL', 'PyTorch'],
    goals: 'Build a model I can evaluate and explain without hand-waving.',
  };
  const maya: Profile = {
    id: 'u-maya',
    email: 'maya@novara.local',
    fullName: 'Maya Hassan',
    role: 'member',
    team: 'Orbit Studio',
    onboarded: true,
    createdAt: isoDays(-30),
    major: 'Design',
    headline: 'Calm interfaces for busy students.',
    skills: ['Figma', 'Research', 'React'],
    goals: 'Turn the idea board into a portfolio-ready case study.',
  };

  const baseTask = {
    projectId: 'p-1',
    createdBy: 'u-admin',
    createdAt: isoDays(-6),
    updatedAt: now,
    recurrence: 'none' as const,
    comments: [] as Comment[],
  };

  return {
    currentUser: null,
    users: [admin, lead, member, omar, maya],
    tasks: [
      {
        ...baseTask,
        id: 't-1',
        title: 'Design onboarding flow',
        description: 'Create the first-run experience for students and admins. Include empty, error, and loading states.',
        status: 'in_progress',
        priority: 'high',
        assigneeId: 'u-member',
        assigneeName: 'Alex Member',
        dueDate: dateDays(2),
        tags: ['ux', 'onboarding'],
        comments: [
          comment('c-1', 't-1', 'u-lead', 'Lina Farouk', 'Keep the first screen to one decision. The demo role picker can move to step two.', -1),
        ],
      },
      {
        ...baseTask,
        id: 't-2',
        title: 'Set up Supabase schema',
        description: 'Profiles, projects, tasks, comments, ideas, score audit with RLS.',
        status: 'todo',
        priority: 'urgent',
        assigneeId: 'u-admin',
        assigneeName: 'Mira Admin',
        dueDate: dateDays(1),
        tags: ['backend', 'supabase'],
        comments: [],
      },
      {
        ...baseTask,
        id: 't-3',
        title: 'Review idea board UX',
        description: 'Validate voting, category filters, and status transitions with the team.',
        status: 'review',
        priority: 'medium',
        assigneeId: 'u-member',
        assigneeName: 'Alex Member',
        tags: ['review'],
        comments: [],
      },
      {
        ...baseTask,
        id: 't-4',
        title: 'Landing hero and proof section',
        description: 'Ship the editorial hero, product proof, and the first call to action.',
        status: 'done',
        priority: 'high',
        assigneeId: 'u-maya',
        assigneeName: 'Maya Hassan',
        dueDate: dateDays(-2),
        completedAt: isoDays(-2, 16),
        tags: ['design', 'landing'],
        evidence: 'Figma handoff and production screenshot attached in the thread.',
        comments: [
          comment('c-2', 't-4', 'u-lead', 'Lina Farouk', 'The type scale finally feels intentional. Ship it.', -2),
        ],
      },
      {
        ...baseTask,
        id: 't-5',
        title: 'Harden auth API',
        description: 'Rate limit sign-in, add validation, and cover permission checks with tests.',
        status: 'done',
        priority: 'urgent',
        assigneeId: 'u-omar',
        assigneeName: 'Omar Nabil',
        dueDate: dateDays(-1),
        completedAt: isoDays(-1, 15),
        tags: ['security', 'supabase'],
        evidence: 'Tests: 14 passing. Rate-limit rule documented in the API notes.',
        comments: [],
      },
      {
        ...baseTask,
        id: 't-6',
        title: 'Run the Friday retro',
        description: 'Three questions: what shipped, what stalled, what changes next week.',
        status: 'todo',
        priority: 'low',
        assigneeId: 'u-lead',
        assigneeName: 'Lina Farouk',
        dueDate: dateDays(5),
        tags: ['ritual'],
        recurrence: 'weekly',
        comments: [],
      },
      {
        ...baseTask,
        id: 't-7',
        title: 'Accessibility pass on the task board',
        description: 'Keyboard order, focus rings, contrast, and reduced motion.',
        status: 'review',
        priority: 'high',
        assigneeId: 'u-member',
        assigneeName: 'Alex Member',
        dueDate: dateDays(3),
        tags: ['a11y', 'review'],
        comments: [],
      },
      {
        ...baseTask,
        id: 't-8',
        title: 'Fix avatar upload fallback',
        description: 'Blocked on the storage bucket policy. Pair with Omar when unblocked.',
        status: 'blocked',
        priority: 'medium',
        assigneeId: 'u-omar',
        assigneeName: 'Omar Nabil',
        dueDate: dateDays(4),
        tags: ['bug'],
        comments: [],
      },
      {
        ...baseTask,
        id: 't-9',
        title: 'Publish the portfolio case study',
        description: 'Turn the onboarding work into a before/after story with evidence.',
        status: 'done',
        priority: 'medium',
        assigneeId: 'u-maya',
        assigneeName: 'Maya Hassan',
        dueDate: dateDays(-3),
        completedAt: isoDays(-3, 18),
        tags: ['portfolio', 'writing'],
        evidence: 'Published draft in the team archive.',
        comments: [],
      },
      {
        ...baseTask,
        id: 't-10',
        title: 'Monthly score review',
        description: 'Review the ledger, flag unusual adjustments, and publish the summary.',
        status: 'in_progress',
        priority: 'low',
        assigneeId: 'u-admin',
        assigneeName: 'Mira Admin',
        dueDate: dateDays(12),
        tags: ['admin'],
        recurrence: 'monthly',
        comments: [],
      },
      {
        ...baseTask,
        id: 't-11',
        title: 'Wire the review queue',
        description: 'Leads should see every submission waiting on a human decision.',
        status: 'done',
        priority: 'high',
        assigneeId: 'u-lead',
        assigneeName: 'Lina Farouk',
        dueDate: dateDays(-4),
        completedAt: isoDays(-4, 12),
        tags: ['product'],
        evidence: 'Queue states verified with three seeded submissions.',
        comments: [],
      },
    ],
    ideas: [
      {
        id: 'i-1',
        projectId: 'p-1',
        authorId: 'u-member',
        authorName: 'Alex Member',
        title: 'StudyLoop',
        body: 'A calm co-working timer for student teams: shared focus blocks, gentle check-ins, and a weekly rhythm that does not shame anyone.',
        votes: 3,
        votedBy: ['u-admin', 'u-lead', 'u-member'],
        status: 'exploring',
        createdAt: isoDays(-6),
        category: 'Web apps',
        major: 'Computer Science',
        skills: ['React', 'TypeScript', 'Product'],
      },
      {
        id: 'i-2',
        projectId: 'p-1',
        authorId: 'u-omar',
        authorName: 'Omar Nabil',
        title: '36-hour Transit',
        body: 'A hackathon MVP that predicts campus bus delays from public GPS and tells you whether to sprint or open your notes.',
        votes: 2,
        votedBy: ['u-admin', 'u-omar'],
        status: 'new',
        createdAt: isoDays(-5),
        category: 'Hackathon MVPs',
        major: 'Data Science',
        skills: ['Python', 'SQL'],
      },
      {
        id: 'i-3',
        projectId: 'p-1',
        authorId: 'u-lead',
        authorName: 'Lina Farouk',
        title: 'Hearth Bites',
        body: 'A mobile meal planner for students cooking in shared kitchens: pantry-aware, budget-first, and honest about prep time.',
        votes: 2,
        votedBy: ['u-lead', 'u-maya'],
        status: 'planned',
        createdAt: isoDays(-8),
        category: 'Mobile',
        major: 'Design',
        skills: ['Figma', 'React Native'],
      },
      {
        id: 'i-4',
        projectId: 'p-1',
        authorId: 'u-maya',
        authorName: 'Maya Hassan',
        title: 'Passkey-first campus',
        body: 'Replace shared passwords across student clubs with passkeys and scoped invites.',
        votes: 2,
        votedBy: ['u-admin', 'u-omar'],
        status: 'new',
        createdAt: isoDays(-4),
        category: 'Cybersecurity',
        major: 'Computer Science',
        skills: ['Security', 'Python'],
      },
      {
        id: 'i-5',
        projectId: 'p-1',
        authorId: 'u-omar',
        authorName: 'Omar Nabil',
        title: 'CampusCare triage',
        body: 'A privacy-first AI assistant that helps campus clinics sort walk-ins by urgency, with a human always making the final call.',
        votes: 2,
        votedBy: ['u-omar', 'u-lead'],
        status: 'exploring',
        createdAt: isoDays(-3),
        category: 'AI / ML',
        major: 'Data Science',
        skills: ['Python', 'PyTorch'],
      },
      {
        id: 'i-6',
        projectId: 'p-1',
        authorId: 'u-lead',
        authorName: 'Lina Farouk',
        title: 'Lens',
        body: 'Turns messy lab notes into structured reports, with citations back to the learner own observations. No fabricated sources.',
        votes: 1,
        votedBy: ['u-lead'],
        status: 'new',
        createdAt: isoDays(-2),
        category: 'AI / ML',
        major: 'Computer Science',
        skills: ['Python', 'LLMs'],
      },
      {
        id: 'i-7',
        projectId: 'p-1',
        authorId: 'u-maya',
        authorName: 'Maya Hassan',
        title: 'MentorMatch',
        body: 'Matches first-year students with seniors by major, goals, and working style, not just shared course codes.',
        votes: 1,
        votedBy: ['u-maya'],
        status: 'new',
        createdAt: isoDays(-1),
        category: 'Web apps',
        major: 'Computer Science',
        skills: ['React', 'Research'],
      },
      {
        id: 'i-8',
        projectId: 'p-1',
        authorId: 'u-member',
        authorName: 'Alex Member',
        title: 'OpenShelf',
        body: 'Open-source, peer-reviewed notes for the courses students actually struggle with.',
        votes: 1,
        votedBy: ['u-member'],
        status: 'parked',
        createdAt: isoDays(-7),
        category: 'Open source',
        major: 'Computer Science',
        skills: ['React', 'Markdown'],
 },
 ],
 sprints: [
 {
 id: 's-timetable',
 name: 'Timetable Rescue',
 theme: 'Build a study-week planner a first-year can adopt in one sitting.',
 startAt: dateDays(-4),
 endAt: dateDays(10),
 status: 'live',
 joinCode: 'NOVA-4K2',
 runMode: false,
 submissions: [
 {
 id: 'sub-lina',
 authorId: 'u-lead',
 authorName: 'Lina Farouk',
 summary: 'A drag-to-plan timetable that turns a course list into realistic weekly blocks. Tested with three first-years who all planned with paper.',
 evidence: 'Prototype: /demo/timetable' + String.fromCharCode(10) + 'Repository: github.com/orbit/timetable' + String.fromCharCode(10) + 'Notes: three first-year testers, two changed how they planned',
 demoUrl: 'https://example.com/timetable',
 createdAt: isoDays(-1, 14),
 },
 {
 id: 'sub-omar',
 authorId: 'u-omar',
 authorName: 'Omar Nabil',
 summary: 'A small library that flags timetable clashes before they happen and suggests two workable swaps. Focused on the add/drop week where mistakes are costly.',
 evidence: 'Clash test suite, 14 cases' + String.fromCharCode(10) + 'Add/drop flow write-up' + String.fromCharCode(10) + 'Demo recorded with a first-year student',
 demoUrl: 'https://example.com/clash',
 createdAt: isoDays(-2, 11),
 review: {
 total: 82,
 confidence: 'high',
 lines: [
 { id: 'problem', label: 'Problem clarity', score: 84, comment: 'The user and the moment are both specific.' },
 { id: 'execution', label: 'Execution', score: 82, comment: 'Three evidence lines give a reviewer enough to verify.' },
 { id: 'craft', label: 'Craft and usability', score: 79, comment: 'A working link makes this reviewable.' },
 { id: 'learning', label: 'Learning shown', score: 85, comment: 'Learning is inferred from evidence only.' },
 { id: 'teamwork', label: 'Teamwork', score: 78, comment: 'A retrospective would complete this picture.' },
 ],
 strengths: ['Learning shown', 'Problem clarity'],
 focusNext: ['Add a retrospective note so the team half of the work is visible.'],
 publishedBy: 'Mira Admin',
 publishedAt: isoDays(-1, 16),
 },
 },
 ],
 },
 {
 id: 's-opendata',
 name: 'Open Data Week',
 theme: 'Make one campus dataset legible to a student who has never opened a spreadsheet.',
 startAt: dateDays(14),
 endAt: dateDays(28),
 status: 'upcoming',
 joinCode: 'NOVA-9Q1',
 runMode: false,
 submissions: [],
 },
 ],
 roadmaps: [
 {
 id: 'rm-frontend',
 ownerId: 'u-admin',
 track: 'Frontend systems',
 goal: 'Be able to own a small product surface without a design hand-off.',
 createdAt: isoDays(-12),
 steps: [
 { id: 'rm-1', title: 'Layout primitives and spacing scales', hours: 3, resource: 'Every Layout, chapters 1–2', done: true, completedAt: isoDays(-9) },
 { id: 'rm-2', title: 'Accessible form patterns', hours: 4, resource: 'MDN forms guide', done: false },
 { id: 'rm-3', title: 'Design tokens in CSS', hours: 2, resource: 'Novara design system notes', done: false },
 { id: 'rm-4', title: 'Ship one reviewed surface', hours: 6, resource: 'Sprint board', done: false },
 ],
 },
 {
 id: 'rm-product',
 ownerId: 'u-member',
 track: 'Product thinking',
 goal: 'Turn a vague request into a testable scope before writing code.',
 createdAt: isoDays(-8),
 steps: [
 { id: 'rm-5', title: 'Write a one-page problem brief', hours: 2, done: true, completedAt: isoDays(-5) },
 { id: 'rm-6', title: 'Run three student interviews', hours: 4, done: false },
 { id: 'rm-7', title: 'Define the smallest shippable slice', hours: 2, done: false },
 ],
 },
 ],
 retros: [
 {
 id: 'retro-1',
 authorId: 'u-lead',
 authorName: 'Lina Farouk',
 sprintId: 's-timetable',
 keep: 'Pairing on the hard timetable maths kept the demo honest.',
 drop: 'Starting the sprint before the scope was written down.',
 try: 'Write the definition of done in the first ten minutes of the next sprint.',
 actions: [
 { id: 'ra-1', text: 'Draft the definition of done before the next kickoff', ownerId: 'u-lead', ownerName: 'Lina Farouk', done: false },
 { id: 'ra-2', text: 'Add a 10-minute demo rehearsal to the calendar', ownerId: 'u-member', ownerName: 'Alex Morgan', done: true },
 ],
 createdAt: isoDays(-2),
 },
 ],
 mentorship: [
 {
 id: 'mn-1',
 mentorId: 'u-lead',
 menteeId: 'u-member',
 body: 'Alex is ready for a small ownership loop. Pair for one review cycle, then hand over the checklist.',
 status: 'active',
 createdAt: isoDays(-6),
 },
 ],
 portfolio: [
 {
 id: 'pf-1',
 ownerId: 'u-member',
 title: 'Idea board UX case study',
 summary: 'Reduced the number of steps to post an idea from six to three, then tested with four students.',
 skills: ['Figma', 'Research', 'React'],
 link: 'https://example.com/case-study',
 createdAt: isoDays(-7),
 },
 ],
 announcements: [
 {
 id: 'an-1',
 authorId: 'u-lead',
 authorName: 'Lina Farouk',
 title: 'Sprint review moved to Friday 16:00',
 body: 'Bring one working thing and one thing you learned. Fifteen minutes each, no slides required.',
 tier: 'action',
 createdAt: isoDays(-1, 9),
 },
 {
 id: 'an-2',
 authorId: 'u-admin',
 authorName: 'Mira Admin',
 title: 'Omar shipped the clash checker',
 body: 'A genuinely useful piece of work that saves first-years a painful add/drop week. Nice one.',
 tier: 'celebration',
 createdAt: isoDays(-2, 17),
 },
 ],
    audit: [
      { id: 'a-1', actorId: 'u-lead', actorName: 'Lina Farouk', action: 'task_completed', subjectId: 'u-omar', subjectName: 'Omar Nabil', delta: 25, reason: 'Harden auth API · 20 base · +5 on time · reviewed quality', createdAt: isoDays(-1, 15) },
      { id: 'a-2', actorId: 'u-lead', actorName: 'Lina Farouk', action: 'task_completed', subjectId: 'u-maya', subjectName: 'Maya Hassan', delta: 24, reason: 'Landing hero · 15 base · +3 evidence · +5 on time · reviewed quality', createdAt: isoDays(-2, 16) },
      { id: 'a-3', actorId: 'u-admin', actorName: 'Mira Admin', action: 'task_completed', subjectId: 'u-maya', subjectName: 'Maya Hassan', delta: 18, reason: 'Portfolio case study · 10 base · +3 evidence · +5 on time', createdAt: isoDays(-3, 18) },
      { id: 'a-4', actorId: 'u-lead', actorName: 'Lina Farouk', action: 'task_completed', subjectId: 'u-lead', subjectName: 'Lina Farouk', delta: 23, reason: 'Wire the review queue · 15 base · +3 evidence · +5 on time', createdAt: isoDays(-4, 12) },
      { id: 'a-5', actorId: 'u-maya', actorName: 'Maya Hassan', action: 'kudos', subjectId: 'u-omar', subjectName: 'Omar Nabil', delta: 2, reason: 'Paired on the API without being asked.', createdAt: isoDays(-1, 10) },
      { id: 'a-6', actorId: 'u-omar', actorName: 'Omar Nabil', action: 'kudos', subjectId: 'u-maya', subjectName: 'Maya Hassan', delta: 2, reason: 'Held the sprint together during midterms.', createdAt: isoDays(-2, 9) },
    ],
    notifications: [
      { id: 'n-1', userId: 'u-admin', title: 'Review queue needs you', body: 'Two submissions are waiting for a lead decision.', kind: 'review', read: false, createdAt: isoDays(0, 9) },
      { id: 'n-2', userId: 'u-admin', title: 'Score ledger updated', body: 'Omar earned 25 points for the auth hardening task.', kind: 'score', read: false, createdAt: isoDays(-1, 15) },
      { id: 'n-3', userId: 'u-member', title: 'Lina reviewed your task', body: 'Review idea board UX is one step from done.', kind: 'review', read: false, createdAt: isoDays(0, 11) },
    ],
  };
};

function normalize(state: DemoState): DemoState {
  return {
    ...state,
    users: (state.users ?? []).map((user) => ({ skills: [], ...user })),
  tasks: (state.tasks ?? []).map(({ recurrence, comments, ...task }) => ({ ...task, recurrence: recurrence ?? 'none', comments: comments ?? [] })),
  ideas: (state.ideas ?? []).map(({ category, major, skills, ...idea }) => ({ ...idea, category: category ?? 'Web apps', major: major ?? 'Computer Science', skills: skills ?? [] })),
    audit: state.audit ?? [],
    notifications: state.notifications ?? [],
 sprints: state.sprints ?? [],
 roadmaps: state.roadmaps ?? [],
 retros: state.retros ?? [],
 mentorship: state.mentorship ?? [],
 portfolio: state.portfolio ?? [],
 announcements: state.announcements ?? [],
  };
}

export function loadDemo(): DemoState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return seed();
    return normalize(JSON.parse(raw) as DemoState);
  } catch {
    return seed();
  }
}

export function saveDemo(state: DemoState) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function resetDemo() {
  localStorage.removeItem(KEY);
}

export function uid(prefix: string) {
  return prefix + '-' + Math.random().toString(36).slice(2, 10);
}
