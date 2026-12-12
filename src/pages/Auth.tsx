import { useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { loadDemo, loadSampleDemo, resetDemo } from '../lib/demoStore';
import { standingsFor } from '../lib/score';
import { initials } from '../lib/ui';
import { validGitHubHandle } from '../lib/validation';
import GitHubLink from '../components/GitHubLink';
import PublicNetworkView from '../components/PublicNetworkView';
import type { Role } from '../types';

const teams = ['Orbit Studio', 'Atlas AI', 'Forge Collective', 'Pulse Lab', 'Independent'];
const majors = ['Computer Science', 'Data Science', 'Design', 'Engineering', 'Business', 'Medicine', 'Law', 'Humanities', 'Other'];

function Onboarding() {
  const { profile, updateProfile, signOut } = useAuth();
  const [step, setStep] = useState(1);
  const [name, setName] = useState(profile?.fullName ?? '');
  const [team, setTeam] = useState(profile?.team ?? 'Orbit Studio');
  const [major, setMajor] = useState(profile?.major ?? 'Computer Science');
  const [githubHandle, setGithubHandle] = useState(profile?.githubHandle ?? '');
  const isFirstAccount = loadDemo().users.length <= 1;
  const [role, setRole] = useState<Role>(
    profile?.role === 'admin' ? 'admin' : profile?.role === 'lead' ? 'lead' : isFirstAccount ? 'admin' : 'member',
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!profile) return null;

  async function finish() {
    if (!name.trim() || name.trim().length < 2) {
      setError('Tell us your name so teammates can find you.');
      setStep(1);
      return;
    }
    const cleanGh = githubHandle.trim().replace(/^@/, '');
    if (cleanGh && !validGitHubHandle(cleanGh)) {
      setError('Enter a valid GitHub username (letters, numbers, single hyphens) or leave it blank.');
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
      ...(cleanGh ? { githubHandle: cleanGh, githubConnectedAt: new Date().toISOString() } : {}),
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
            <h1>First, your name.</h1>
            <p className="lede">This is how the student network sees you on the public leaderboard, hackathons, and project boards.</p>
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
            <div className="field">
              <label htmlFor="onboard-github">Your GitHub username (optional)</label>
              <input
                id="onboard-github"
                value={githubHandle}
                onChange={(event) => setGithubHandle(event.target.value)}
                placeholder="octocat"
              />
              <span className="hint">Links your public GitHub profile to your leaderboard card and repo proof.</span>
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
            <h1>Pick your studio and major.</h1>
            <p className="lede">Novara is open to every major on campus. Teams organize sprints, while the leaderboard connects everyone.</p>
            <div className="field">
              <label htmlFor="team">Studio / Team</label>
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
              <span className="hint">Used for project matching and leaderboard major filters.</span>
            </div>
            <div className="onboard-actions">
              <button className="btn ghost" type="button" onClick={() => setStep(1)}>Back</button>
              <button className="btn" type="button" onClick={() => setStep(3)}>Continue</button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h1>How will you compete?</h1>
            <p className="lede">Members ship tasks and hackathons. Leads also review submissions, publish scores, and coordinate studios.</p>
            {error && <div className="alert">{error}</div>}
            <div className="choice-row">
              <button
                type="button"
                className={'choice' + (role === 'member' ? ' selected' : '')}
                onClick={() => setRole('member')}
              >
                <strong>Member</strong>
                <span>Ship tasks, compete in hackathons, apply to ideas.</span>
              </button>
              <button
                type="button"
                className={'choice' + (role === 'lead' ? ' selected' : '')}
                onClick={() => setRole('lead')}
              >
                <strong>Lead</strong>
                <span>Run local hackathons, verify evidence, and review builds.</span>
              </button>
              {isFirstAccount && (
                <button
                  type="button"
                  className={'choice' + (role === 'admin' ? ' selected' : '')}
                  onClick={() => setRole('admin')}
                >
                  <strong>Admin (Founder)</strong>
                  <span>Manage reviews, score appeals, audit ledger, and CSV exports.</span>
                </button>
              )}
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
  const { profile, signIn, signUp, signInWithGitHub, mode } = useAuth();
  const [surface, setSurface] = useState<'auth' | 'public'>('auth');
  const [view, setView] = useState<'signin' | 'signup' | 'github'>('signup');
  const [snapshotVersion, setSnapshotVersion] = useState(0);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [githubHandle, setGithubHandle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const demoSnapshot = useMemo(() => loadDemo(), [snapshotVersion]);
  const topThree = useMemo(
    () => standingsFor(demoSnapshot.users, demoSnapshot.tasks, demoSnapshot.sprints, demoSnapshot.audit).slice(0, 3),
    [demoSnapshot],
  );

  if (profile && !profile.onboarded) return <Onboarding />;

  if (surface === 'public') {
    return (
      <PublicNetworkView
        state={demoSnapshot}
        onSignIn={() => {
          setView('signin');
          setSurface('auth');
        }}
        onGitHubAuth={() => {
          setView('github');
          setSurface('auth');
        }}
      />
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);

    if (view === 'github') {
      const result = await signInWithGitHub({ handle: githubHandle, fullName });
      setBusy(false);
      if (result.error) setError(result.error);
      if (result.notice) setNotice(result.notice);
      return;
    }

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

  async function handleGitHubButton() {
    setError(null);
    setNotice(null);
    if (mode === 'supabase') {
      setBusy(true);
      const result = await signInWithGitHub();
      setBusy(false);
      if (result.error) setError(result.error);
      if (result.notice) setNotice(result.notice);
      return;
    }
    setView('github');
  }

  function loadShowcasePreview() {
    loadSampleDemo();
    setSnapshotVersion((v) => v + 1);
    setView('signin');
    setEmail('admin@novara.local');
    setPassword('novara-demo');
    setError(null);
    setNotice('Sample presentation data loaded. Click Sign in or open the public leaderboard to preview.');
  }

  function clearShowcasePreview() {
    resetDemo();
    setSnapshotVersion((v) => v + 1);
    setView('signup');
    setEmail('');
    setPassword('');
    setError(null);
    setNotice('Workspace reset to a clean slate for new students.');
  }

  return (
    <div className="auth-shell">
      <aside className="auth-brand">
        <div className="row between">
          <div className="brand-mark">
            <span className="brand-dot">N</span>
            <span>Novara / Student Network</span>
          </div>
          <GitHubLink showLabel className="github-credit on-dark" />
        </div>
        <div className="auth-headline">
          <h1>Turn scattered work into <em>shipped</em> work.</h1>
          <p>
            One competitive student network across every major: real tasks, local hackathons, GitHub proof, and a public
            leaderboard weighted by difficulty, effort, and uniqueness.
          </p>
          <ul className="auth-points">
            <li>Open to all students across CS, Engineering, Design, Business, Medicine, and Law</li>
            <li>Public standings scored on difficulty, effort, originality, and verified builds</li>
            <li>Local Light, Deep, and Review Hackathons that push your ceiling every week</li>
          </ul>
          <div className="auth-standings-preview">
            <div className="row between">
              <span className="tiny gold">Live public leaderboard</span>
              <button className="text-link light-link" type="button" onClick={() => setSurface('public')}>
                Explore full network →
              </button>
            </div>
            <div className="auth-podium-list">
              {topThree.length === 0 ? (
                <p className="small" style={{ color: 'rgba(253, 255, 255, 0.72)' }}>
                  Fresh network — zero fake accounts. Join first to claim the #1 spot on the public board.
                </p>
              ) : (
                topThree.map((row, index) => (
                  <div className="auth-podium-row" key={row.member.id}>
                    <span className="podium-num">0{index + 1}</span>
                    <span className="avatar xs">{initials(row.member.fullName)}</span>
                    <span className="auth-podium-name">
                      <strong>{row.member.fullName}</strong>
                      <small>{row.member.major} · {row.member.team}</small>
                    </span>
                    <strong className="auth-podium-pts">{row.points} pts</strong>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
        <div className="auth-foot">
          {mode === 'demo' ? 'Demo mode · local persistence · public preview ready' : 'Supabase connected · OAuth + Postgres sessions'}
        </div>
      </aside>

      <main className="auth-panel">
        <div className="auth-card">
          <div className="row between" style={{ marginBottom: 8 }}>
            <span className="tiny gold">
              {view === 'signin' ? 'Welcome back' : view === 'signup' ? 'Create your account' : 'GitHub account auth'}
            </span>
            <button className="text-link" type="button" onClick={() => setSurface('public')}>
              View public leaderboard
            </button>
          </div>
          <h2>
            {view === 'signin'
              ? 'Sign in to Novara.'
              : view === 'signup'
                ? 'Join the student network.'
                : 'Continue with GitHub.'}
          </h2>
          <p className="lede">
            {view === 'signin'
              ? 'Pick up your tasks, hackathons, and leaderboard climb.'
              : view === 'signup'
                ? 'Open to every student. A profile, studio, and scoreboard in under a minute.'
                : 'Authenticate with your GitHub handle to link repos and verify build proof.'}
          </p>

          {error && <div className="alert" role="alert">{error}</div>}
          {notice && <div className="alert ok" role="status">{notice}</div>}

          {view !== 'github' && (
            <>
              <button
                className="btn ghost block github-auth-btn"
                type="button"
                disabled={busy}
                onClick={() => void handleGitHubButton()}
              >
                <svg viewBox="0 0 16 16" width="17" height="17" fill="currentColor" aria-hidden="true">
                  <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
                </svg>
                <span>Continue with your GitHub account</span>
              </button>
              <div className="auth-divider"><span>or use email</span></div>
            </>
          )}

          <form onSubmit={(event) => void submit(event)}>
            {view === 'github' ? (
              <>
                <div className="field">
                  <label htmlFor="gh-handle">Your GitHub username</label>
                  <input
                    id="gh-handle"
                    value={githubHandle}
                    onChange={(event) => setGithubHandle(event.target.value)}
                    placeholder="your-github-handle"
                    autoFocus
                  />
                  <span className="hint">Enter your real GitHub username to create your student profile and link repo proof.</span>
                </div>
                <div className="field">
                  <label htmlFor="gh-name">Display name (for new accounts)</label>
                  <input
                    id="gh-name"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    placeholder="Your full name"
                  />
                </div>
                <button className="btn gold block" type="submit" disabled={busy}>
                  {busy ? 'Connecting...' : 'Sign in with GitHub'}
                </button>
                <button
                  className="btn ghost block"
                  type="button"
                  style={{ marginTop: 10 }}
                  onClick={() => {
                    setView('signin');
                    setError(null);
                  }}
                >
                  Back to email sign in
                </button>
              </>
            ) : (
              <>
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
              </>
            )}
          </form>

          {view !== 'github' && (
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
          )}

          {mode === 'demo' && view !== 'github' && (
            <div className="row" style={{ marginTop: 14, justifyContent: 'center' }}>
              <button className="btn ghost small" type="button" onClick={loadShowcasePreview}>
                Load presentation sample
              </button>
              {demoSnapshot.users.length > 0 && (
                <button className="btn ghost small" type="button" onClick={clearShowcasePreview}>
                  Reset to empty
                </button>
              )}
            </div>
          )}

          <div className="auth-meta">
            <span className="hint">{mode === 'supabase' ? 'Connected to Supabase' : 'Live demo · open to every student'}</span>
            <GitHubLink showLabel />
          </div>
        </div>
      </main>
    </div>
  );
}
