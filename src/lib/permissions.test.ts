import { describe, expect, it } from 'vitest';
import { canAdjustScore, canApproveTask, canCreateTask, canEditTask, canManageSprint, canPostAnnouncement, canRemoveMember, canReviewSprint } from './permissions';
import type { Profile, Task } from '../types';

const member: Profile = { id: 'm1', email: 'm@novara.local', fullName: 'Member', role: 'member', onboarded: true, createdAt: '2026-01-01' };
const otherLead: Profile = { ...member, id: 'l1', role: 'lead' };
const admin: Profile = { ...member, id: 'a1', role: 'admin' };
const task = (overrides: Partial<Task> = {}): Task => ({
  id: 't1', projectId: 'p1', title: 'Draft', description: '', status: 'todo', priority: 'medium',
  createdBy: 'm1', assigneeId: 'm1', createdAt: '', updatedAt: '', tags: [], recurrence: 'none', comments: [], ...overrides,
} as Task);

describe('task policy', () => {
  it('lets a member create and edit their own work', () => {
    expect(canCreateTask(member, 'm1').allowed).toBe(true);
    expect(canEditTask(member, task()).allowed).toBe(true);
  });
  it('stops a member assigning work to someone else', () => {
    expect(canCreateTask(member, 'other').allowed).toBe(false);
  });
  it('lets a lead assign and edit across the team', () => {
    expect(canCreateTask(otherLead, 'm1').allowed).toBe(true);
    expect(canEditTask(otherLead, task()).allowed).toBe(true);
  });
  it('lets admins create recovery work and edit with a public reason', () => {
    expect(canCreateTask(admin, 'm1').allowed).toBe(true);
    expect(canEditTask(admin, task()).allowed).toBe(true);
  });
});

describe('review policy', () => {
  it('requires review status and a lead', () => {
    expect(canApproveTask(otherLead, task({ status: 'review' })).allowed).toBe(true);
    expect(canApproveTask(otherLead, task({ status: 'todo' })).allowed).toBe(false);
    expect(canApproveTask(member, task({ status: 'review' })).allowed).toBe(false);
    expect(canApproveTask(admin, task({ status: 'review' })).allowed).toBe(true);
    expect(canApproveTask(admin, task({ status: 'review', assigneeId: 'a1' })).allowed).toBe(false);
  });
  it('keeps sprint reviews with leads', () => {
    expect(canReviewSprint(otherLead).allowed).toBe(true);
    expect(canReviewSprint(member).allowed).toBe(false);
    expect(canReviewSprint(admin).allowed).toBe(true);
  });
});

describe('workspace policy', () => {
  it('restricts sprint setup, announcements, and score edits', () => {
    expect(canManageSprint(member).allowed).toBe(false);
    expect(canManageSprint(otherLead).allowed).toBe(true);
    expect(canManageSprint(admin).allowed).toBe(true);
    expect(canPostAnnouncement(member).allowed).toBe(false);
    expect(canPostAnnouncement(admin).allowed).toBe(true);
    expect(canAdjustScore(otherLead).allowed).toBe(false);
    expect(canAdjustScore(admin).allowed).toBe(true);
  });
  it('never allows automatic removal, even for admins', () => {
    expect(canRemoveMember(admin).allowed).toBe(false);
    expect(canRemoveMember(admin).reason).toMatch(/recovery plan/i);
  });
});
