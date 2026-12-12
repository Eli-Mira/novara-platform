import type { Idea, Profile, Roadmap, Sprint, Task, TaskPriority } from '../types';

export type FieldErrors = Record<string, string>;

export class ValidationError extends Error {
  readonly fields: FieldErrors;
  constructor(fields: FieldErrors) {
    super(Object.values(fields)[0] ?? 'Please check the highlighted fields.');
    this.name = 'ValidationError';
    this.fields = fields;
  }
}

const controlCharacters = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

/** Trim, collapse whitespace, and strip control characters. Never renders raw HTML. */
export function cleanText(value: string, max = 2000): string {
  return value.replace(controlCharacters, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
}

export function validUrl(value: string): boolean {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

export function validGitHubHandle(value: string): boolean {
  const clean = value.trim().replace(/^@/, '');
  return !clean.includes('--') && /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(clean);
}

export function validGitHubUrl(value: string): boolean {
  if (!value) return true;
  if (!validUrl(value)) return false;
  try {
    const parsed = new URL(value);
    return parsed.hostname === 'github.com' || parsed.hostname === 'www.github.com';
  } catch {
    return false;
  }
}

export interface TaskInput {
  title: string;
  description?: string;
  priority: TaskPriority;
  dueDate?: string;
  tags?: string[];
  recurrence?: Task['recurrence'];
  assigneeId?: string;
  evidence?: string;
  difficulty?: Task['difficulty'];
  effort?: Task['effort'];
  uniqueness?: Task['uniqueness'];
  githubRepoUrl?: string;
}

export function validateTask(input: TaskInput): TaskInput {
  const errors: FieldErrors = {};
  const title = cleanText(input.title, 120);
  if (title.length < 3) errors.title = 'Give the task a name of at least 3 characters.';
  if (input.dueDate) {
    const due = new Date(input.dueDate + 'T12:00:00');
    if (Number.isNaN(due.getTime())) errors.dueDate = 'Use a real calendar date.';
  }
  if ((input.tags ?? []).length > 8) errors.tags = 'Keep tags to eight or fewer.';
  if (input.githubRepoUrl && !validGitHubUrl(input.githubRepoUrl.trim())) {
    errors.githubRepoUrl = 'Use a valid https://github.com/... link.';
  }
  if (Object.keys(errors).length) throw new ValidationError(errors);
  return {
    ...input,
    title,
    description: cleanText(input.description ?? '', 1200),
    tags: (input.tags ?? []).map((tag) => cleanText(tag, 24).toLowerCase()).filter(Boolean).slice(0, 8),
    evidence: cleanText(input.evidence ?? '', 600),
    githubRepoUrl: input.githubRepoUrl ? cleanText(input.githubRepoUrl, 300) : undefined,
  };
}

export function validateIdea(input: { title: string; body: string; category: string; major: string }, existing: Idea[]): void {
  const errors: FieldErrors = {};
  const title = cleanText(input.title, 120);
  if (title.length < 4) errors.title = 'Describe the idea in at least 4 characters.';
  if (!cleanText(input.body, 2000)) errors.body = 'Add one sentence about the problem.';
  const duplicate = existing.some((idea) => idea.title.toLowerCase() === title.toLowerCase());
  if (duplicate) errors.title = 'That idea already exists on the board.';
  if (Object.keys(errors).length) throw new ValidationError(errors);
}

export function validateSprint(input: { name: string; theme: string; startAt: string; endAt: string }): void {
  const errors: FieldErrors = {};
  if (cleanText(input.name, 120).length < 3) errors.name = 'Name the sprint.';
  if (!cleanText(input.theme, 240)) errors.theme = 'State the one measurable outcome.';
  if (input.startAt && input.endAt && new Date(input.endAt) < new Date(input.startAt)) {
    errors.endAt = 'The end date must follow the start date.';
  }
  if (Object.keys(errors).length) throw new ValidationError(errors);
}

export function validateSubmission(input: { summary: string; evidence: string; demoUrl?: string; githubUrl?: string }): void {
  const errors: FieldErrors = {};
  if (cleanText(input.summary, 600).length < 20) errors.summary = 'Write at least one full sentence about what shipped.';
  if (cleanText(input.evidence, 600).length < 3) errors.evidence = 'Attach at least one line of evidence.';
  if (input.demoUrl && !validUrl(input.demoUrl)) errors.demoUrl = 'Use a valid http(s) link.';
  if (input.githubUrl && !validGitHubUrl(input.githubUrl)) errors.githubUrl = 'Use a valid https://github.com/... repository link.';
  if (Object.keys(errors).length) throw new ValidationError(errors);
}

export function validateIdeaApplication(input: { role: string; note: string }): void {
  const errors: FieldErrors = {};
  if (cleanText(input.role, 80).length < 2) errors.role = 'State the role you want to contribute in.';
  if (cleanText(input.note, 600).length < 15) errors.note = 'Write a short pitch (at least 15 characters) explaining what you can build.';
  if (Object.keys(errors).length) throw new ValidationError(errors);
}

export function validateSupportCase(input: { subject: string; details: string }): void {
  const errors: FieldErrors = {};
  if (cleanText(input.subject, 140).length < 4) errors.subject = 'Add a clear subject line (at least 4 characters).';
  if (cleanText(input.details, 1200).length < 15) errors.details = 'Explain the context or score appeal in at least 15 characters.';
  if (Object.keys(errors).length) throw new ValidationError(errors);
}

export function validateRoadmapTrack(roadmap: Roadmap): Roadmap {
  const seen = new Set<string>();
  const steps = roadmap.steps.filter((step) => {
    const key = step.title.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { ...roadmap, steps };
}

export function validateRetro(input: { keep: string; drop: string; try: string }): void {
  const errors: FieldErrors = {};
  if (cleanText(input.keep, 600).length < 3) errors.keep = 'Name one thing that worked.';
  if (cleanText(input.drop, 600).length < 3) errors.drop = 'Name one thing to stop.';
  if (cleanText(input.try, 600).length < 3) errors.try = 'Name one experiment for next week.';
  if (Object.keys(errors).length) throw new ValidationError(errors);
}

export function validatePortfolioItem(input: { title: string; summary: string; link?: string }): void {
  const errors: FieldErrors = {};
  if (cleanText(input.title, 120).length < 3) errors.title = 'Give the piece a working title.';
  if (cleanText(input.summary, 800).length < 20) errors.summary = 'Explain the problem and your role in a sentence or two.';
  if (input.link && !validUrl(input.link)) errors.link = 'Use a valid http(s) link.';
  if (Object.keys(errors).length) throw new ValidationError(errors);
}

export function validateProfilePatch(patch: Partial<Profile>): Partial<Profile> {
  const errors: FieldErrors = {};
  const fullName = patch.fullName !== undefined ? cleanText(patch.fullName, 80) : undefined;
  if (fullName !== undefined && fullName.length < 2) errors.fullName = 'Use at least two characters.';
  const skills = patch.skills?.map((skill) => cleanText(skill, 32)).filter(Boolean).slice(0, 16);
  const goals = patch.goals !== undefined ? cleanText(patch.goals, 800) : undefined;
  if (Object.keys(errors).length) throw new ValidationError(errors);
  return {
 ...patch,
 ...(fullName !== undefined ? { fullName } : {}),
 ...(skills !== undefined ? { skills } : {}),
 ...(goals !== undefined ? { goals } : {}),
 };
}

export function validateSprintReview(lines: { score: number }[], total: number): void {
  if (total < 0 || total > 100) throw new ValidationError({ total: 'Total must be between 0 and 100.' });
  if (lines.some((line) => !Number.isFinite(line.score) || line.score < 0)) {
    throw new ValidationError({ lines: 'Each rubric line needs a non-negative score.' });
  }
}

export function isSprintLive(sprint: Sprint, now = new Date()): boolean {
  const start = new Date(sprint.startAt + 'T00:00:00');
  const end = new Date(sprint.endAt + 'T23:59:59');
  return sprint.runMode && now >= start && now <= end && sprint.status !== 'closed';
}
