import { describe, expect, it } from 'vitest';
import { emptyWorkspace } from './demoStore';
import {
  applyKudos,
  applyRepoSubmission,
  applyRoadmapCreate,
  applyRoadmapToggle,
  applySprintSubmission,
  applyTaskCreate,
  applyTaskUpdate,
} from './workspaceActions';
import type { Profile, RepoJudgeVerdict } from '../types';

const member: Profile = {
  id: 'u-mem',
  email: 'mem@uni.edu',
  fullName: 'Student Member',
  role: 'member',
  onboarded: true,
  createdAt: '2026-01-01T00:00:00Z',
};

const lead: Profile = {
  id: 'u-lead',
  email: 'lead@uni.edu',
  fullName: 'Team Lead',
  role: 'lead',
  onboarded: true,
  createdAt: '2026-01-01T00:00:00Z',
};

describe('workspaceActions security & anti-farming invariants', () => {
  it('blocks member self-rating/self-approval and clears completedAt on reopen', () => {
    const base = { ...emptyWorkspace(), users: [member, lead] };
    const created = applyTaskCreate(base, member, [member, lead], {
      title: 'Ship OAuth flow',
      description: 'PKCE login',
      priority: 'high',
      assigneeId: lead.id, // member attempting to assign to someone else -> forced to self
      dueDate: '2099-01-01',
      tags: 'auth',
      recurrence: 'none',
      githubRepoUrl: '',
    })!;
    const task = created.tasks[0];
    expect(task.assigneeId).toBe(member.id);
    expect(task.difficulty).toBeUndefined();

    // Member cannot self-rate or self-approve to done
    const memAttempt = applyTaskUpdate(created, member, [member, lead], task.id, {
      status: 'done',
      difficulty: 5,
      effort: 5,
      uniqueness: 5,
    })!;
    expect(memAttempt.updated.status).toBe('review');
    expect(memAttempt.updated.difficulty).toBeUndefined();

    // Independent lead rates and approves
    const approved = applyTaskUpdate(memAttempt.next, lead, [member, lead], task.id, {
      status: 'done',
      difficulty: 4,
      effort: 4,
      uniqueness: 4,
    })!;
    expect(approved.updated.status).toBe('done');
    expect(approved.updated.completedAt).toBeTruthy();
    expect(approved.updated.difficulty).toBe(4);

    // Reopening clears completedAt
    const reopened = applyTaskUpdate(approved.next, lead, [member, lead], task.id, { status: 'in_progress' })!;
    expect(reopened.updated.completedAt).toBeUndefined();
  });

  it('awards roadmap milestone points strictly once even if toggled repeatedly', () => {
    let state = applyRoadmapCreate(emptyWorkspace(), member, 'frontend', 'Ship UI');
    const stepId = state.roadmaps[0].steps[0].id;

    state = applyRoadmapToggle(state, member, stepId)!;
    expect(state.audit.filter((e) => e.action === 'roadmap_milestone')).toHaveLength(1);

    // Untoggle and re-toggle must NOT award again
    state = applyRoadmapToggle(state, member, stepId)!;
    state = applyRoadmapToggle(state, member, stepId)!;
    expect(state.audit.filter((e) => e.action === 'roadmap_milestone')).toHaveLength(1);
  });

  it('enforces weekly kudos cap and rejects duplicate hackathon submissions', () => {
    let state = { ...emptyWorkspace(), users: [member, lead] };
    expect(applyKudos(state, member, member)).toBeNull();
    for (let i = 0; i < 4; i += 1) {
      state = applyKudos(state, member, lead)!;
    }
    expect(applyKudos(state, member, lead)).toBeNull();

    const sprintId = state.sprints[0].id;
    const draft = {
      sprintId,
      summary: 'Built a real solver with benchmarks and clean tests for students.',
      evidence: 'Tests pass\nBenchmarks attached\nLive demo',
      demoUrl: 'https://example.com',
      githubUrl: 'https://github.com/Eli-Mira/novara-platform',
      outcome: 'Done',
      lessons: 'Learned',
      nextAction: 'Next',
    };
    const first = applySprintSubmission(state, member, [member, lead], draft);
    expect(first).not.toBeNull();
    expect(applySprintSubmission(first!, member, [member, lead], draft)).toBeNull();
  });

  it('awards repo upgrade delta only on genuinely new commits', () => {
    const base = { ...emptyWorkspace(), users: [member] };
    const inspection = {
      repo: {
        id: 1,
        name: 'demo',
        fullName: 'Eli-Mira/demo',
        htmlUrl: 'https://github.com/Eli-Mira/demo',
        description: 'Demo repo',
        language: 'TypeScript',
        stars: 1,
        forks: 0,
        openIssues: 0,
        topics: [],
        isFork: false,
        sizeKb: 100,
        defaultBranch: 'main',
        pushedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      languages: ['TypeScript'],
      rootFiles: ['README.md'],
      hasReadme: true,
      hasTests: false,
      hasCi: false,
      latestCommitSha: 'aaa1111',
      recentCommitCount: 3,
      readmeExcerpt: '',
    };
    const v1: RepoJudgeVerdict = {
      total: 60,
      pointsAwarded: 27,
      tier: 'solid',
      engine: 'rubric',
      summary: 'Good',
      lines: [],
      strengths: [],
      improvements: [],
      judgedAt: '2026-01-01T00:00:00Z',
      commitSha: 'aaa1111',
    };

    const s1 = applyRepoSubmission(base, member, inspection, v1);
    expect(s1.audit[0].delta).toBe(27);

    // Same commit SHA cannot farm extra points
    const s2 = applyRepoSubmission(s1, member, inspection, { ...v1, total: 90, pointsAwarded: 40 });
    expect(s2.audit).toHaveLength(1);

    // Newer commit SHA awards ONLY the positive delta (+13)
    const s3 = applyRepoSubmission(s2, member, { ...inspection, latestCommitSha: 'bbb2222' }, { ...v1, total: 90, pointsAwarded: 40, commitSha: 'bbb2222' });
    expect(s3.audit).toHaveLength(2);
    expect(s3.audit[0].delta).toBe(13);
  });
});
