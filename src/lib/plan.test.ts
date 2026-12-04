import { describe, expect, it } from 'vitest';
import { deadlineRisk, daysUntil, isOverloaded, nextOccurrence, workloadFor } from './plan';
import type { Task } from '../types';

const now = new Date('2026-03-10T12:00:00');
const task = (overrides: Partial<Task> = {}): Task => ({
  id: Math.random().toString(36), projectId: 'p1', title: 'Draft', description: '', status: 'todo', priority: 'medium',
  createdBy: 'u1', assigneeId: 'u1', assigneeName: 'Member', createdAt: '2026-03-01', updatedAt: '2026-03-01', tags: [], recurrence: 'none', comments: [], ...overrides,
});

describe('daysUntil', () => {
  it('counts calendar days to the end of the due date', () => {
    expect(daysUntil('2026-03-12', now)).toBe(2);
    expect(daysUntil('2026-03-09', now)).toBe(-1);
  });
  it('returns null for missing or invalid dates', () => {
    expect(daysUntil(undefined, now)).toBeNull();
    expect(daysUntil('nope', now)).toBeNull();
  });
});

describe('deadlineRisk', () => {
  it('marks overdue, due-today, and at-risk high priority work', () => {
    const items = deadlineRisk([
      task({ id: 'late', dueDate: '2026-03-09' }),
      task({ id: 'today', dueDate: '2026-03-10' }),
      task({ id: 'high', dueDate: '2026-03-13', priority: 'urgent' }),
      task({ id: 'quiet', dueDate: '2026-03-20' }),
      task({ id: 'done', dueDate: '2026-03-01', status: 'done' }),
    ], now);
    expect(items.map((item) => item.task.id)).toEqual(['late', 'today', 'high']);
    expect(items[0].level).toBe('overdue');
    expect(items[1].level).toBe('critical');
  });
  it('places the nearest deadline first', () => {
    const items = deadlineRisk([task({ dueDate: '2026-03-12' }), task({ dueDate: '2026-03-09' })], now);
    expect(items[0].days).toBeLessThan(items[1].days);
  });
});

describe('workload', () => {
  it('counts open tasks only', () => {
    const tasks = [task(), task({ status: 'in_progress' }), task({ status: 'done' })];
    expect(workloadFor(tasks, 'u1')).toBe(2);
  });
  it('flags overload at the limit, not before', () => {
    const five = Array.from({ length: 5 }, () => task());
    const six = Array.from({ length: 6 }, () => task());
    expect(isOverloaded(five, 'u1')).toBe(false);
    expect(isOverloaded(six, 'u1')).toBe(true);
  });
});

describe('nextOccurrence', () => {
  it('does nothing for one-off tasks', () => {
    expect(nextOccurrence(task({ recurrence: 'none' })).next).toBeNull();
  });
  it('rolls daily work to tomorrow', () => {
    const result = nextOccurrence(task({ recurrence: 'daily', dueDate: '2026-03-10' }));
    expect(result.next?.dueDate).toBe('2026-03-11');
    expect(result.next?.completedAt).toBeUndefined();
  });
  it('rolls weekly work seven days forward', () => {
    expect(nextOccurrence(task({ recurrence: 'weekly', dueDate: '2026-03-10' })).next?.dueDate).toBe('2026-03-17');
  });
  it('clamps monthly work to the last day of the month', () => {
    expect(nextOccurrence(task({ recurrence: 'monthly', dueDate: '2026-01-31' })).next?.dueDate).toBe('2026-02-28');
  });
});
