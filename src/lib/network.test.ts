import { describe, expect, it } from 'vitest';
import { emptyWorkspace, sampleShowcase } from './demoStore';
import {
  validateIdeaApplication,
  validateSupportCase,
  validGitHubHandle,
  validGitHubUrl,
} from './validation';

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
});
