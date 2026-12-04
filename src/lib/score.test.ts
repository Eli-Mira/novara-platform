import { describe, expect, it } from 'vitest';
import { badgesFor, completionRate, KUDOS_WEEKLY_LIMIT, kudosGivenThisWeek, levelFor, pointsFor, rewardFor, streakFor } from './score';
import type { AuditEntry, Profile, Task } from '../types';

const profile: Profile = { id: 'u1', email: 'mira@novara.local', fullName: 'Mira Admin', role: 'admin', onboarded: true, createdAt: '2026-01-01T00:00:00.000Z' };
const baseTask: Task = {
  id: 't1', projectId: 'p1', title: 'Ship the board', description: '', status: 'done', priority: 'high',
  createdBy: 'u1', assigneeId: 'u1', assigneeName: 'Mira', createdAt: '2026-01-01', updatedAt: '2026-01-02', tags: [], recurrence: 'none', completedAt: '2026-01-02', evidence: 'Demo', comments: [],
};
const entry = (overrides: Partial<AuditEntry> = {}): AuditEntry => ({
  id: 'a1', actorId: 'u2', actorName: 'Lead', action: 'task_completed', subjectId: 'u1', subjectName: 'Mira', delta: 15, reason: 'Shipped', createdAt: '2026-01-02T12:00:00.000Z', ...overrides,
});

describe('pointsFor', () => {
  it('sums only the subject ledger entries', () => {
    expect(pointsFor([entry({ delta: 15 }), entry({ id: 'a2', delta: 5 }), entry({ id: 'a3', subjectId: 'u2', delta: 20 })], 'u1')).toBe(20);
  });
  it('is zero without entries', () => expect(pointsFor([], 'u1')).toBe(0));
});

describe('levelFor', () => {
  it('maps boundaries to the right level', () => {
    expect(levelFor(0).name).toBe('Starter');
    expect(levelFor(49).name).toBe('Starter');
    expect(levelFor(50).name).toBe('Builder');
    expect(levelFor(360).name).toBe('Founder');
  });
  it('reports progress inside the current band', () => {
    expect(levelFor(85).progress).toBeCloseTo(0.5);
    expect(levelFor(500).progress).toBe(1);
  });
});

describe('completionRate', () => {
  it('rounds done over total', () => {
    expect(completionRate([baseTask, { ...baseTask, id: 't2', status: 'todo' }, { ...baseTask, id: 't3', status: 'review' }])).toBe(33);
  });
  it('handles an empty board', () => expect(completionRate([])).toBe(0));
});

describe('rewardFor', () => {
  it('adds base, evidence, timeliness, and review quality', () => {
    const result = rewardFor({ ...baseTask, dueDate: '2099-01-01' }, true);
    expect(result.total).toBe(15 + 3 + 5 + 3);
    expect(result.reason).toContain('reviewed quality');
  });
  it('never subtracts for a missed date', () => {
    const late = rewardFor({ ...baseTask, dueDate: '2000-01-01' }, false);
    expect(late.total).toBe(15 + 3);
  });
 it('keeps review quality fixed instead of scaling with priority', () => {
 const low = rewardFor({ ...baseTask, priority: 'low', dueDate: undefined }, true);
 expect(low.total).toBe(5 + 3 + 5 + 3);
 });
});

describe('streakFor', () => {
  it('counts consecutive completion days ending today or yesterday', () => {
    const day = (offset: number) => new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);
    const tasks = [
      { ...baseTask, id: 'a', completedAt: day(0) + 'T10:00:00.000Z' },
      { ...baseTask, id: 'b', completedAt: day(1) + 'T10:00:00.000Z' },
    ];
    expect(streakFor(tasks, 'u1')).toBeGreaterThanOrEqual(2);
  });
  it('is zero when nothing is completed', () => expect(streakFor([], 'u1')).toBe(0));
});

describe('kudosGivenThisWeek', () => {
  it('counts only recent kudos from the same actor', () => {
    const audits = [
      entry({ id: 'k1', actorId: 'lead', action: 'kudos', createdAt: new Date().toISOString() }),
      entry({ id: 'k2', actorId: 'lead', action: 'kudos', createdAt: new Date().toISOString() }),
      entry({ id: 'k3', actorId: 'other', action: 'kudos', createdAt: new Date().toISOString() }),
      entry({ id: 'k4', actorId: 'lead', action: 'kudos', createdAt: '2000-01-01T00:00:00.000Z' }),
    ];
    expect(kudosGivenThisWeek(audits, 'lead')).toBe(2);
    expect(KUDOS_WEEKLY_LIMIT).toBe(4);
  });
});

describe('badgesFor', () => {
  it('unlocks first ship and builder from real ledger evidence', () => {
    const badges = badgesFor(profile, [baseTask], [entry({ delta: 60 })]);
    expect(badges.find((badge) => badge.id === 'first')?.unlocked).toBe(true);
    expect(badges.find((badge) => badge.id === 'builder')?.unlocked).toBe(true);
    expect(badges.find((badge) => badge.id === 'mentor')?.unlocked).toBe(false);
  });
});
