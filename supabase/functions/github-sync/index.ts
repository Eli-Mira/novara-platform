/**
 * Novara GitHub Repo Auto-Sync Webhook (Supabase Edge Function)
 * Verifies X-Hub-Signature-256 (HMAC-SHA256) and updates connected repositories
 * in public.github_repo_submissions whenever the student pushes new commits.
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const GITHUB_WEBHOOK_SECRET = Deno.env.get('GITHUB_WEBHOOK_SECRET') ?? '';

async function verifySignature(secret: string, body: string, signatureHeader: string | null): Promise<boolean> {
  if (!secret || !signatureHeader || !signatureHeader.startsWith('sha256=')) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  const expected =
    'sha256=' +
    Array.from(new Uint8Array(sig))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  if (expected.length !== signatureHeader.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) {
    diff |= expected.charCodeAt(i) ^ signatureHeader.charCodeAt(i);
  }
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const rawBody = await req.text();
  const sigHeader = req.headers.get('x-hub-signature-256');
  const event = req.headers.get('x-github-event') ?? '';
  if (event !== 'push' && event !== 'repository') {
    return new Response(JSON.stringify({ ignored: event }), { status: 200 });
  }

  let payload: {
    after?: string;
    repository?: {
      full_name?: string;
      description?: string | null;
      homepage?: string | null;
      language?: string | null;
      stargazers_count?: number;
      forks_count?: number;
      pushed_at?: string | number;
    };
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response('Malformed JSON payload', { status: 400 });
  }

  const repo = payload.repository;
  if (!repo?.full_name) return new Response('Missing repository payload', { status: 400 });

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  // Verify against per-owner webhook secret (prevents cross-user repo tampering);
  // falls back to Novara GitHub App secret only for official GitHub App installations.
  const { data: subRow } = await admin
    .from('github_repo_submissions')
    .select('id, owner_id')
    .eq('repo_full_name', repo.full_name)
    .maybeSingle();

  if (!subRow) return new Response('Repository not tracked', { status: 404 });

  const { data: secretRow } = await admin
    .from('github_webhook_secrets')
    .select('secret')
    .eq('owner_id', subRow.owner_id)
    .maybeSingle();

  const isAppHook = req.headers.get('x-github-hook-installation-target-type') === 'integration';
  const expectedSecret = secretRow?.secret ?? (isAppHook ? GITHUB_WEBHOOK_SECRET : '');
  const valid = await verifySignature(expectedSecret, rawBody, sigHeader);
  if (!valid) return new Response('Invalid webhook signature', { status: 401 });

  let safeHome: string | null = null;
  if (repo.homepage) {
    try {
      const u = new URL(repo.homepage.trim());
      if (u.protocol === 'https:' || u.protocol === 'http:') safeHome = u.toString();
    } catch {
      safeHome = null;
    }
  }

  const pushedIso =
    typeof repo.pushed_at === 'number'
      ? new Date(repo.pushed_at * 1000).toISOString()
      : repo.pushed_at ?? new Date().toISOString();

  const { error } = await admin
    .from('github_repo_submissions')
    .update({
      description: String(repo.description ?? '').replace(/[<>]/g, '').slice(0, 500),
      homepage: safeHome,
      language: String(repo.language ?? 'Multi').slice(0, 40),
      stars: Math.max(0, Number(repo.stargazers_count ?? 0)),
      forks: Math.max(0, Number(repo.forks_count ?? 0)),
      pushed_at: pushedIso,
      last_synced_at: new Date().toISOString(),
      ...(payload.after ? { latest_commit_sha: String(payload.after).slice(0, 12), has_pending_update: true } : {}),
    })
    .eq('id', subRow.id);

  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  return new Response(JSON.stringify({ synced: repo.full_name }), { status: 200 });
});
