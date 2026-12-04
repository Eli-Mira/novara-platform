import type { Task } from '../types';

export const WORKLOAD_LIMIT = 6;

export function daysUntil(date: string | undefined, now = new Date()): number | null {
  if (!date) return null;
  const target = new Date(date + (date.length === 10 ? 'T00:00:00' : ''));
  if (Number.isNaN(target.getTime())) return null;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - start.getTime()) / 86_400_000);
}

export interface RiskItem {
  task: Task;
  level: 'overdue' | 'critical' | 'watch';
  days: number;
  reason: string;
}

/**
 * Deadline risk is a planning hint, never a punishment.
 * It reads the task's own state only — no peer comparison, no scoring input.
 */
export function deadlineRisk(tasks: Task[], now = new Date()): RiskItem[] {
  return tasks
    .filter((task) => task.status !== 'done' && task.dueDate)
    .map((task) => {
      const days = daysUntil(task.dueDate, now);
      if (days === null) return null;
      if (days < 0) return { task, level: 'overdue' as const, days, reason: 'Past its date — reopen the plan with the owner.' };
      if (days === 0) return { task, level: 'critical' as const, days, reason: 'Due today. Move it to review or ask for a hand.' };
      if (days <= 2) {
        return {
          task,
          level: task.status === 'todo' ? ('critical' as const) : ('watch' as const),
          days,
          reason: task.status === 'todo' ? 'Due in under three days and not started.' : 'Due soon — keep the evidence attached.',
        };
      }
      if (days <= 5 && task.status === 'todo' && (task.priority === 'urgent' || task.priority === 'high')) {
        return { task, level: 'watch' as const, days, reason: 'High priority with no movement yet.' };
      }
      return null;
    })
    .filter((item): item is RiskItem => item !== null)
    .sort((a, b) => a.days - b.days);
}

export function workloadFor(tasks: Task[], memberId: string): number {
  return tasks.filter((task) => task.assigneeId === memberId && (task.status === 'todo' || task.status === 'in_progress')).length;
}

export function isOverloaded(tasks: Task[], memberId: string): boolean {
  return workloadFor(tasks, memberId) >= WORKLOAD_LIMIT;
}

export interface RecurrenceResult {
  next: Partial<Task> | null;
  label: string;
}

/** Returns the follow-up task a completed recurring task should spawn. */
const localDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
};

export function nextOccurrence(task: Task): RecurrenceResult {
  if (task.recurrence === 'none') return { next: null, label: '' };
  const base = task.dueDate ? new Date(task.dueDate + 'T12:00:00') : new Date();
  if (Number.isNaN(base.getTime())) return { next: null, label: '' };
  const add = task.recurrence === 'daily' ? 1 : task.recurrence === 'weekly' ? 7 : 0;
  if (task.recurrence === 'monthly') {
    const day = base.getDate();
    base.setDate(1);
    base.setMonth(base.getMonth() + 1);
    const lastDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    base.setDate(Math.min(day, lastDay));
  } else {
    base.setDate(base.getDate() + add);
  }
  return {
    next: {
      title: task.title,
      description: task.description,
      status: 'todo',
      priority: task.priority,
      assigneeId: task.assigneeId,
      assigneeName: task.assigneeName,
      dueDate: localDate(base),
      tags: task.tags,
      recurrence: task.recurrence,
      evidence: undefined,
      completedAt: undefined,
      comments: [],
    },
    label: localDate(base),
  };
}
