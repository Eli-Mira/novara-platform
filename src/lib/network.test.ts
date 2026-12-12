import { describe, expect, it } from 'vitest';
import { emptyWorkspace, sampleShowcase } from './demoStore';
import { ALL_COPY_KEYS, translate } from './i18n';
import { canAdjustScore, canManageSprint, canPostAnnouncement, canReviewSprint } from './permissions';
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
});
