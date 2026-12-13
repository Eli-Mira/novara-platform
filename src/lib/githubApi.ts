import type { GitHubRepo } from '../types';
import { validGitHubHandle } from './validation';

const GH_API = 'https://api.github.com';

interface RawGitHubRepo {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  homepage?: string | null;
  description?: string | null;
  language?: string | null;
  stargazers_count?: number;
  forks_count?: number;
  open_issues_count?: number;
  topics?: string[];
  fork?: boolean;
  size?: number;
  default_branch?: string;
  pushed_at?: string;
  updated_at?: string;
  private?: boolean;
}

export interface RepoInspection {
  repo: GitHubRepo;
  languages: string[];
  rootFiles: string[];
  hasReadme: boolean;
  hasTests: boolean;
  hasCi: boolean;
  latestCommitSha?: string;
  recentCommitCount: number;
  readmeExcerpt: string;
}

const MAX_CACHE_ENTRIES = 20;
const CACHE_TTL_MS = 120_000;
const repoCache = new Map<string, { etag?: string; fetchedAt: number; repos: GitHubRepo[] }>();

function pruneRepoCache(now = Date.now()) {
  for (const [k, v] of repoCache) {
    if (now - v.fetchedAt > CACHE_TTL_MS * 5) repoCache.delete(k);
  }
  while (repoCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = repoCache.keys().next().value;
    if (!oldestKey) break;
    repoCache.delete(oldestKey);
  }
}

function safeHttpsUrl(value?: string | null): string | undefined {
  if (!value) return undefined;
  try {
    const trimmed = value.trim();
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : 'https://' + trimmed;
    const parsed = new URL(withProto);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
}

function mapRepo(raw: RawGitHubRepo): GitHubRepo {
  return {
    id: Number(raw.id),
    name: String(raw.name ?? ''),
    fullName: String(raw.full_name ?? ''),
    htmlUrl: String(raw.html_url ?? ''),
    homepage: safeHttpsUrl(raw.homepage),
    description: String(raw.description ?? '').trim(),
    language: String(raw.language ?? 'Multi'),
    stars: Number(raw.stargazers_count ?? 0),
    forks: Number(raw.forks_count ?? 0),
    openIssues: Number(raw.open_issues_count ?? 0),
    topics: Array.isArray(raw.topics) ? raw.topics.slice(0, 6).map(String) : [],
    isFork: Boolean(raw.fork),
    sizeKb: Number(raw.size ?? 0),
    defaultBranch: String(raw.default_branch ?? 'main'),
    pushedAt: String(raw.pushed_at ?? raw.updated_at ?? new Date().toISOString()),
    updatedAt: String(raw.updated_at ?? raw.pushed_at ?? new Date().toISOString()),
  };
}

export function validRepoFullName(fullName: string): boolean {
  const parts = fullName.trim().split('/');
  if (parts.length !== 2) return false;
  return validGitHubHandle(parts[0]) && /^[a-zA-Z0-9._-]{1,100}$/.test(parts[1]);
}

/**
 * Fetch public repositories for a connected GitHub handle using conditional ETag
 * caching to stay comfortably inside GitHub's public REST API rate budget.
 */
export async function fetchUserRepos(
  handle: string,
  options?: { force?: boolean },
): Promise<{ repos: GitHubRepo[]; fromCache: boolean; error: string | null }> {
  const clean = handle.trim().replace(/^@/, '');
  if (!validGitHubHandle(clean)) {
    return { repos: [], fromCache: false, error: 'Invalid GitHub username.' };
  }

  const key = clean.toLowerCase();
  const cached = repoCache.get(key);
  if (!options?.force && cached && Date.now() - cached.fetchedAt < 120_000) {
    return { repos: cached.repos, fromCache: true, error: null };
  }

  const headers: Record<string, string> = { Accept: 'application/vnd.github+json' };
  if (cached?.etag) headers['If-None-Match'] = cached.etag;

  try {
    const res = await fetch(
      `${GH_API}/users/${encodeURIComponent(clean)}/repos?sort=pushed&per_page=12&type=owner`,
      { headers },
    );

    if (res.status === 304 && cached) {
      cached.fetchedAt = Date.now();
      return { repos: cached.repos, fromCache: true, error: null };
    }
    if (res.status === 404) {
      return { repos: [], fromCache: false, error: `GitHub user @${clean} was not found.` };
    }
    if (res.status === 403) {
      return {
        repos: cached?.repos ?? [],
        fromCache: Boolean(cached),
        error: 'GitHub public API rate limit reached for this network. Try syncing again in a few minutes.',
      };
    }
    if (!res.ok) {
      return { repos: cached?.repos ?? [], fromCache: Boolean(cached), error: `GitHub returned HTTP ${res.status}.` };
    }

    const rawList = (await res.json()) as RawGitHubRepo[];
    const repos = rawList.filter((item) => !item.private).map(mapRepo);
    pruneRepoCache();
    repoCache.set(key, {
      etag: res.headers.get('etag') ?? undefined,
      fetchedAt: Date.now(),
      repos,
    });
    return { repos, fromCache: false, error: null };
  } catch {
    return {
      repos: cached?.repos ?? [],
      fromCache: Boolean(cached),
      error: 'Could not reach GitHub API right now. Showing last synced snapshot if available.',
    };
  }
}

/**
 * Inspect a single public GitHub repository for live sync & automated judging:
 * metadata, languages, root structure (README/tests/CI), and latest commit SHA.
 */
export async function fetchRepoInspection(fullName: string): Promise<{ data: RepoInspection | null; error: string | null }> {
  const clean = fullName.trim();
  if (!validRepoFullName(clean)) {
    return { data: null, error: 'Repository must be in owner/repo format.' };
  }
  const [owner, repoName] = clean.split('/');
  const base = `${GH_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`;
  const headers = { Accept: 'application/vnd.github+json' };

  try {
    const repoRes = await fetch(base, { headers });
    if (repoRes.status === 404) return { data: null, error: `Repository ${clean} is private or not found.` };
    if (repoRes.status === 403) return { data: null, error: 'GitHub API rate limit reached. Try again shortly.' };
    if (!repoRes.ok) return { data: null, error: `GitHub returned HTTP ${repoRes.status}.` };

    const repo = mapRepo((await repoRes.json()) as RawGitHubRepo);

    const [langRes, contentsRes, commitsRes] = await Promise.allSettled([
      fetch(`${base}/languages`, { headers }),
      fetch(`${base}/contents`, { headers }),
      fetch(`${base}/commits?per_page=10`, { headers }),
    ]);

    let languages: string[] = repo.language && repo.language !== 'Multi' ? [repo.language] : [];
    if (langRes.status === 'fulfilled' && langRes.value.ok) {
      const langJson = (await langRes.value.json()) as Record<string, number>;
      const keys = Object.keys(langJson);
      if (keys.length > 0) languages = keys.slice(0, 6);
    }

    let rootFiles: string[] = [];
    if (contentsRes.status === 'fulfilled' && contentsRes.value.ok) {
      const entries = (await contentsRes.value.json()) as { name?: string }[];
      if (Array.isArray(entries)) {
        rootFiles = entries.map((entry) => String(entry.name ?? '')).filter(Boolean).slice(0, 40);
      }
    }

    let latestCommitSha: string | undefined;
    let recentCommitCount = 0;
    if (commitsRes.status === 'fulfilled' && commitsRes.value.ok) {
      const commits = (await commitsRes.value.json()) as { sha?: string }[];
      if (Array.isArray(commits)) {
        recentCommitCount = commits.length;
        latestCommitSha = commits[0]?.sha ? String(commits[0].sha).slice(0, 12) : undefined;
      }
    }

    const lower = rootFiles.map((f) => f.toLowerCase());
    const hasReadme = lower.some((f) => f.startsWith('readme'));
    const hasTests = lower.some((f) => f.includes('test') || f.includes('spec') || f === 'vitest.config.ts' || f === 'jest.config.js' || f === 'pytest.ini');
    const hasCi = lower.includes('.github') || lower.includes('dockerfile') || lower.includes('docker-compose.yml');

    return {
      data: {
        repo,
        languages,
        rootFiles,
        hasReadme,
        hasTests,
        hasCi,
        latestCommitSha,
        recentCommitCount,
        readmeExcerpt: repo.description,
      },
      error: null,
    };
  } catch {
    return { data: null, error: 'Network error while inspecting repository on GitHub.' };
  }
}
