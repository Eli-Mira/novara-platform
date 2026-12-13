export type Role = 'admin' | 'lead' | 'member';

export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done' | 'blocked';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type Recurrence = 'none' | 'daily' | 'weekly' | 'monthly';
export type Rating = 1 | 2 | 3 | 4 | 5;
export type SprintFormat = 'light' | 'deep' | 'review';

export interface Profile {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  team?: string;
  avatarUrl?: string;
  onboarded: boolean;
  createdAt: string;
  major?: string;
  headline?: string;
  skills?: string[];
  goals?: string;
  githubHandle?: string;
  githubConnectedAt?: string;
  githubRepos?: string[];
}

export interface Project {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  createdAt: string;
}

export interface Comment {
  id: string;
  taskId: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface Task {
  id: string;
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId?: string;
  assigneeName?: string;
  dueDate?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  tags: string[];
  recurrence: Recurrence;
  difficulty?: Rating;
  effort?: Rating;
  uniqueness?: Rating;
  githubRepoUrl?: string;
  evidence?: string;
  completedAt?: string;
  comments: Comment[];
}

export interface IdeaApplication {
  id: string;
  ideaId: string;
  applicantId: string;
  applicantName: string;
  applicantMajor?: string;
  role: string;
  note: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
}

export interface Idea {
  id: string;
  projectId: string;
  authorId: string;
  authorName: string;
  title: string;
  body: string;
  votes: number;
  votedBy: string[];
  status: 'new' | 'exploring' | 'planned' | 'parked';
  createdAt: string;
  category: string;
  major: string;
  skills: string[];
  applications?: IdeaApplication[];
}

export type AuditAction =
  | 'task_completed'
  | 'task_reopened'
  | 'kudos'
  | 'check_in'
  | 'score_adjustment'
  | 'retro_action'
  | 'roadmap_milestone'
  | 'sprint_review'
  | 'repo_judged';

export interface AuditEntry {
  id: string;
  actorId: string;
  actorName: string;
  action: AuditAction;
  subjectId: string;
  subjectName: string;
  delta: number;
  reason: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  kind: 'review' | 'score' | 'support' | 'system';
  read: boolean;
  createdAt: string;
}

export interface Announcement {
  id: string;
  authorId: string;
  authorName: string;
  title: string;
  body: string;
  tier: 'info' | 'action' | 'celebration';
  createdAt: string;
}

/* ---------- Hackathons & growth ---------- */

export interface ReviewLine {
  id: string;
  label: string;
  score: number;
  comment: string;
}

export interface SprintReview {
  total: number;
  confidence: 'low' | 'medium' | 'high';
  lines: ReviewLine[];
  strengths: string[];
  focusNext: string[];
  studyNotes?: string[];
  tier?: 'breakthrough' | 'strong' | 'solid' | 'developing';
  pointsAwarded?: number;
  publishedBy?: string;
  publishedAt?: string;
}

export interface SprintSubmission {
  id: string;
  authorId: string;
  authorName: string;
  summary: string;
  evidence: string;
  demoUrl?: string;
  githubUrl?: string;
  outcome?: string;
  lessons?: string;
  nextAction?: string;
  difficulty?: Rating;
  effort?: Rating;
  uniqueness?: Rating;
  createdAt: string;
  review?: SprintReview;
}

export interface SprintChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface Sprint {
  id: string;
  name: string;
  theme: string;
  format?: SprintFormat;
  startAt: string;
  endAt: string;
  status: 'upcoming' | 'live' | 'review' | 'closed';
  joinCode: string;
  runMode: boolean;
  checklist?: SprintChecklistItem[];
  submissions: SprintSubmission[];
}

export interface SupportCase {
  id: string;
  authorId: string;
  authorName: string;
  kind: 'help' | 'score_appeal';
  subject: string;
  details: string;
  status: 'open' | 'in_review' | 'resolved';
  resolution?: string;
  resolvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RoadmapStep {
  id: string;
  title: string;
  hours: number;
  resource?: string;
  done: boolean;
  awarded?: boolean;
  completedAt?: string;
}

export interface Roadmap {
  id: string;
  ownerId: string;
  track: string;
  goal: string;
  createdAt: string;
  steps: RoadmapStep[];
}

export interface RetroAction {
  id: string;
  text: string;
  ownerId?: string;
  ownerName?: string;
  done: boolean;
}

export interface Retro {
  id: string;
  authorId: string;
  authorName: string;
  sprintId?: string;
  keep: string;
  drop: string;
  try: string;
  actions: RetroAction[];
  createdAt: string;
}

export interface MentorshipNote {
  id: string;
  mentorId: string;
  menteeId: string;
  body: string;
  createdAt: string;
  status: 'proposed' | 'active' | 'done';
}

export interface PortfolioItem {
  id: string;
  ownerId: string;
  title: string;
  summary: string;
  skills: string[];
  link?: string;
  sourceSprintId?: string;
  approvedBy?: string;
  createdAt: string;
}

export interface GitHubRepo {
  id: number;
  name: string;
  fullName: string;
  htmlUrl: string;
  homepage?: string;
  description: string;
  language: string;
  stars: number;
  forks: number;
  openIssues: number;
  topics: string[];
  isFork: boolean;
  sizeKb: number;
  defaultBranch: string;
  pushedAt: string;
  updatedAt: string;
}

export interface RepoJudgeVerdict {
  total: number;
  pointsAwarded: number;
  tier: 'breakthrough' | 'strong' | 'solid' | 'developing';
  engine: 'freellmapi' | 'rubric';
  summary: string;
  lines: ReviewLine[];
  strengths: string[];
  improvements: string[];
  judgedAt: string;
  commitSha?: string;
}

export interface RepoSubmission {
  id: string;
  ownerId: string;
  ownerName: string;
  repoFullName: string;
  repoName: string;
  htmlUrl: string;
  homepage?: string;
  description: string;
  language: string;
  stars: number;
  forks: number;
  topics: string[];
  pushedAt: string;
  lastSyncedAt: string;
  latestCommitSha?: string;
  hasPendingUpdate?: boolean;
  verdict: RepoJudgeVerdict;
}
