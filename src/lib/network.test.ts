import { describe, expect, it } from 'vitest';
import { emptyWorkspace, sampleShowcase } from './demoStore';
import { validRepoFullName } from './githubApi';
import { ALL_COPY_KEYS, translate } from './i18n';
import { canAdjustScore, canManageSprint, canPostAnnouncement, canReviewSprint } from './permissions';
import {
  consumeJudgeQuota,
  evaluateRepoDeterministic,
  JUDGE_HOURLY_LIMIT,
  MAX_REPO_POINTS,
  REPO_JUDGE_SYSTEM_PROMPT,
} from './repoJudge';
import { KUDOS_WEEKLY_LIMIT, kudosGivenThisWeek } from './score';
import {
  validateIdeaApplication,
  validateSupportCase,
  validGitHubHandle,
  validGitHubUrl,
} from './validation';
import type { AuditEntry, Profile } from '../types';

describe('network & GitHub validation', () => {
  it('accepts valid GitHub handles and rejects invalid ones', () => {
    expect(validGitHubHandle('Eli-Mira')).toBe(true);
    expect(validGitHubHandle('@omarnabil-ml')).toBe(true);
    expect(validGitHubHandle('a')).toBe(true);
    expect(validGitHubHandle('-bad')).toBe(false);
    expect(validGitHubHandle('bad--handle')).toBe(false);
    expect(validGitHubHandle('bad handle')).toBe(false);
  });

  it('allows only github.com http(s) URLs for repo proof', () => {
    expect(validGitHubUrl('https://github.com/Eli-Mira/novara-platform')).toBe(true);
    expect(validGitHubUrl('https://evil.example/Eli-Mira/novara')).toBe(false);
    expect(validGitHubUrl('javascript:alert(1)')).toBe(false);
  });

  it('validates idea applications and support appeals', () => {
    expect(() => validateIdeaApplication({ role: 'Frontend', note: 'I can ship the responsive onboarding slice this week.' })).not.toThrow();
    expect(() => validateIdeaApplication({ role: '', note: 'short' })).toThrow();
    expect(() => validateSupportCase({ subject: 'Score appeal', details: 'Linked PR #18 after submission and requesting verification.' })).not.toThrow();
    expect(() => validateSupportCase({ subject: 'Hi', details: 'short' })).toThrow();
  });

  it('starts live workspaces with zero fake users and one live starter hackathon', () => {
    const fresh = emptyWorkspace();
    expect(fresh.users).toHaveLength(0);
    expect(fresh.tasks).toHaveLength(0);
    expect(fresh.audit).toHaveLength(0);
    expect(fresh.sprints).toHaveLength(1);
    expect(fresh.sprints[0].status).toBe('live');

    const sample = sampleShowcase();
    expect(sample.users.length).toBeGreaterThanOrEqual(3);
  });

  it('provides complete, non-empty English and Arabic copy for every i18n key', () => {
    expect(ALL_COPY_KEYS.length).toBeGreaterThan(80);
    for (const key of ALL_COPY_KEYS) {
      const en = translate('en', key);
      const ar = translate('ar', key);
      expect(en.trim().length, `EN key "${key}" empty`).toBeGreaterThan(0);
      expect(ar.trim().length, `AR key "${key}" empty`).toBeGreaterThan(0);
      if (key !== 'switchLangLabel') {
        expect(/[\u0600-\u06FF]/.test(ar), `AR key "${key}" missing Arabic script: "${ar}"`).toBe(true);
      }
    }
  });

  it('enforces role boundaries and weekly kudos cap', () => {
    const member: Profile = {
      id: 'u-mem',
      email: 'member@university.edu',
      fullName: 'Student Member',
      role: 'member',
      onboarded: true,
      createdAt: new Date().toISOString(),
    };
    expect(canAdjustScore(member).allowed).toBe(false);
    expect(canReviewSprint(member).allowed).toBe(false);
    expect(canManageSprint(member).allowed).toBe(false);
    expect(canPostAnnouncement(member).allowed).toBe(false);

    const now = new Date();
    const audit: AuditEntry[] = Array.from({ length: KUDOS_WEEKLY_LIMIT }, (_, idx) => ({
      id: 'a-' + idx,
      actorId: member.id,
      actorName: member.fullName,
      action: 'kudos',
      subjectId: 'u-other',
      subjectName: 'Teammate',
      delta: 2,
      reason: 'Helpful review',
      createdAt: now.toISOString(),
    }));
    expect(kudosGivenThisWeek(audit, member.id, now)).toBe(KUDOS_WEEKLY_LIMIT);
  });

  it('validates repo identifiers, scores original repos higher than forks, and enforces per-user judge quota', () => {
    expect(validRepoFullName('Eli-Mira/novara-platform')).toBe(true);
    expect(validRepoFullName('../bad/path')).toBe(false);
    expect(validRepoFullName('not-a-repo')).toBe(false);
    expect(REPO_JUDGE_SYSTEM_PROMPT).toContain('<UNTRUSTED_REPO_DATA>');

    const original = evaluateRepoDeterministic({
      repo: {
        id: 1,
        name: 'novara-platform',
        fullName: 'Eli-Mira/novara-platform',
        htmlUrl: 'https://github.com/Eli-Mira/novara-platform',
        homepage: 'https://eli-mira.github.io/novara-platform/',
        description: 'Competitive university student network with transparent scoring and local hackathons.',
        language: 'TypeScript',
        stars: 5,
        forks: 1,
        openIssues: 0,
        topics: ['react', 'typescript', 'postgres'],
        isFork: false,
        sizeKb: 640,
        defaultBranch: 'main',
        pushedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      languages: ['TypeScript', 'CSS', 'SQL'],
      rootFiles: ['README.md', 'package.json', 'vitest.config.ts', '.github', 'src', 'supabase', 'index.html', 'tsconfig.json'],
      hasReadme: true,
      hasTests: true,
      hasCi: true,
      latestCommitSha: 'ce04a1b12345',
      recentCommitCount: 10,
      readmeExcerpt: 'Novara',
    });

    const bareFork = evaluateRepoDeterministic({
      repo: {
        id: 2,
        name: 'forked-starter',
        fullName: 'student/forked-starter',
        htmlUrl: 'https://github.com/student/forked-starter',
        description: '',
        language: 'JavaScript',
        stars: 0,
        forks: 0,
        openIssues: 0,
        topics: [],
        isFork: true,
        sizeKb: 12,
        defaultBranch: 'main',
        pushedAt: '2024-01-01T00:00:00Z',
        updatedAt: '2024-01-01T00:00:00Z',
      },
      languages: ['JavaScript'],
      rootFiles: ['index.js'],
      hasReadme: false,
      hasTests: false,
      hasCi: false,
      recentCommitCount: 1,
      readmeExcerpt: '',
    });

    expect(original.total).toBeGreaterThan(bareFork.total + 25);
    expect(original.pointsAwarded).toBeLessThanOrEqual(MAX_REPO_POINTS);
    expect(original.pointsAwarded).toBeGreaterThan(0);

    // Per-user quota isolates classmates on the same shared Wi-Fi
    const now = Date.now();
    for (let i = 0; i < JUDGE_HOURLY_LIMIT; i += 1) {
      expect(consumeJudgeQuota('u-wifi-student-a', now + i).allowed).toBe(true);
    }
    expect(consumeJudgeQuota('u-wifi-student-a', now + 100).allowed).toBe(false);
    expect(consumeJudgeQuota('u-wifi-student-b', now + 100).allowed).toBe(true);
  });
});
