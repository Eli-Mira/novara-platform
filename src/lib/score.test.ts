import sql0005 from '../../supabase/migrations/0005_review_loop_fixes.sql?raw';
import { describe, expect, it } from 'vitest';
import {
  badgesFor,
  completionRate,
  evaluateHackathonSubmission,
  hackathonPointsFor,
  KUDOS_WEEKLY_LIMIT,
  kudosGivenThisWeek,
  levelFor,
  MAX_TASK_REWARD,
  pointsFor,
  rewardFor,
  standingsFor,
  streakFor,
} from './score';
import type { AuditEntry, Profile, Sprint, SprintSubmission, Task } from '../types';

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
  it('excludes reopened tasks whose status is no longer done', () => {
    const today = new Date().toISOString().slice(0, 10);
    const reopened: Task = { ...baseTask, status: 'in_progress', completedAt: today + 'T10:00:00.000Z' };
    expect(streakFor([reopened], 'u1')).toBe(0);
  });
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


describe('multi-factor scoring and hackathons', () => {
  it('rewards difficulty, effort, uniqueness, and GitHub proof up to the single-task cap', () => {
    const rich = rewardFor(
      {
        ...baseTask,
        priority: 'urgent',
        difficulty: 5,
        effort: 5,
        uniqueness: 5,
        githubRepoUrl: 'https://github.com/Eli-Mira/novara-platform',
        dueDate: '2099-01-01',
      },
      true,
    );
    expect(rich.total).toBe(MAX_TASK_REWARD);
    expect(rich.breakdown.difficulty).toBe(12);
    expect(rich.breakdown.effort).toBe(8);
    expect(rich.breakdown.uniqueness).toBe(12);
    expect(rich.breakdown.githubProof).toBe(4);
    expect(rich.reason).toContain('GitHub proof');
  });

  it('scales hackathon points cleanly by format', () => {
    expect(hackathonPointsFor(100, 'light')).toBe(25);
    expect(hackathonPointsFor(100, 'review')).toBe(30);
    expect(hackathonPointsFor(100, 'deep')).toBe(45);
  });

  it('evaluates hackathon submissions deterministically across 5 dimensions', () => {
    const sprint: Sprint = {
      id: 's1',
      name: 'Deep Hack',
      theme: 'Ship a constraint solver',
      format: 'deep',
      startAt: '2026-01-01',
      endAt: '2026-01-05',
      status: 'live',
      joinCode: 'NOVA-1',
      runMode: false,
      submissions: [],
    };
    const sub: SprintSubmission = {
      id: 'sub1',
      authorId: 'u1',
      authorName: 'Mira Admin',
      summary: 'Built an original client-side solver that resolves timetable clashes in under 20ms for first-year students.',
      evidence: '14 unit tests\nBenchmark log\nTested with 3 students',
      demoUrl: 'https://example.com/demo',
      githubUrl: 'https://github.com/Eli-Mira/novara-platform',
      outcome: 'Cut scheduling time from 45m to 6m.',
      lessons: 'Pre-sorting lab blocks beat naive recursion.',
      nextAction: 'Add professor preference locks.',
      difficulty: 5,
      effort: 4,
      uniqueness: 5,
      createdAt: '2026-01-02T00:00:00.000Z',
    };
    const first = evaluateHackathonSubmission(sub, sprint);
    const second = evaluateHackathonSubmission(sub, sprint);
    expect(first).toEqual(second);
    expect(first.lines).toHaveLength(5);
    expect(first.total).toBeGreaterThanOrEqual(85);
    expect(first.pointsAwarded).toBeGreaterThanOrEqual(38);

    // Self-claimed ratings must never inflate or alter the score
    const inflated = evaluateHackathonSubmission({ ...sub, difficulty: 5, effort: 5, uniqueness: 5 }, sprint);
    const humble = evaluateHackathonSubmission({ ...sub, difficulty: 1, effort: 1, uniqueness: 1 }, sprint);
    expect(inflated.total).toBe(humble.total);
    expect(inflated.pointsAwarded).toBe(humble.pointsAwarded);
  });

  it('ranks network standings with average difficulty, effort, and uniqueness', () => {
    const other: Profile = { ...profile, id: 'u2', fullName: 'Omar Nabil' };
    const rows = standingsFor(
      [profile, other],
      [{ ...baseTask, assigneeId: 'u2', difficulty: 5, effort: 4, uniqueness: 5 }],
      [],
      [entry({ subjectId: 'u2', delta: 80 }), entry({ id: 'a2', subjectId: 'u1', delta: 20 })],
    );
    expect(rows[0].member.id).toBe('u2');
    expect(rows[0].avgDifficulty).toBe(5);
    expect(rows[0].avgUniqueness).toBe(5);
  });

  it('keeps TypeScript rewardFor in strict parity with PostgreSQL task_points_v2', () => {
    const sql = sql0005;
    expect(sql).toContain(`least(\n    ${MAX_TASK_REWARD},`);
    expect(sql).toContain("when 'urgent' then 20 when 'high' then 15 when 'medium' then 10 else 5 end");
    expect(sql).toContain('greatest(0, least(4, p_difficulty - 1)) * 3');
    expect(sql).toContain('greatest(0, least(4, p_effort - 1)) * 2');
    expect(sql).toContain('greatest(0, least(4, p_uniqueness - 1)) * 3');
    expect(sql).toContain('case when has_evidence then 3 else 0 end');
    expect(sql).toContain('case when has_github_proof then 4 else 0 end');
    expect(sql).toContain('case when on_time then 5 else 0 end');

    // Mirror SQL expression over boundary combinations and verify exact equality with rewardFor
    const sqlFormula = (
      p: 'low' | 'medium' | 'high' | 'urgent',
      d: number | undefined,
      e: number | undefined,
      u: number | undefined,
      ev: boolean,
      gh: boolean,
      ot: boolean,
    ) =>
      Math.min(
        65,
        ({ urgent: 20, high: 15, medium: 10, low: 5 }[p]
          + (d !== undefined ? Math.max(0, Math.min(4, d - 1)) * 3 : 0)
          + (e !== undefined ? Math.max(0, Math.min(4, e - 1)) * 2 : 0)
          + (u !== undefined ? Math.max(0, Math.min(4, u - 1)) * 3 : 0)
          + (ev ? 3 : 0)
          + (gh ? 4 : 0)
          + (ot ? 5 : 0)
          + 3),
      );

    const cases: Array<['low' | 'medium' | 'high' | 'urgent', 1 | 3 | 5 | undefined, 1 | 3 | 5 | undefined, 1 | 3 | 5 | undefined, boolean, boolean, boolean]> = [
      ['low', undefined, undefined, undefined, false, false, false],
      ['medium', 1, 1, 1, true, false, true],
      ['high', 3, 4 as 3, 5, true, true, true],
      ['urgent', 5, 5, 5, true, true, true],
    ];

    for (const [priority, difficulty, effort, uniqueness, hasEv, hasGh, onTime] of cases) {
      const ts = rewardFor(
        {
          ...baseTask,
          priority,
          difficulty,
          effort,
          uniqueness,
          evidence: hasEv ? 'PR #1' : undefined,
          githubRepoUrl: hasGh ? 'https://github.com/Eli-Mira/novara-platform' : undefined,
          dueDate: onTime ? '2099-01-01' : '2000-01-01',
        },
        true,
      );
      expect(ts.total).toBe(sqlFormula(priority, difficulty, effort, uniqueness, hasEv, hasGh, onTime));
    }
  });
});
