import type { Profile, Role, Task } from '../types';

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Admin',
  lead: 'Lead',
  member: 'Member',
};

export interface PermissionResult {
  allowed: boolean;
  reason: string;
}

const allow = (reason: string): PermissionResult => ({ allowed: true, reason });
const deny = (reason: string): PermissionResult => ({ allowed: false, reason });

/** Server-side policies must mirror these rules. UI hiding is never authorization. */
export function canCreateTask(actor: Profile, assigneeId?: string): PermissionResult {
  if (actor.role === 'admin') return allow('Admins can create support and recovery work when a student needs help.');
  if (!assigneeId || assigneeId === actor.id) return allow('Create work for yourself.');
  if (actor.role === 'lead') return allow('Leads can assign work to teammates.');
  return deny('Members create tasks for themselves. Ask a lead to assign team work.');
}

export function canEditTask(actor: Profile, task: Task): PermissionResult {
  if (actor.role === 'admin') return allow('Admins can edit with a public reason; every change is audited.');
  if (actor.role === 'lead') return allow('Leads can edit the board.');
  if (task.createdBy === actor.id || task.assigneeId === actor.id) return allow('You own this task.');
  return deny('Only the creator, assignee, or a lead can edit this task.');
}

export function canApproveTask(actor: Profile, task: Task): PermissionResult {
  if (task.status !== 'review') return deny('Only submissions in review can be approved.');
  if (task.assigneeId === actor.id) return deny('Ask another lead or admin to review your own work.');
  if (actor.role === 'admin' || actor.role === 'lead') return allow('Leads and admins review the evidence and publish the outcome.');
  return deny('A lead reviews work before points are awarded.');
}

export function canReviewSprint(actor: Profile): PermissionResult {
  if (actor.role === 'admin' || actor.role === 'lead') return allow('Leads and admins publish sprint reviews with the rubric attached.');
  return deny('Members can submit, not publish reviews.');
}

export function canManageSprint(actor: Profile): PermissionResult {
  return actor.role === 'lead' || actor.role === 'admin'
    ? allow('Leads and admins schedule and run micro-hackathons.')
    : deny('Only a lead or admin can schedule or run a sprint.');
}

export function canPostAnnouncement(actor: Profile): PermissionResult {
  return actor.role === 'lead' || actor.role === 'admin'
    ? allow('Leads and admins can post workspace announcements.')
    : deny('Members can comment and send kudos instead.');
}

export function canAdjustScore(actor: Profile): PermissionResult {
  return actor.role === 'admin'
    ? allow('Admins make audited adjustments with a written reason.')
    : deny('Score adjustments are an audited admin action.');
}

export function canRemoveMember(_actor: Profile): PermissionResult {
  return deny('No score or absence removes a student. Escalate to a recovery plan and admin review.');
}

export function canViewAdmin(actor: Profile): PermissionResult {
  return actor.role === 'admin' ? allow('Admins see platform health.') : deny('Admin reporting is restricted.');
}

export function visibleNavFor(actor: Profile, nav: { id: string; adminOnly?: boolean }[]) {
  return nav.filter((item) => !item.adminOnly || actor.role === 'admin');
}
