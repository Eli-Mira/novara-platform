import type { AuditEntry, Profile, Rating, Sprint, SprintFormat, SprintReview, SprintSubmission, Task, TaskPriority } from '../types';

export const PRIORITY_POINTS: Record<TaskPriority, number> = {
  low: 5,
  medium: 10,
  high: 15,
  urgent: 20,
};

export const DIFFICULTY_LABELS: Record<Rating, string> = {
  1: 'Routine',
  2: 'Applied',
  3: 'Challenging',
  4: 'Complex',
  5: 'Frontier',
};

export const EFFORT_LABELS: Record<Rating, string> = {
  1: 'Quick (<2h)',
  2: 'Focused (2–4h)',
  3: 'Solid (4–8h)',
  4: 'Heavy (1–2d)',
  5: 'Deep build (3d+)',
};

export const UNIQUENESS_LABELS: Record<Rating, string> = {
  1: 'Standard',
  2: 'Adapted',
  3: 'Creative',
  4: 'Distinctive',
  5: 'Original breakthrough',
};

export const HACKATHON_FORMATS: Record<
  SprintFormat,
  { label: string; duration: string; crew: string; maxPoints: number; multiplier: number; description: string }
> = {
  light: {
    label: 'Light Hack',
    duration: '2 hours',
    crew: 'Solo or pair',
    maxPoints: 25,
    multiplier: 0.25,
    description: 'Fast targeted push on one sharp problem to level up a specific skill.',
  },
  deep: {
    label: 'Deep Hack',
    duration: '4–8 hours',
    crew: 'Team (2–5)',
    maxPoints: 45,
    multiplier: 0.45,
    description: 'Full vertical slice with real architecture, working demo, and GitHub proof.',
  },
  review: {
    label: 'Review Hack',
    duration: '1–3 hours',
    crew: 'Review crew',
    maxPoints: 30,
    multiplier: 0.3,
    description: 'Audit, stress-test, refactor, and harden an existing build with concrete findings.',
  },
};

export const MAX_TASK_REWARD = 65;

export const LEVELS = [
  { name: 'Starter', min: 0, next: 50 },
  { name: 'Builder', min: 50, next: 120 },
  { name: 'Operator', min: 120, next: 220 },
  { name: 'Lead', min: 220, next: 360 },
  { name: 'Founder', min: 360, next: Number.POSITIVE_INFINITY },
];

export function pointsFor(audit: AuditEntry[], userId: string) {
  return audit.filter((entry) => entry.subjectId === userId).reduce((sum, entry) => sum + entry.delta, 0);
}

export function levelFor(points: number) {
  const current = [...LEVELS].reverse().find((level) => points >= level.min) ?? LEVELS[0];
  const span = current.next - current.min;
  const progress = Number.isFinite(span) && span > 0 ? Math.min(1, (points - current.min) / span) : 1;
  return { ...current, progress };
}

export function completionRate(tasks: Task[]) {
  if (tasks.length === 0) return 0;
  return Math.round((tasks.filter((task) => task.status === 'done').length / tasks.length) * 100);
}

const localDayKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
};

export function streakFor(tasks: Task[], userId: string) {
  const days = new Set(
    tasks
      .filter((task) => task.assigneeId === userId && task.status === 'done' && task.completedAt)
      .map((task) => localDayKey(new Date(task.completedAt!))),
  );
  if (days.size === 0) return 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  const key = localDayKey;
  if (!days.has(key(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(key(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export interface ActivityBucket {
  label: string;
  value: number;
}

export function activityBuckets(audit: AuditEntry[], userId: string, weeks = 8): ActivityBucket[] {
  const buckets: ActivityBucket[] = [];
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const day = now.getDay() === 0 ? 7 : now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - (day - 1));

  for (let index = weeks - 1; index >= 0; index -= 1) {
    const start = new Date(monday);
    start.setDate(monday.getDate() - index * 7);
    const end = new Date(start);
    end.setDate(start.getDate() + 7);
    const value = audit
      .filter((entry) => entry.subjectId === userId && entry.delta > 0)
      .filter((entry) => {
        const at = new Date(entry.createdAt);
        return at >= start && at < end;
      })
      .reduce((sum, entry) => sum + entry.delta, 0);
    buckets.push({
      label: start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      value,
    });
  }
  return buckets;
}

export interface Badge {
  id: string;
  label: string;
  description: string;
  unlocked: boolean;
}

export function badgesFor(profile: Profile, tasks: Task[], audit: AuditEntry[]): Badge[] {
  const mine = tasks.filter((task) => task.assigneeId === profile.id);
  const shipped = mine.filter((task) => task.status === 'done');
  const kudos = audit.filter((entry) => entry.subjectId === profile.id && entry.action === 'kudos').length;
  const hackathons = audit.filter((entry) => entry.subjectId === profile.id && entry.action === 'sprint_review' && entry.delta > 0).length;
  const highOriginality = shipped.some((task) => (task.uniqueness ?? 0) >= 4);
  const hardShip = shipped.some((task) => (task.difficulty ?? 0) >= 4 && (task.effort ?? 0) >= 4);

  return [
    { id: 'first', label: 'First ship', description: 'Complete your first task', unlocked: shipped.length >= 1 },
    { id: 'rhythm', label: 'Seven-day rhythm', description: 'Hold a 7-day completion streak', unlocked: streakFor(tasks, profile.id) >= 7 },
    { id: 'team', label: 'Team player', description: 'Receive 3 kudos from teammates', unlocked: kudos >= 3 },
    { id: 'builder', label: 'Builder', description: 'Reach 50 points', unlocked: pointsFor(audit, profile.id) >= 50 },
    { id: 'mentor', label: 'Mentor', description: 'Give kudos or run a check-in', unlocked: audit.some((entry) => entry.actorId === profile.id && (entry.action === 'kudos' || entry.action === 'check_in')) },
    { id: 'original', label: 'Original thinker', description: 'Ship work rated 4+ in uniqueness', unlocked: highOriginality },
    { id: 'heavy-lifter', label: 'Heavy lifter', description: 'Ship a task rated 4+ in both difficulty and effort', unlocked: hardShip },
    { id: 'hackathon', label: 'Hackathon finisher', description: 'Earn points in a published local hackathon', unlocked: hackathons >= 1 },
    { id: 'github', label: 'GitHub connected', description: 'Link your GitHub account to your student profile', unlocked: Boolean(profile.githubHandle) },
  ];
}

export function isGitHubLink(value?: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value.trim());
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && (parsed.hostname === 'github.com' || parsed.hostname === 'www.github.com');
  } catch {
    return false;
  }
}

export interface RewardBreakdown {
  base: number;
  difficulty: number;
  effort: number;
  uniqueness: number;
  evidence: number;
  githubProof: number;
  timely: number;
  quality: number;
}

/**
 * Multi-factor task reward calculator.
 * Factors: base priority + difficulty (0..12) + effort (0..8) + uniqueness (0..12)
 * + evidence (+3) + verified GitHub repo proof (+4) + on-time (+5) + reviewed quality (+3).
 * Capped at MAX_TASK_REWARD (65) per task so no single item can game the leaderboard.
 * Legacy tasks without difficulty/effort/uniqueness evaluate to 0 for those bonuses.
 */
export function rewardFor(task: Task, reviewed: boolean) {
  const base = PRIORITY_POINTS[task.priority];
  const difficulty = task.difficulty ? Math.max(0, Math.min(4, task.difficulty - 1)) * 3 : 0;
  const effort = task.effort ? Math.max(0, Math.min(4, task.effort - 1)) * 2 : 0;
  const uniqueness = task.uniqueness ? Math.max(0, Math.min(4, task.uniqueness - 1)) * 3 : 0;
  const evidence = task.evidence ? 3 : 0;
  const githubProof = isGitHubLink(task.githubRepoUrl) ? 4 : 0;
  const onTime = task.dueDate ? new Date(task.dueDate + 'T23:59:59') >= new Date() : true;
  const timely = onTime ? 5 : 0;
  const quality = reviewed ? 3 : 0;

  const rawTotal = base + difficulty + effort + uniqueness + evidence + githubProof + timely + quality;
  const total = Math.min(MAX_TASK_REWARD, rawTotal);

  const breakdown: RewardBreakdown = {
    base,
    difficulty,
    effort,
    uniqueness,
    evidence,
    githubProof,
    timely,
    quality,
  };

  return {
    total,
    breakdown,
    reason: [
      base + ' base',
      difficulty ? '+ ' + difficulty + ' difficulty' : '',
      effort ? '+ ' + effort + ' effort' : '',
      uniqueness ? '+ ' + uniqueness + ' uniqueness' : '',
      quality ? '+ ' + quality + ' reviewed quality' : '',
      evidence ? '+ 3 evidence' : '',
      githubProof ? '+ 4 GitHub proof' : '',
      timely ? '+ 5 on time' : '',
    ]
      .filter(Boolean)
      .join(' · '),
  };
}

export function hackathonPointsFor(total: number, format: SprintFormat = 'light'): number {
  const clamped = Math.max(0, Math.min(100, Math.round(total)));
  const meta = HACKATHON_FORMATS[format] ?? HACKATHON_FORMATS.light;
  return Math.min(meta.maxPoints, Math.round(clamped * meta.multiplier));
}

export const HACKATHON_CRITERIA = [
  { id: 'uniqueness', label: 'Uniqueness & originality', weight: 25 },
  { id: 'difficulty', label: 'Difficulty & ambition', weight: 20 },
  { id: 'effort', label: 'Effort & execution depth', weight: 25 },
  { id: 'craft', label: 'Craft, demo & GitHub proof', weight: 15 },
  { id: 'reflection', label: 'Learning & session log', weight: 15 },
] as const;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Deterministic 5-dimension hackathon review & study evaluator.
 * Evaluates Uniqueness (25%), Difficulty (20%), Effort (25%), Craft/Demo/GitHub (15%),
 * and Reflection/Session Log (15%) with traceable feedback and actionable next-round drills.
 */
export function evaluateHackathonSubmission(submission: SprintSubmission, sprint: Sprint): SprintReview {
  const format: SprintFormat = sprint.format ?? 'light';
  const evidenceLines = submission.evidence.split('\n').map((line) => line.trim()).filter(Boolean);
  const wordCount = submission.summary.trim().split(/\s+/).filter(Boolean).length;
  const hasDemo = /https?:\/\//.test(submission.demoUrl ?? '');
  const hasGitHub = isGitHubLink(submission.githubUrl) || /github\.com\//i.test(submission.evidence);
  const reflectionFields = [submission.outcome, submission.lessons, submission.nextAction].filter((item) => (item ?? '').trim().length >= 8).length;

  // Evidence-only deterministic scoring (never trusts self-reported 1-5 claims)
  const uniquenessScore = clamp(
    46 + (wordCount >= 18 ? 20 : wordCount >= 10 ? 12 : 4) + (hasGitHub ? 14 : 0) + (hasDemo ? 12 : 0) + (evidenceLines.length >= 3 ? 6 : 0),
    25,
    98,
  );
  const difficultyScore = clamp(
    50 + (format === 'deep' ? 18 : format === 'review' ? 12 : 8) + Math.min(18, evidenceLines.length * 6) + (hasGitHub ? 10 : 0),
    25,
    98,
  );
  const effortScore = clamp(
    42 + Math.min(24, evidenceLines.length * 8) + (hasDemo ? 12 : 0) + (hasGitHub ? 10 : 0) + reflectionFields * 4,
    25,
    98,
  );
  const craftScore = clamp(
    42 + (hasDemo ? 24 : 0) + (hasGitHub ? 20 : 0) + (submission.summary.trim().length >= 120 ? 8 : 0),
    30,
    96,
  );
  const reflectionScore = clamp(
    36 + reflectionFields * 18 + (evidenceLines.length >= 2 ? 6 : 0),
    30,
    96,
  );

  const lines = [
    {
      id: 'uniqueness',
      label: 'Uniqueness & originality',
      score: uniquenessScore,
      comment:
        uniquenessScore >= 75
          ? 'Distinctive angle beyond a textbook template; the problem framing stands out.'
          : 'Push past the obvious template — explain what makes this approach different from existing tools.',
    },
    {
      id: 'difficulty',
      label: 'Difficulty & ambition',
      score: difficultyScore,
      comment:
        difficultyScore >= 75
          ? 'Tackled a real technical or product constraint instead of playing it safe.'
          : 'Raise the bar next round by tackling one harder constraint (state, concurrency, data, or UX edge cases).',
    },
    {
      id: 'effort',
      label: 'Effort & execution depth',
      score: effortScore,
      comment:
        evidenceLines.length >= 3
          ? 'Strong execution trail with verifiable evidence lines.'
          : 'Document at least three verifiable steps (commits, test counts, user tests) so effort is visible.',
    },
    {
      id: 'craft',
      label: 'Craft, demo & GitHub proof',
      score: craftScore,
      comment:
        hasDemo && hasGitHub
          ? 'Working demo plus GitHub source makes quality directly verifiable.'
          : hasDemo || hasGitHub
            ? 'Attach both a live demo link and a GitHub repository URL to unlock full craft verification.'
            : 'Add a GitHub repo link and live demo so reviewers can inspect craft directly.',
    },
    {
      id: 'reflection',
      label: 'Learning & session log',
      score: reflectionScore,
      comment:
        reflectionFields >= 3
          ? 'Complete session log (outcome, lessons, next action) sets up compounding progress.'
          : 'Fill in outcome, lessons learned, and next action so every hackathon sharpens the next one.',
    },
  ];

  const total = Math.round(
    lines.reduce((sum, line, index) => sum + (line.score * HACKATHON_CRITERIA[index].weight) / 100, 0),
  );

  const tier: SprintReview['tier'] =
    total >= 85 ? 'breakthrough' : total >= 72 ? 'strong' : total >= 58 ? 'solid' : 'developing';

  const strengths = lines.filter((line) => line.score >= 74).map((line) => line.label).slice(0, 3);
  const focusNext = lines.filter((line) => line.score < 70).map((line) => line.comment).slice(0, 2);

  const studyNotes: string[] = [];
  if (uniquenessScore < 75) {
    studyNotes.push('Before coding next round, write 3 ways existing apps fail at this problem and build around the sharpest gap.');
  }
  if (difficultyScore < 75) {
    studyNotes.push('Pick one unfamiliar technical skill for your next Light Hack (2h) to expand your ceiling without over-scoping.');
  }
  if (!hasGitHub) {
    studyNotes.push('Link your GitHub repo or PR directly on every submission to earn verified source proof and +4 task bonus.');
  }
  if (reflectionFields < 3) {
    studyNotes.push('Close each hackathon with a 5-minute postmortem: what worked, what broke, and the single upgrade for round 2.');
  }
  if (studyNotes.length === 0) {
    studyNotes.push('Strong round — step up to a Deep Hack (4–8h) or lead a Review Hack to stress-test another team’s architecture.');
  }

  return {
    total,
    tier,
    confidence: evidenceLines.length >= 3 && (hasDemo || hasGitHub) ? 'high' : evidenceLines.length >= 1 ? 'medium' : 'low',
    lines,
    strengths,
    focusNext,
    studyNotes,
    pointsAwarded: hackathonPointsFor(total, format),
  };
}

export interface MemberStanding {
  member: Profile;
  points: number;
  streak: number;
  rate: number;
  shipped: number;
  kudos: number;
  hackathons: number;
  avgDifficulty: number;
  avgEffort: number;
  avgUniqueness: number;
  githubProofCount: number;
}

export function standingsFor(members: Profile[], tasks: Task[], sprints: Sprint[], audit: AuditEntry[]): MemberStanding[] {
  return members
    .map((member) => {
      const owned = tasks.filter((task) => task.assigneeId === member.id);
      const done = owned.filter((task) => task.status === 'done');
      const mySubs = sprints.flatMap((sprint) => sprint.submissions).filter((sub) => sub.authorId === member.id && sub.review);

      const diffVals = [...done.map((t) => t.difficulty), ...mySubs.map((s) => s.difficulty)].filter((v): v is Rating => Boolean(v));
      const effortVals = [...done.map((t) => t.effort), ...mySubs.map((s) => s.effort)].filter((v): v is Rating => Boolean(v));
      const uniqueVals = [...done.map((t) => t.uniqueness), ...mySubs.map((s) => s.uniqueness)].filter((v): v is Rating => Boolean(v));
      const avg = (list: number[]) => (list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : 0);

      return {
        member,
        points: pointsFor(audit, member.id),
        streak: streakFor(tasks, member.id),
        rate: completionRate(owned),
        shipped: done.length,
        kudos: audit.filter((entry) => entry.subjectId === member.id && entry.action === 'kudos').length,
        hackathons: mySubs.length,
        avgDifficulty: avg(diffVals),
        avgEffort: avg(effortVals),
        avgUniqueness: avg(uniqueVals),
        githubProofCount:
          done.filter((t) => isGitHubLink(t.githubRepoUrl)).length +
          mySubs.filter((s) => isGitHubLink(s.githubUrl)).length,
      };
    })
    .sort((a, b) => b.points - a.points || b.avgUniqueness - a.avgUniqueness || b.shipped - a.shipped);
}

export const KUDOS_WEEKLY_LIMIT = 4;

/** Count kudos given by one actor in the last seven days. Keeps recognition meaningful. */
export function kudosGivenThisWeek(audit: AuditEntry[], actorId: string, now = new Date()): number {
  const cutoff = now.getTime() - 7 * 86_400_000;
  return audit.filter((entry) => entry.actorId === actorId && entry.action === 'kudos' && new Date(entry.createdAt).getTime() >= cutoff).length;
}

export function relativeTime(value: string) {
  const delta = Date.now() - new Date(value).getTime();
  const minutes = Math.round(delta / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return minutes + 'm ago';
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours + 'h ago';
  const days = Math.round(hours / 24);
  if (days < 7) return days + 'd ago';
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
