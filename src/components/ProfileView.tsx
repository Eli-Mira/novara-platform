import { useEffect, useState, type FormEvent } from 'react';
import { usePreferences } from '../context/PreferencesContext';
import type { AuditEntry, GitHubRepo, Profile, RepoJudgeVerdict, RepoSubmission, SupportCase, Task } from '../types';
import type { RepoInspection } from '../lib/githubApi';
import { badgesFor, levelFor, pointsFor, relativeTime, streakFor } from '../lib/score';
import { initials } from '../lib/ui';
import { cleanText, ValidationError, validateProfilePatch, validateSupportCase } from '../lib/validation';
import GitHubProjectsPanel from './GitHubProjectsPanel';

export default function ProfileView({
  profile,
  tasks,
  audit,
  supportCases,
  repoSubmissions,
  onSave,
  onConnectGitHub,
  onDisconnectGitHub,
  onSubmitRepo,
  onSyncRepos,
  onExportData,
  onCreateSupportCase,
}: {
  profile: Profile;
  tasks: Task[];
  audit: AuditEntry[];
  supportCases: SupportCase[];
  repoSubmissions: RepoSubmission[];
  onSave: (patch: Partial<Profile>) => Promise<void>;
  onConnectGitHub: (handle: string, repos: string[]) => Promise<{ error: string | null }>;
  onDisconnectGitHub: () => Promise<{ error: string | null }>;
  onSubmitRepo: (inspection: RepoInspection, verdict: RepoJudgeVerdict) => void;
  onSyncRepos: (repos: GitHubRepo[]) => void;
  onExportData: () => void;
  onCreateSupportCase: (draft: { kind: SupportCase['kind']; subject: string; details: string }) => void;
}) {
  const { t } = usePreferences();
  const [headline, setHeadline] = useState(profile.headline ?? '');
  const [major, setMajor] = useState(profile.major ?? 'Computer Science');
  const [skills, setSkills] = useState((profile.skills ?? []).join(', '));
  const [goals, setGoals] = useState(profile.goals ?? '');
  const [ghInput, setGhInput] = useState(profile.githubHandle ?? '');
  const [ghRepos, setGhRepos] = useState((profile.githubRepos ?? []).join(', '));
  const [ghError, setGhError] = useState<string | null>(null);
  const [caseKind, setCaseKind] = useState<SupportCase['kind']>('score_appeal');
  const [caseSubject, setCaseSubject] = useState('');
  const [caseDetails, setCaseDetails] = useState('');
  const [caseError, setCaseError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const points = pointsFor(audit, profile.id);
  const level = levelFor(points);
  const badges = badgesFor(profile, tasks, audit);
  const recent = audit.filter((entry) => entry.subjectId === profile.id).slice(0, 5);
  const myCases = supportCases.filter((item) => item.authorId === profile.id);

  useEffect(() => {
    setHeadline(profile.headline ?? '');
    setMajor(profile.major ?? 'Computer Science');
    setSkills((profile.skills ?? []).join(', '));
    setGoals(profile.goals ?? '');
    setGhInput(profile.githubHandle ?? '');
    setGhRepos((profile.githubRepos ?? []).join(', '));
  }, [profile]);

  async function saveGitHub(event: FormEvent) {
    event.preventDefault();
    const res = await onConnectGitHub(
      ghInput,
      ghRepos.split(',').map((item) => item.trim()).filter(Boolean),
    );
    setGhError(res.error);
  }

  function submitCase(event: FormEvent) {
    event.preventDefault();
    try {
      const clean = { subject: cleanText(caseSubject, 140), details: cleanText(caseDetails, 1200) };
      validateSupportCase(clean);
      onCreateSupportCase({ kind: caseKind, ...clean });
      setCaseSubject('');
      setCaseDetails('');
      setCaseError(null);
    } catch (err) {
      setCaseError(err instanceof ValidationError ? Object.values(err.fields)[0] ?? err.message : 'Check the request fields.');
    }
  }

 async function save() {
 try {
 const patch = validateProfilePatch({
 headline: headline.trim(),
 major,
 skills: skills.split(',').map((skill) => skill.trim()).filter(Boolean),
 goals: goals.trim(),
 });
 await onSave(patch);
 setSaveError(null);
 setSaved(true);
 window.setTimeout(() => setSaved(false), 2000);
 } catch (err) {
 setSaveError(err instanceof ValidationError ? Object.values(err.fields)[0] ?? err.message : 'Could not save your profile. Try again.');
 }
 }

  return (
    <div className="profile-view">
      <header className="page-head">
        <div>
          <span className="tiny gold">{t('eyebrowProfile')}</span>
          <h1 className="serif">{t('titleProfile')}</h1>
          <p className="lede">{t('subProfile')}</p>
        </div>
        <button className="btn ghost small" type="button" onClick={onExportData}>{t('exportJson')} ↓</button>
      </header>

      <section className="panel profile-hero" data-reveal>
        <span className="avatar xl">{initials(profile.fullName)}</span>
        <div className="profile-id">
          <div className="row">
            <h2 className="serif">{profile.fullName}</h2>
            <span className="pill gold-pill">{profile.role}</span>
            {profile.githubHandle && (
              <a
                className="pill gh-handle-link"
                href={'https://github.com/' + profile.githubHandle}
                target="_blank"
                rel="noreferrer noopener"
              >
                @{profile.githubHandle} ↗
              </a>
            )}
          </div>
          <p className="muted">{headline || 'Add a headline that says what you actually do.'}</p>
          <p className="tiny muted">⌂ {major} · ◷ joined {new Date(profile.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</p>
        </div>
        <div className="profile-stats">
          <div><span>♛</span><strong>{points}</strong><small>points</small></div>
          <div><span>◉</span><strong>{streakFor(tasks, profile.id)}d</strong><small>streak</small></div>
          <div><span>◈</span><strong>{level.name}</strong><small>level</small></div>
        </div>
      </section>

      <GitHubProjectsPanel
        profile={profile}
        submissions={repoSubmissions}
        onSubmitRepo={onSubmitRepo}
        onSyncRepos={onSyncRepos}
      />

      <div className="two-col">
        <section className="panel">
          <div className="row between">
            <div>
              <h2 className="serif">Profile details</h2>
              <p className="small muted">These details drive recommendations. Only what you add is used.</p>
            </div>
            <span className="tiny muted">✎</span>
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="profile-name">Name</label>
              <input id="profile-name" value={profile.fullName} readOnly />
            </div>
            <div className="field">
              <label htmlFor="profile-major">Major</label>
              <select id="profile-major" value={major} onChange={(event) => setMajor(event.target.value)}>
                {['Computer Science', 'Data Science', 'Design', 'Business', 'Engineering', 'Medicine', 'Law', 'Humanities', 'Other'].map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="profile-headline">Headline</label>
            <input id="profile-headline" value={headline} onChange={(event) => setHeadline(event.target.value)} placeholder="Frontend that gets out of the way." maxLength={140} />
          </div>
          <div className="field">
            <label htmlFor="profile-skills">Skills</label>
            <input id="profile-skills" value={skills} onChange={(event) => setSkills(event.target.value)} placeholder="React, TypeScript, Figma, Python" maxLength={500} />
            <span className="hint">Separate with commas. Matching is keyword-based and always shows its reasons.</span>
          </div>
          <div className="field">
            <label htmlFor="profile-goals">Goals for this semester</label>
            <textarea id="profile-goals" value={goals} onChange={(event) => setGoals(event.target.value)} placeholder="Ship one production web app, learn enough ML to evaluate a model, build a portfolio I am not embarrassed by." maxLength={800} />
          </div>
          <div className="row between">
            <span className="hint">Saved to your profile only. Scores are separate and audited.</span>
            <button className="btn gold" type="button" onClick={() => void save()}>{saved ? 'Saved ✓' : 'Save profile'}</button>
          </div>
 {saveError && <div className="field-error" role="alert">{saveError}</div>}
        </section>

        <aside className="stack">
          <section className="panel" data-reveal>
            <div className="row between">
              <div>
                <h2 className="serif">Your GitHub account</h2>
                <p className="small muted">Link your own GitHub to show verified repos on the public leaderboard.</p>
              </div>
              {profile.githubHandle && <span className="pill gold-pill">Connected</span>}
            </div>
            <form onSubmit={(event) => void saveGitHub(event)} style={{ marginTop: 12 }}>
              <div className="field">
                <label htmlFor="profile-gh">GitHub username</label>
                <input
                  id="profile-gh"
                  value={ghInput}
                  onChange={(event) => { setGhInput(event.target.value); setGhError(null); }}
                  placeholder="your-github-handle"
                  maxLength={40}
                />
              </div>
              <div className="field">
                <label htmlFor="profile-gh-repos">Featured repos (comma-separated)</label>
                <input
                  id="profile-gh-repos"
                  value={ghRepos}
                  onChange={(event) => setGhRepos(event.target.value)}
                  placeholder="you/project-a, you/hackathon-b"
                  maxLength={300}
                />
              </div>
              {ghError && <div className="field-error" role="alert">{ghError}</div>}
              <div className="row between">
                {profile.githubHandle ? (
                  <button className="btn ghost small" type="button" onClick={() => void onDisconnectGitHub()}>Disconnect</button>
                ) : <span className="hint">Public profile link only</span>}
                <button className="btn gold small" type="submit" disabled={!ghInput.trim()}>
                  {profile.githubHandle ? 'Update GitHub' : 'Connect GitHub'}
                </button>
              </div>
            </form>
          </section>

          <section className="panel" data-reveal>
            <div className="row between">
              <h2 className="serif">Support &amp; score appeals</h2>
              <span className="tiny muted">{myCases.length} case{myCases.length === 1 ? '' : 's'}</span>
            </div>
            <p className="small muted">Disagree with a score or need a workload check-in? Open a transparent case for review.</p>
            <form onSubmit={submitCase} style={{ marginTop: 10 }}>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="case-kind">Type</label>
                  <select id="case-kind" value={caseKind} onChange={(event) => setCaseKind(event.target.value as SupportCase['kind'])}>
                    <option value="score_appeal">Score appeal</option>
                    <option value="help">Support / unblock</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="case-subject">Subject</label>
                  <input id="case-subject" value={caseSubject} onChange={(event) => setCaseSubject(event.target.value)} placeholder="PR proof or difficulty check" maxLength={140} />
                </div>
              </div>
              <div className="field">
                <label htmlFor="case-details">Details</label>
                <textarea id="case-details" rows={2} value={caseDetails} onChange={(event) => setCaseDetails(event.target.value)} placeholder="Link the task or hackathon submission and explain what needs another look." maxLength={1200} />
              </div>
              {caseError && <div className="field-error" role="alert">{caseError}</div>}
              <button className="btn ghost small" type="submit" disabled={!caseSubject.trim()}>Submit case</button>
            </form>
            {myCases.length > 0 && (
              <div className="audit-mini" style={{ marginTop: 12 }}>
                {myCases.map((item) => (
                  <div className="audit-mini-row" key={item.id}>
                    <span className="pill">{item.status.replace('_', ' ')}</span>
                    <span>
                      <strong>{item.subject}</strong>
                      <span>{item.resolution ? 'Resolution: ' + item.resolution : item.details}</span>
                    </span>
                    <span className="tiny muted">{relativeTime(item.updatedAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="panel" data-reveal>
            <div className="row between">
              <h2 className="serif">Badges</h2>
              <span className="tiny muted">{badges.filter((badge) => badge.unlocked).length}/{badges.length}</span>
            </div>
            <div className="badge-list">
              {badges.map((badge) => (
                <div className={'badge' + (badge.unlocked ? ' on' : '')} key={badge.id}>
                  <span className="badge-dot">{badge.unlocked ? '✓' : '◇'}</span>
                  <span><strong>{badge.label}</strong><span>{badge.description}</span></span>
                </div>
              ))}
            </div>
            <p className="hint">Badges describe habits. They never unlock roles or affect access.</p>
          </section>

          <section className="panel">
            <h2 className="serif">Score ledger</h2>
            <p className="small muted">Every point has a public reason. Adjustments require an admin note.</p>
            {recent.length === 0 ? (
              <p className="small muted">No events yet. Complete a reviewed task to open the ledger.</p>
            ) : (
              <div className="audit-mini">
                {recent.map((entry) => (
                  <div className="audit-mini-row" key={entry.id}>
                    <span className="delta">+{entry.delta}</span>
                    <span><strong>{entry.reason}</strong><span>{entry.actorName}</span></span>
                    <span className="tiny muted">{relativeTime(entry.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
