import { useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { loadDemo, loadSampleDemo, resetDemo } from '../lib/demoStore';
import { standingsFor } from '../lib/score';
import { initials } from '../lib/ui';
import { validGitHubHandle } from '../lib/validation';
import GitHubAuthorizeModal from '../components/GitHubAuthorizeModal';
import GitHubLink from '../components/GitHubLink';
import NovaraMark from '../components/NovaraMark';
import PublicNetworkView from '../components/PublicNetworkView';
import UtilityControls from '../components/UtilityControls';
import type { Role } from '../types';

const teams = ['Orbit Studio', 'Atlas AI', 'Forge Collective', 'Pulse Lab', 'Independent'];
const majors = ['Computer Science', 'Data Science', 'Design', 'Engineering', 'Business', 'Medicine', 'Law', 'Humanities', 'Other'];

function Onboarding() {
  const { profile, updateProfile, signOut, mode } = useAuth();
  const { t } = usePreferences();
  const [step, setStep] = useState(1);
  const [name, setName] = useState(profile?.fullName ?? '');
  const [team, setTeam] = useState(profile?.team ?? 'Orbit Studio');
  const [major, setMajor] = useState(profile?.major ?? 'Computer Science');
  const [githubHandle, setGithubHandle] = useState(profile?.githubHandle ?? '');
  const isFirstAccount = mode === 'demo' && loadDemo().users.length <= 1;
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
      ...(mode === 'demo' ? { role } : {}),
      onboarded: true,
      ...(cleanGh ? { githubHandle: cleanGh, githubConnectedAt: new Date().toISOString() } : {}),
    });
    setBusy(false);
    if (result.error) setError(result.error);
  }

  return (
    <div className="onboard-shell">
      <div className="onboard-card">
        <div className="row between" style={{ marginBottom: 18, flexWrap: 'wrap', gap: 8 }}>
          <span className="tiny muted">{t('setupLabel')}</span>
          <div className="row">
            <UtilityControls compact />
            <button className="btn ghost small" type="button" onClick={() => void signOut()}>
              {t('signOut')}
            </button>
          </div>
        </div>
        <div className="steps" aria-hidden="true">
          <span className={step >= 1 ? 'active' : ''} />
          <span className={step >= 2 ? 'active' : ''} />
          <span className={step >= 3 ? 'active' : ''} />
        </div>

        {step === 1 && (
          <>
            <h1>{t('step1Title')}</h1>
            <p className="lede">{t('step1Lede')}</p>
            {error && <div className="alert" role="alert">{error}</div>}
            <div className="field">
              <label htmlFor="fullName">{t('fullName')}</label>
              <input
                id="fullName"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Eli Mira"
                autoFocus
              />
            </div>
            <div className="field">
              <label htmlFor="onboard-github">{t('step1GhLabel')}</label>
              <input
                id="onboard-github"
                value={githubHandle}
                onChange={(event) => setGithubHandle(event.target.value)}
                placeholder="octocat"
              />
              <span className="hint">{t('step1GhHint')}</span>
            </div>
            <div className="onboard-actions">
              <span className="hint">{t('stepOf3')} 1 {t('of3')}</span>
              <button className="btn" type="button" onClick={() => (name.trim() ? setStep(2) : setError('Add your name to continue.'))}>
                {t('continueBtn')}
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h1>{t('step2Title')}</h1>
            <p className="lede">{t('step2Lede')}</p>
            <div className="field">
              <label htmlFor="team">{t('studioTeam')}</label>
              <select id="team" value={team} onChange={(event) => setTeam(event.target.value)}>
                {teams.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="major">{t('major')}</label>
              <select id="major" value={major} onChange={(event) => setMajor(event.target.value)}>
                {majors.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>
            <div className="onboard-actions">
              <button className="btn ghost" type="button" onClick={() => setStep(1)}>{t('back')}</button>
              <button className="btn" type="button" onClick={() => setStep(3)}>{t('continueBtn')}</button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h1>{t('step3Title')}</h1>
            <p className="lede">{t('step3Lede')}</p>
            {error && <div className="alert" role="alert">{error}</div>}
            <div className="choice-row" role="group" aria-label={t('step3Title')}>
              <button
                type="button"
                aria-pressed={role === 'member'}
                className={'choice' + (role === 'member' ? ' selected' : '')}
                onClick={() => setRole('member')}
              >
                <strong>{t('roleMember')}</strong>
                <span>{t('roleMemberDesc')}</span>
              </button>
              {mode === 'demo' && (
                <button
                  type="button"
                  aria-pressed={role === 'lead'}
                  className={'choice' + (role === 'lead' ? ' selected' : '')}
                  onClick={() => setRole('lead')}
                >
                  <strong>{t('roleLead')}</strong>
                  <span>{t('roleLeadDesc')}</span>
                </button>
              )}
              {isFirstAccount && (
                <button
                  type="button"
                  aria-pressed={role === 'admin'}
                  className={'choice' + (role === 'admin' ? ' selected' : '')}
                  onClick={() => setRole('admin')}
                >
                  <strong>{t('roleAdmin')}</strong>
                  <span>{t('roleAdminDesc')}</span>
                </button>
              )}
            </div>
            <div className="onboard-actions">
              <button className="btn ghost" type="button" onClick={() => setStep(2)}>{t('back')}</button>
              <button className="btn gold" type="button" onClick={() => void finish()} disabled={busy}>
                {busy ? t('settingUp') : t('enterNovara')}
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
  const { t, dir } = usePreferences();
  const [surface, setSurface] = useState<'auth' | 'public'>('auth');
  const [view, setView] = useState<'signin' | 'signup'>('signup');
  const [ghModalOpen, setGhModalOpen] = useState(false);
  const [ghError, setGhError] = useState<string | null>(null);
  const [snapshotVersion, setSnapshotVersion] = useState(0);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const demoSnapshot = useMemo(() => loadDemo(), [snapshotVersion]);
  const topThree = useMemo(
    () => standingsFor(demoSnapshot.users, demoSnapshot.tasks, demoSnapshot.sprints, demoSnapshot.audit).slice(0, 3),
    [demoSnapshot],
  );

  if (profile && !profile.onboarded) return <Onboarding />;

  async function handleGitHubAuthorize(input: { handle: string; fullName: string }) {
    setBusy(true);
    setGhError(null);
    const result = await signInWithGitHub(mode === 'demo' ? input : undefined);
    setBusy(false);
    if (result.error) {
      setGhError(result.error);
      return;
    }
    setGhModalOpen(false);
    if (result.notice) setNotice(result.notice);
  }

  function openGitHubModal() {
    setGhError(null);
    setError(null);
    setNotice(null);
    setGhModalOpen(true);
  }

  const githubModal = (
    <GitHubAuthorizeModal
      open={ghModalOpen}
      mode={mode}
      busy={busy}
      error={ghError}
      onClose={() => setGhModalOpen(false)}
      onAuthorize={handleGitHubAuthorize}
    />
  );

  if (surface === 'public') {
    return (
      <>
        <PublicNetworkView
          state={demoSnapshot}
          onSignIn={() => {
            setView('signin');
            setSurface('auth');
          }}
          onGitHubAuth={openGitHubModal}
        />
        {githubModal}
      </>
    );
  }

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
    <>
      <div className="auth-shell">
        <aside className="auth-brand">
          <div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div className="brand-mark">
              <NovaraMark size={36} />
              <span>{t('brandName')} / {t('brandTag')}</span>
            </div>
            <GitHubLink showLabel className="github-credit on-dark" />
          </div>
          <div className="auth-headline">
            <h1>
              {t('heroHeadlineStart')}
              <em>{t('heroHeadlineEm')}</em>
              {t('heroHeadlineEnd')}
            </h1>
            <p>{t('heroSub')}</p>
            <ul className="auth-points">
              <li>{t('heroPoint1')}</li>
              <li>{t('heroPoint2')}</li>
              <li>{t('heroPoint3')}</li>
            </ul>
            <div className="auth-standings-preview">
              <div className="row between">
                <span className="tiny gold">{t('livePublicBoard')}</span>
                <button className="text-link light-link" type="button" onClick={() => setSurface('public')}>
                  {t('exploreFullNetwork')} {dir === 'rtl' ? '←' : '→'}
                </button>
              </div>
              <div className="auth-podium-list">
                {topThree.length === 0 ? (
                  <p className="small" style={{ color: 'rgba(247, 249, 252, 0.78)' }}>
                    {t('freshNetworkNote')}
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
                      <strong className="auth-podium-pts">{row.points} {t('pts')}</strong>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
          <div className="auth-foot">
            {mode === 'demo' ? t('demoFooter') : t('supabaseFooter')}
          </div>
        </aside>

        <main className="auth-panel">
          <div className="auth-top-controls">
            <UtilityControls />
          </div>
          <div className="auth-card">
            <div className="row between" style={{ marginBottom: 8 }}>
              <span className="tiny gold">
                {view === 'signin' ? t('welcomeBack') : t('createYourAccount')}
              </span>
              <button className="text-link" type="button" onClick={() => setSurface('public')}>
                {t('viewPublicBoard')}
              </button>
            </div>
            <h2>{view === 'signin' ? t('signInTitle') : t('signUpTitle')}</h2>
            <p className="lede">{view === 'signin' ? t('signInLede') : t('signUpLede')}</p>

            {error && <div className="alert" role="alert">{error}</div>}
            {notice && <div className="alert ok" role="status">{notice}</div>}

            <button
              className="btn ghost block github-auth-btn"
              type="button"
              disabled={busy}
              onClick={openGitHubModal}
            >
              <svg viewBox="0 0 16 16" width="17" height="17" fill="currentColor" aria-hidden="true">
                <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
              </svg>
              <span>{t('continueWithGitHub')}</span>
            </button>
            <div className="auth-divider"><span>{t('orUseEmail')}</span></div>

            <form onSubmit={(event) => void submit(event)}>
              {view === 'signup' && (
                <div className="field">
                  <label htmlFor="signup-name">{t('fullName')}</label>
                  <input
                    id="signup-name"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    placeholder="Eli Mira"
                    autoComplete="name"
                  />
                </div>
              )}
              <div className="field">
                <label htmlFor="email">{t('email')}</label>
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
                <label htmlFor="password">{t('password')}</label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={t('passwordHint')}
                  autoComplete={view === 'signin' ? 'current-password' : 'new-password'}
                />
              </div>
              <button className="btn block" type="submit" disabled={busy}>
                {busy ? t('working') : view === 'signin' ? t('signInBtn') : t('createAccountBtn')}
              </button>
            </form>

            <p className="switch">
              {view === 'signin' ? t('newToNovara') : t('alreadyHaveAccount')}
              <button
                type="button"
                onClick={() => {
                  setView(view === 'signin' ? 'signup' : 'signin');
                  setError(null);
                  setNotice(null);
                }}
              >
                {view === 'signin' ? t('createAnAccount') : t('signInBtn')}
              </button>
            </p>

            {mode === 'demo' && (
              <div className="row" style={{ marginTop: 14, justifyContent: 'center' }}>
                <button className="btn ghost small" type="button" onClick={loadShowcasePreview}>
                  {t('loadSample')}
                </button>
                {demoSnapshot.users.length > 0 && (
                  <button className="btn ghost small" type="button" onClick={clearShowcasePreview}>
                    {t('resetEmpty')}
                  </button>
                )}
              </div>
            )}

            <div className="auth-meta">
              <span className="hint">{mode === 'supabase' ? t('supabaseFooter') : t('demoFooter')}</span>
              <GitHubLink showLabel />
            </div>
          </div>
        </main>
      </div>
      {githubModal}
    </>
  );
}
