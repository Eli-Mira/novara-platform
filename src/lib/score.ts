import type { AuditEntry, Profile, Task, TaskPriority } from '../types';

export const PRIORITY_POINTS: Record<TaskPriority, number> = {
  low: 5,
  medium: 10,
  high: 15,
  urgent: 20,
};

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
      .filter((task) => task.assigneeId === userId && task.completedAt)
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
  const shipped = mine.filter((task) => task.status === 'done').length;
  const kudos = audit.filter((entry) => entry.subjectId === profile.id && entry.action === 'kudos').length;
  return [
    { id: 'first', label: 'First ship', description: 'Complete your first task', unlocked: shipped >= 1 },
    { id: 'rhythm', label: 'Seven-day rhythm', description: 'Hold a 7-day completion streak', unlocked: streakFor(tasks, profile.id) >= 7 },
    { id: 'team', label: 'Team player', description: 'Receive 3 kudos from teammates', unlocked: kudos >= 3 },
    { id: 'builder', label: 'Builder', description: 'Reach 50 points', unlocked: pointsFor(audit, profile.id) >= 50 },
    { id: 'mentor', label: 'Mentor', description: 'Give kudos or run a check-in', unlocked: audit.some((entry) => entry.actorId === profile.id && (entry.action === 'kudos' || entry.action === 'check_in')) },
  ];
}

export function rewardFor(task: Task, reviewed: boolean) {
  const base = PRIORITY_POINTS[task.priority];
  const evidence = task.evidence ? 3 : 0;
  const onTime = task.dueDate ? new Date(task.dueDate + 'T23:59:59') >= new Date() : true;
  const timely = onTime ? 5 : 0;
  const quality = reviewed ? 3 : 0;
  return {
    total: base + evidence + timely + quality,
    reason: [
      base + ' base',
      quality ? '+ ' + quality + ' reviewed quality' : '',
      evidence ? '+ 3 evidence' : '',
      timely ? '+ 5 on time' : '',
    ].filter(Boolean).join(' · '),
  };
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
