import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadDemo, loadSampleDemo } from './demoStore';
import type { DemoState } from './demoStore';
import {
  commentFromRow,
  createTaskRepository,
  SupabaseTaskRepository,
  taskFromRow,
  taskToRow,
  type CommentRow,
  type TaskRow,
} from './taskRepository';
import type { Task } from '../types';

const storage = new Map<string, string>();
globalThis.localStorage = {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
  clear: () => storage.clear(),
  key: (index: number) => [...storage.keys()][index] ?? null,
  get length() {
    return storage.size;
  },
} as unknown as Storage;

const baseRow: TaskRow = {
  id: 't1',
  project_id: 'p-1',
  title: 'Ship the board',
  description: 'Make it feel finished',
  status: 'in_progress',
  priority: 'high',
  assignee_id: 'u1',
  created_by: 'u2',
  due_date: '2026-02-01',
  tags: ['design', 'ui'],
  recurrence: 'weekly',
  evidence: null,
  completed_at: null,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-02T00:00:00.000Z',
  assignee: { full_name: 'Mira' },
};

describe('task row mapping', () => {
  it('maps a row to a task without inventing optional fields', () => {
    const task = taskFromRow(baseRow);
    expect(task).toMatchObject({
      id: 't1',
      projectId: 'p-1',
      title: 'Ship the board',
      status: 'in_progress',
      priority: 'high',
      assigneeId: 'u1',
      assigneeName: 'Mira',
      dueDate: '2026-02-01',
      tags: ['design', 'ui'],
      recurrence: 'weekly',
      comments: [],
    });
    expect(task.evidence).toBeUndefined();
    expect(task.completedAt).toBeUndefined();
  });

  it('drops nulls and keeps optional values when present', () => {
    const task = taskFromRow({
      ...baseRow,
      assignee_id: null,
      assignee: null,
      due_date: null,
      evidence: 'Built and deployed',
      completed_at: '2026-01-03T00:00:00.000Z',
    });
    expect(task.assigneeId).toBeUndefined();
    expect(task.assigneeName).toBeUndefined();
    expect(task.dueDate).toBeUndefined();
    expect(task.evidence).toBe('Built and deployed');
    expect(task.completedAt).toBe('2026-01-03T00:00:00.000Z');
  });

  it('maps comments and falls back for a missing author name', () => {
    const row: CommentRow = {
      id: 'c1',
      task_id: 't1',
      author_id: 'u2',
      body: 'Looks good',
      created_at: '2026-01-03T00:00:00.000Z',
      author: { full_name: 'Lina' },
    };
    expect(commentFromRow(row)).toEqual({
      id: 'c1',
      taskId: 't1',
      authorId: 'u2',
      authorName: 'Lina',
      body: 'Looks good',
      createdAt: '2026-01-03T00:00:00.000Z',
    });
    expect(commentFromRow({ ...row, author: null }).authorName).toBe('Teammate');
  });

  it('serializes the public task shape to snake_case columns without touching audit fields', () => {
    const task = { ...taskFromRow(baseRow), comments: [] } as Task;
    const row = taskToRow(task, 'team-1');
    expect(row).toMatchObject({
      id: 't1',
      project_id: 'p-1',
      team_id: 'team-1',
      title: 'Ship the board',
      status: 'in_progress',
      priority: 'high',
      assignee_id: 'u1',
      due_date: '2026-02-01',
      tags: ['design', 'ui'],
      recurrence: 'weekly',
      evidence: null,
      completed_at: null,
      updated_at: '2026-01-02T00:00:00.000Z',
    });
    expect(row).not.toHaveProperty('created_at');
    expect(row).not.toHaveProperty('comments');
    expect(row).not.toHaveProperty('assignee_name');
  });
});

describe('local task repository', () => {
  beforeEach(() => {
    storage.clear();
    loadSampleDemo();
  });

  it('round-trips task mutations through the demo blob without touching audit or notifications', async () => {
    const before = loadDemo();
    const target = before.tasks[0];
    const next: DemoState = {
      ...before,
      tasks: before.tasks.map((task) =>
        task.id === target.id ? { ...task, title: 'Renamed through the seam', updatedAt: '2026-03-01T00:00:00.000Z' } : task,
      ),
    };
    const repo = createTaskRepository({ mode: 'demo' });

    await repo.saveTasks(next);
    const stored = loadDemo();
    expect(stored.tasks.find((task) => task.id === target.id)?.title).toBe('Renamed through the seam');
    expect(stored.audit).toEqual(before.audit);
    expect(stored.notifications).toEqual(before.notifications);
  });

  it('filters listTasks by project and removes a task locally', async () => {
    const before = loadDemo();
    const repo = createTaskRepository({ mode: 'demo' });
    const projectId = before.tasks[0].projectId;
    const filtered = await repo.listTasks(projectId);

    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((task) => task.projectId === projectId)).toBe(true);
    expect((await repo.listTasks()).length).toBe(before.tasks.length);

    const without = { ...before, tasks: before.tasks.filter((task) => task.id !== before.tasks[0].id) };
    const result = await repo.deleteTask(before.tasks[0].id, without);
    expect(result.tasks.some((task) => task.id === before.tasks[0].id)).toBe(false);
    expect(loadDemo().tasks.some((task) => task.id === before.tasks[0].id)).toBe(false);
  });
});

class FakeSupabase {
  tasks: any[] = [];
  comments: any[] = [];
  upserts = 0;
  private table = '';
  private upserted: any[] | null = null;

  from(table: string) {
    this.table = table;
    const query: any = {
      select: () => query,
      order: () => query,
      eq: () => query,
      in: (column: string, values: string[]) => {
        if (column === 'task_id') this.comments = this.comments.filter((comment) => values.includes(comment.task_id));
        return query;
      },
      delete: () => query,
      insert: (rows: any[]) => {
        this.comments.push(...rows);
        return Promise.resolve({ data: rows, error: null });
      },
      upsert: (rows: any[]) => {
        this.upserts += 1;
        for (const row of rows) {
          const index = this.tasks.findIndex((task) => task.id === row.id);
          if (index >= 0) this.tasks[index] = row;
          else this.tasks.push(row);
        }
        this.upserted = rows;
        return query;
      },
      single: () => Promise.resolve({ data: { team_id: 'team-1' }, error: null }),
      then: (resolve: (value: unknown) => unknown, reject: (reason?: unknown) => unknown) => {
        const data = this.upserted
          ? this.upserted.map((row) => ({ id: row.id, updated_at: row.updated_at }))
          : this.table === 'tasks'
            ? this.tasks
            : this.comments;
        this.upserted = null;
        return Promise.resolve({ data, error: null }).then(resolve, reject);
      },
    };
    return query;
  }
}

describe('supabase task repository', () => {
  it('loads tasks with authors and comments, then persists changed rows and new comments', async () => {
    const fake = new FakeSupabase();
    fake.tasks.push({
      id: 't1',
      project_id: 'p-1',
      title: 'Old title',
      description: '',
      status: 'todo',
      priority: 'low',
      assignee_id: null,
      created_by: 'u2',
      due_date: null,
      tags: [],
      recurrence: 'none',
      evidence: null,
      completed_at: null,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
      assignee: { full_name: 'Mira' },
    });

    const repo = new SupabaseTaskRepository(fake as unknown as SupabaseClient, 'u1');
    const loaded = await repo.listTasks();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].assigneeName).toBe('Mira');
    expect(loaded[0].comments).toEqual([]);

    const next: DemoState = {
      ...loadDemo(),
      tasks: loaded.map((task) => ({
        ...task,
        title: 'New title',
        updatedAt: '2026-02-01T00:00:00.000Z',
        comments: [
          {
            id: 'c2',
            taskId: 't1',
            authorId: 'u3',
            authorName: 'Sam',
            body: 'Hello',
            createdAt: '2026-02-01T00:00:00.000Z',
          },
        ],
      })),
    };

    await repo.saveTasks(next);
    expect(fake.upserts).toBe(1);
    expect(fake.tasks[0].title).toBe('New title');
    expect(fake.tasks[0].team_id).toBe('team-1');
    expect(fake.comments.map((comment) => comment.id)).toContain('c2');
    expect(fake.comments[0].task_id).toBe('t1');

    await repo.saveTasks(next);
    expect(fake.upserts).toBe(1);
    expect(fake.comments).toHaveLength(1);
  });
});