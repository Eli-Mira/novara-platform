import type { SupabaseClient } from '@supabase/supabase-js';
import { loadDemo, saveDemo } from './demoStore';
import type { DemoState } from './demoStore';
import type { Comment, Task } from '../types';

/**
 * The single task data path used by the dashboard.
 *
 * Local mode keeps the demo blob as the store (so audit, notifications and the
 * rest of the workspace travel with the tasks). Supabase mode maps rows to the
 * domain type and persists only task/comment rows; audit and notification
 * entries remain in the demo blob until the other slices move too.
 */
export interface TaskRepository {
  listTasks(projectId?: string): Promise<Task[]>;
  saveTasks(next: DemoState): Promise<DemoState>;
  deleteTask(id: string, next: DemoState): Promise<DemoState>;
}

export interface TaskRow {
  id: string;
  project_id: string;
  title: string;
  description: string;
  status: Task['status'];
  priority: Task['priority'];
  assignee_id: string | null;
  created_by: string;
  due_date: string | null;
  tags: string[];
  recurrence: Task['recurrence'];
  evidence: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  assignee?: { full_name: string } | null;
}

export interface CommentRow {
  id: string;
  task_id: string;
  author_id: string;
  body: string;
  created_at: string;
  author?: { full_name: string } | null;
}

export function taskFromRow(row: TaskRow): Task {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    assigneeId: row.assignee_id ?? undefined,
    assigneeName: row.assignee?.full_name ?? undefined,
    dueDate: row.due_date ?? undefined,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    tags: row.tags ?? [],
    recurrence: row.recurrence,
    ...(row.evidence ? { evidence: row.evidence } : {}),
    ...(row.completed_at ? { completedAt: row.completed_at } : {}),
    comments: [],
  };
}

export function commentFromRow(row: CommentRow): Comment {
  return {
    id: row.id,
    taskId: row.task_id,
    authorId: row.author_id,
    authorName: row.author?.full_name ?? 'Teammate',
    body: row.body,
    createdAt: row.created_at,
  };
}

export function taskToRow(task: Task, teamId: string): Record<string, unknown> {
  return {
    id: task.id,
    project_id: task.projectId,
    team_id: teamId,
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    assignee_id: task.assigneeId ?? null,
    created_by: task.createdBy,
    due_date: task.dueDate ?? null,
    tags: task.tags,
    recurrence: task.recurrence,
    evidence: task.evidence ?? null,
    completed_at: task.completedAt ?? null,
    updated_at: task.updatedAt,
  };
}

class LocalTaskRepository implements TaskRepository {
  async listTasks(projectId?: string): Promise<Task[]> {
    const tasks = loadDemo().tasks;
    return projectId ? tasks.filter((task) => task.projectId === projectId) : tasks;
  }

  async saveTasks(next: DemoState): Promise<DemoState> {
    saveDemo(next);
    return next;
  }

  async deleteTask(id: string, next: DemoState): Promise<DemoState> {
    const saved: DemoState = { ...next, tasks: next.tasks.filter((task) => task.id !== id) };
    saveDemo(saved);
    return saved;
  }
}

export class SupabaseTaskRepository implements TaskRepository {
  private readonly client: SupabaseClient;
  private readonly userId: string;
  private teamId: string | null = null;
  private taskMeta = new Map<string, string>();
  private commentIds = new Map<string, Set<string>>();

  constructor(client: SupabaseClient, userId: string) {
    this.client = client;
    this.userId = userId;
  }

  async listTasks(projectId?: string): Promise<Task[]> {
    let query = this.client
      .from('tasks')
      .select('*, assignee:profiles(full_name)')
      .order('created_at', { ascending: false });
    if (projectId) query = query.eq('project_id', projectId);

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    const tasks = ((data ?? []) as TaskRow[]).map(taskFromRow);
    if (tasks.length === 0) return tasks;

    const ids = tasks.map((task) => task.id);
    const { data: commentData, error: commentError } = await this.client
      .from('task_comments')
      .select('id, task_id, author_id, body, created_at, author:profiles(full_name)')
      .in('task_id', ids)
      .order('created_at', { ascending: true });
    if (commentError) throw new Error(commentError.message);

    const commentsByTask = new Map<string, Comment[]>();
    for (const row of (commentData ?? []) as unknown as CommentRow[]) {
      const comment = commentFromRow(row);
      const list = commentsByTask.get(comment.taskId) ?? [];
      list.push(comment);
      commentsByTask.set(comment.taskId, list);
    }

    for (const task of tasks) {
      task.comments = commentsByTask.get(task.id) ?? [];
      this.taskMeta.set(task.id, task.updatedAt);
      this.commentIds.set(task.id, new Set(task.comments.map((comment) => comment.id)));
    }

    return tasks;
  }

  async saveTasks(next: DemoState): Promise<DemoState> {
    const changed = next.tasks.filter((task) => this.taskMeta.get(task.id) !== task.updatedAt);

    if (changed.length > 0) {
      const teamId = await this.ensureTeamId();
      const rows = changed.map((task) => taskToRow(task, teamId));
      const { data, error } = await this.client.from('tasks').upsert(rows, { onConflict: 'id' }).select('id, updated_at');
      if (error) throw new Error(error.message);

      const savedAt = new Map((data ?? []).map((row: { id: string; updated_at: string }) => [row.id, row.updated_at]));
      for (const task of changed) this.taskMeta.set(task.id, savedAt.get(task.id) ?? task.updatedAt);
    }

    const targets = new Set(changed.map((task) => task.id));
    for (const task of next.tasks) {
      if (!targets.has(task.id)) continue;
      await this.syncComments(task);
    }

    return next;
  }

  async deleteTask(id: string, next: DemoState): Promise<DemoState> {
    const { error } = await this.client.from('tasks').delete().eq('id', id);
    if (error) throw new Error(error.message);
    this.taskMeta.delete(id);
    this.commentIds.delete(id);
    return next;
  }

  private async syncComments(task: Task): Promise<void> {
    const known = this.commentIds.get(task.id);
    const added = known ? task.comments.filter((comment) => !known.has(comment.id)) : task.comments;
    const removedIds = known ? [...known].filter((id) => !task.comments.some((comment) => comment.id === id)) : [];

    if (removedIds.length > 0) {
      const { error } = await this.client.from('task_comments').delete().in('id', removedIds);
      if (error) throw new Error(error.message);
    }
    if (added.length > 0) {
      const rows = added.map((comment) => ({
        id: comment.id,
        task_id: task.id,
        author_id: comment.authorId,
        body: comment.body,
        created_at: comment.createdAt,
      }));
      const { error } = await this.client.from('task_comments').insert(rows);
      if (error) throw new Error(error.message);
    }

    this.commentIds.set(task.id, new Set(task.comments.map((comment) => comment.id)));
  }

  private async ensureTeamId(): Promise<string> {
    if (this.teamId) return this.teamId;
    const { data, error } = await this.client.from('profiles').select('team_id').eq('id', this.userId).single();
    if (error) throw new Error(error.message);
    const teamId = (data as { team_id: string | null } | null)?.team_id;
    if (!teamId) throw new Error('Your profile has no workspace team. Complete onboarding before creating tasks.');
    this.teamId = teamId;
    return teamId;
  }
}

export function createTaskRepository(options: {
  mode: 'demo' | 'supabase';
  supabase?: SupabaseClient;
  userId?: string;
}): TaskRepository {
  if (options.mode === 'supabase') {
    if (!options.supabase || !options.userId) {
      throw new Error('Supabase task repository requires a client and a user id.');
    }
    return new SupabaseTaskRepository(options.supabase, options.userId);
  }
  return new LocalTaskRepository();
}