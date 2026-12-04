import type { Profile, TaskPriority } from '../types';

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'N';
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase();
}

export function shortDate(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function dueLabel(value?: string) {
  if (!value) return 'No date';
  const date = new Date(value + 'T00:00:00');
  if (Number.isNaN(date.getTime())) return 'No date';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((date.getTime() - today.getTime()) / 86400000);
  if (diff < 0) return 'Overdue';
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return shortDate(value);
}

export const priorityRank: Record<TaskPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export function teamMembers(users: Profile[], profile: Profile) {
  if (users.some((user) => user.id === profile.id)) return users;
  return [...users, profile];
}
