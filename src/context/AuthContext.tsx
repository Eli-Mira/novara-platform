import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase, supabaseConfigured } from '../lib/supabase';
import { loadDemo, saveDemo, uid } from '../lib/demoStore';
import type { Profile, Role } from '../types';

const PROFILE_KEY = 'novara_profile_v1';

type AuthMode = 'demo' | 'supabase';

export interface AuthResult {
  error: string | null;
  notice?: string;
}

interface AuthValue {
  mode: AuthMode;
  loading: boolean;
  profile: Profile | null;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (input: { email: string; password: string; fullName: string }) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  updateProfile: (patch: Partial<Profile>) => Promise<AuthResult>;
}

const AuthContext = createContext<AuthValue | null>(null);

function mapRow(row: Record<string, unknown>, user?: User): Profile {
  return {
    id: String(row.id ?? user?.id ?? ''),
    email: String(row.email ?? user?.email ?? ''),
    fullName: String(row.full_name ?? row.fullName ?? user?.user_metadata?.full_name ?? 'Student'),
    role: (row.role as Role) ?? 'member',
    team: row.team ? String(row.team) : undefined,
    avatarUrl: row.avatar_url ? String(row.avatar_url) : undefined,
    onboarded: Boolean(row.onboarded),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    major: row.major ? String(row.major) : undefined,
    headline: row.headline ? String(row.headline) : undefined,
    skills: Array.isArray(row.skills) ? (row.skills as string[]) : undefined,
    goals: row.goals ? String(row.goals) : undefined,
  };
}

function readCachedProfile(): Profile | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    return raw ? (JSON.parse(raw) as Profile) : null;
  } catch {
    return null;
  }
}

function cacheProfile(profile: Profile | null) {
  if (!profile) {
    localStorage.removeItem(PROFILE_KEY);
    return;
  }
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

async function loadSupabaseProfile(user: User): Promise<Profile> {
  const client = supabase;
  if (!client) throw new Error('Supabase is not configured.');

  const { data, error } = await client
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (!error && data) {
    const mapped = mapRow(data as Record<string, unknown>, user);
    cacheProfile(mapped);
    return mapped;
  }

  const draft = {
    id: user.id,
    email: user.email ?? '',
    full_name: String(user.user_metadata?.full_name ?? 'Student'),
    role: 'member',
    team: '',
    onboarded: false,
  };

  const { data: created } = await client
    .from('profiles')
    .insert(draft)
    .select()
    .single();

  if (created) {
    const mapped = mapRow(created as Record<string, unknown>, user);
    cacheProfile(mapped);
    return mapped;
  }

  const cached = readCachedProfile();
  if (cached && cached.id === user.id) return cached;

  const fallback: Profile = {
    id: user.id,
    email: user.email ?? '',
    fullName: String(user.user_metadata?.full_name ?? 'Student'),
    role: 'member',
    onboarded: false,
    createdAt: new Date().toISOString(),
  };
  cacheProfile(fallback);
  return fallback;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const mode: AuthMode = supabaseConfigured ? 'supabase' : 'demo';
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    let active = true;

    if (mode === 'demo') {
      const state = loadDemo();
      setProfile(state.currentUser);
      setLoading(false);
      return;
    }

    const client = supabase;
    if (!client) {
      setLoading(false);
      return;
    }

    client.auth.getSession().then(({ data }) => {
      const user = data.session?.user;
      if (!user) {
        if (active) setLoading(false);
        return;
      }
      loadSupabaseProfile(user)
        .then((next) => {
          if (active) setProfile(next);
        })
        .catch(() => {
          if (active) setProfile(readCachedProfile());
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    });

    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      if (!user) {
        setProfile(null);
        cacheProfile(null);
        return;
      }
      loadSupabaseProfile(user)
        .then((next) => {
          if (active) setProfile(next);
        })
        .catch(() => undefined);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [mode]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      const cleanEmail = email.trim().toLowerCase();

      if (mode === 'demo') {
        const state = loadDemo();
        const existing = state.users.find((user) => user.email.toLowerCase() === cleanEmail);
        if (!existing) {
          return { error: 'No account found for that email. Create one first.' };
        }
        if (password.length < 6) {
          return { error: 'Use at least 6 characters for the demo password.' };
        }
        const next = { ...state, currentUser: existing };
        saveDemo(next);
        setProfile(existing);
        return { error: null };
      }

      const client = supabase;
      if (!client) return { error: 'Supabase is not configured.' };
      const { error } = await client.auth.signInWithPassword({ email: cleanEmail, password });
      if (error) return { error: error.message };
      return { error: null };
    },
    [mode],
  );

  const signUp = useCallback(
    async (input: { email: string; password: string; fullName: string }): Promise<AuthResult> => {
      const cleanEmail = input.email.trim().toLowerCase();
      const fullName = input.fullName.trim() || 'Student';

      if (mode === 'demo') {
        const state = loadDemo();
        if (state.users.some((user) => user.email.toLowerCase() === cleanEmail)) {
          return { error: 'That email already has a demo account. Sign in instead.' };
        }
        if (input.password.length < 6) {
          return { error: 'Use at least 6 characters for the demo password.' };
        }
        const created: Profile = {
          id: uid('u'),
          email: cleanEmail,
          fullName,
          role: 'member',
          onboarded: false,
          createdAt: new Date().toISOString(),
        };
        const next = { ...state, users: [...state.users, created], currentUser: created };
        saveDemo(next);
        setProfile(created);
        return { error: null };
      }

      const client = supabase;
      if (!client) return { error: 'Supabase is not configured.' };
      const { data, error } = await client.auth.signUp({
        email: cleanEmail,
        password: input.password,
        options: { data: { full_name: fullName } },
      });
      if (error) return { error: error.message };

      if (!data.session) {
        return {
          error: null,
          notice: 'Account created. Check your email to confirm it, then sign in.',
        };
      }
      return { error: null };
    },
    [mode],
  );

  const signOut = useCallback(async () => {
    if (mode === 'demo') {
      const state = loadDemo();
      saveDemo({ ...state, currentUser: null });
      setProfile(null);
      return;
    }
    await supabase?.auth.signOut();
    setProfile(null);
    cacheProfile(null);
  }, [mode]);

  const updateProfile = useCallback(
    async (patch: Partial<Profile>): Promise<AuthResult> => {
      if (!profile) return { error: 'You need to be signed in.' };

      if (mode === 'demo') {
        const state = loadDemo();
        const updated: Profile = { ...profile, ...patch };
        const next = {
          ...state,
          currentUser: updated,
          users: state.users.map((user) => (user.id === updated.id ? updated : user)),
        };
        saveDemo(next);
        setProfile(updated);
        return { error: null };
      }

      const client = supabase;
      if (!client) return { error: 'Supabase is not configured.' };
      const row: Record<string, unknown> = {};
      if (patch.fullName !== undefined) row.full_name = patch.fullName;
      if (patch.role !== undefined) row.role = patch.role;
      if (patch.team !== undefined) row.team = patch.team;
      if (patch.onboarded !== undefined) row.onboarded = patch.onboarded;
    if (patch.major !== undefined) row.major = patch.major;
    if (patch.headline !== undefined) row.headline = patch.headline;
    if (patch.skills !== undefined) row.skills = patch.skills;
    if (patch.goals !== undefined) row.goals = patch.goals;

      const { error } = await client.from('profiles').update(row).eq('id', profile.id);
      const updated = { ...profile, ...patch };
      cacheProfile(updated);
      setProfile(updated);
      return { error: error ? error.message : null };
    },
    [mode, profile],
  );

  const value = useMemo<AuthValue>(
    () => ({ mode, loading, profile, signIn, signUp, signOut, updateProfile }),
    [mode, loading, profile, signIn, signUp, signOut, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider.');
  return ctx;
}
