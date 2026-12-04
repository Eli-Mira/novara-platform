export type Role = 'admin' | 'lead' | 'member';

export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done' | 'blocked';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type Recurrence = 'none' | 'daily' | 'weekly' | 'monthly';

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
  evidence?: string;
  completedAt?: string;
  comments: Comment[];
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
}

export type AuditAction =
  | 'task_completed'
  | 'task_reopened'
  | 'kudos'
  | 'check_in'
  | 'score_adjustment'
  | 'retro_action'
  | 'roadmap_milestone'
  | 'sprint_review';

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

/* ---------- Nova features ---------- */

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
  createdAt: string;
  review?: SprintReview;
}

export interface Sprint {
  id: string;
  name: string;
  theme: string;
  startAt: string;
  endAt: string;
  status: 'upcoming' | 'live' | 'review' | 'closed';
  joinCode: string;
  runMode: boolean;
  submissions: SprintSubmission[];
}

export interface RoadmapStep {
  id: string;
  title: string;
  hours: number;
  resource?: string;
  done: boolean;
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
