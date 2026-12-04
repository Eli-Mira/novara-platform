import { useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { initials } from '../lib/ui';
import GitHubLink from '../components/GitHubLink';
import type { Role } from '../types';

const teams = ['Product', 'Engineering', 'Design', 'Research', 'Operations'];
const majors = ['Computer Science', 'Data Science', 'Design', 'Business', 'Engineering', 'Medicine', 'Law', 'Humanities', 'Other'];

function Onboarding() {
  const { profile, updateProfile, signOut } = useAuth();
  const [step, setStep] = useState(1);
  const [name, setName] = useState(profile?.fullName ?? '');
  const [team, setTeam] = useState(profile?.team ?? 'Product');
  const [major, setMajor] = useState(profile?.major ?? 'Computer Science');
  const [role, setRole] = useState<Role>(profile?.role === 'lead' ? 'lead' : 'member');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!profile) return null;

  async function finish() {
    if (!name.trim() || name.trim().length < 2) {
      setError('Tell us your name so teammates can find you.');
      setStep(1);
      return;
    }
    setBusy(true);
    setError(null);
    const result = await updateProfile({
      fullName: name.trim(),
      team,
      major,
      role,
      onboarded: true,
    });
    setBusy(false);
    if (result.error) setError(result.error);
  }

  return (
    <div className="onboard-shell">
      <div className="onboard-card">
        <div className="row between" style={{ marginBottom: 18 }}>
          <span className="tiny muted">Novara setup</span>
          <button className="btn ghost small" type="button" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
        <div className="steps" aria-hidden="true">
          <span className={step >= 1 ? 'active' : ''} />
          <span className={step >= 2 ? 'active' : ''} />
          <span className={step >= 3 ? 'active' : ''} />
        </div>

        {step === 1 && (
          <>
            <h1>First, the name.</h1>
            <p className="lede">This is how your team will see you across tasks, reviews, and the idea board.</p>
            {error && <div className="alert" role="alert">{error}</div>}
            <div className="field">
              <label htmlFor="fullName">Full name</label>
              <input
                id="fullName"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Alex Hassan"
                autoFocus
              />
            </div>
            <div className="onboard-actions">
              <span className="hint">Step 1 of 3</span>
              <button className="btn" type="button" onClick={() => (name.trim() ? setStep(2) : setError('Add your name to continue.'))}>
                Continue
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h1>Where do you work?</h1>
            <p className="lede">Teams keep the task board focused. Pick the closest fit; you can change it later.</p>
            <div className="field">
              <label htmlFor="team">Team</label>
              <select id="team" value={team} onChange={(event) => setTeam(event.target.value)}>
                {teams.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>
 <div className="field">
 <label htmlFor="major">Major</label>
 <select id="major" value={major} onChange={(event) => setMajor(event.target.value)}>
 {majors.map((item) => (
 <option key={item} value={item}>{item}</option>
 ))}
 </select>
 <span className="hint">Used for idea matching and templates, never for ranking people.</span>
 </div>
            <div className="onboard-actions">
              <button className="btn ghost" type="button" onClick={() => setStep(1)}>Back</button>
              <button className="btn" type="button" onClick={() => setStep(3)}>Continue</button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h1>How will you help?</h1>
            <p className="lede">Members build and ship. Leads review work, run the sprint, and support the team. Admins are assigned separately.</p>
            {error && <div className="alert">{error}</div>}
            <div className="choice-row">
              <button
                type="button"
                className={'choice' + (role === 'member' ? ' selected' : '')}
                onClick={() => setRole('member')}
              >
                <strong>Member</strong>
                <span>Own tasks, vote on ideas, ship work.</span>
              </button>
 <button
 type="button"
 className={'choice' + (role === 'lead' ? ' selected' : '')}
 onClick={() => setRole('lead')}
 >
 <strong>Lead</strong>
 <span>Review work, run the sprint, and unblock the team.</span>
 </button>
            </div>
            <div className="onboard-actions">
              <button className="btn ghost" type="button" onClick={() => setStep(2)}>Back</button>
              <button className="btn gold" type="button" onClick={() => void finish()} disabled={busy}>
                {busy ? 'Setting up...' : 'Enter Novara'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function Auth() {
  const { profile, signIn, signUp, mode } = useAuth();
  const [view, setView] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (profile && !profile.onboarded) return <Onboarding />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);

    if (!email.trim() || !password) {
      setError('Email and password are required.');
      setBusy(false);
      return;
    }
    if (view === 'signup' && !fullName.trim()) {
      setError('Add your name so teammates know who you are.');
      setBusy(false);
      return;
    }
    if (password.length < 6) {
      setError('Use at least 6 characters for your password.');
      setBusy(false);
      return;
    }

    const result = view === 'signin'
      ? await signIn(email, password)
      : await signUp({ email, password, fullName });

    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (result.notice) {
      setNotice(result.notice);
      setView('signin');
    }
  }

  function useDemo() {
    setView('signin');
    setEmail('admin@novara.local');
    setPassword('novara-demo');
    setError(null);
    setNotice('Demo credentials filled. Choose Sign in to open the seeded admin board.');
  }

  return (
    <div className="auth-shell">
      <aside className="auth-brand">
        <div className="brand-mark">
          <span className="brand-dot">N</span>
          <span>Novara / Student OS</span>
        </div>
        <div className="auth-headline">
          <h1>Turn scattered work into <em>shipped</em> work.</h1>
          <p>One shared board for tasks, reviews, and the ideas worth building next. Built for student teams that move fast.</p>
          <ul className="auth-points">
            <li>Role-aware task flow from idea to done</li>
            <li>Voting that surfaces the strongest idea</li>
            <li>Supabase auth with a local demo fallback</li>
          </ul>
        </div>
        <div className="auth-foot">
          {mode === 'demo' ? 'Demo mode / local persistence' : 'Supabase connected / secure sessions'}
        </div>
      </aside>

      <main className="auth-panel">
        <div className="auth-card">
          <span className="tiny gold">{view === 'signin' ? 'Welcome back' : 'Create your workspace'}</span>
          <h2>{view === 'signin' ? 'Sign in to Novara.' : 'Start with a name.'}</h2>
          <p className="lede">
            {view === 'signin'
              ? 'Pick up where your team left off.'
              : 'A profile, a team, and a board in under a minute.'}
          </p>

          {error && <div className="alert">{error}</div>}
          {notice && <div className="alert ok" role="status">{notice}</div>}

          <form onSubmit={(event) => void submit(event)}>
            {view === 'signup' && (
              <div className="field">
                <label htmlFor="signup-name">Full name</label>
                <input
                  id="signup-name"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder="Alex Hassan"
                  autoComplete="name"
                />
              </div>
            )}
            <div className="field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@university.edu"
                autoComplete="email"
              />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 6 characters"
                autoComplete={view === 'signin' ? 'current-password' : 'new-password'}
              />
            </div>
            <button className="btn block" type="submit" disabled={busy}>
              {busy ? 'Working...' : view === 'signin' ? 'Sign in' : 'Create account'}
            </button>
          </form>

          <p className="switch">
            {view === 'signin' ? 'New to Novara? ' : 'Already have an account? '}
            <button
              type="button"
              onClick={() => {
                setView(view === 'signin' ? 'signup' : 'signin');
                setError(null);
                setNotice(null);
              }}
            >
              {view === 'signin' ? 'Create an account' : 'Sign in'}
            </button>
          </p>

          {mode === 'demo' && (
            <button className="btn ghost block" type="button" onClick={useDemo} style={{ marginTop: 14 }}>
              Fill demo admin credentials
            </button>
          )}

          <div className="auth-meta">
            <span className="hint">{mode === 'supabase' ? 'Connected to Supabase' : 'No backend needed for the demo'}</span>
            <GitHubLink showLabel />
          </div>
        </div>
      </main>
    </div>
  );
}
