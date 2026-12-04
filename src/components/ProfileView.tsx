import { useEffect, useState } from 'react';
import type { AuditEntry, Profile, Task } from '../types';
import { badgesFor, levelFor, pointsFor, relativeTime, streakFor } from '../lib/score';
import { initials } from '../lib/ui';
import { ValidationError, validateProfilePatch } from '../lib/validation';

export default function ProfileView({
  profile,
  tasks,
  audit,
  onSave,
}: {
  profile: Profile;
  tasks: Task[];
  audit: AuditEntry[];
  onSave: (patch: Partial<Profile>) => Promise<void>;
}) {
  const [headline, setHeadline] = useState(profile.headline ?? '');
  const [major, setMajor] = useState(profile.major ?? 'Computer Science');
  const [skills, setSkills] = useState((profile.skills ?? []).join(', '));
  const [goals, setGoals] = useState(profile.goals ?? '');
  const [saved, setSaved] = useState(false);
 const [saveError, setSaveError] = useState<string | null>(null);
  const points = pointsFor(audit, profile.id);
  const level = levelFor(points);
  const badges = badgesFor(profile, tasks, audit);
  const recent = audit.filter((entry) => entry.subjectId === profile.id).slice(0, 5);

  useEffect(() => {
    setHeadline(profile.headline ?? '');
    setMajor(profile.major ?? 'Computer Science');
    setSkills((profile.skills ?? []).join(', '));
    setGoals(profile.goals ?? '');
  }, [profile]);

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
          <span className="tiny gold">Profile</span>
          <h1 className="serif">The proof, not the pitch.</h1>
          <p className="lede">Skills, goals, and reviewed work — the parts of your semester that outlast the group chat.</p>
        </div>
      </header>

      <section className="panel profile-hero">
        <span className="avatar xl">{initials(profile.fullName)}</span>
        <div className="profile-id">
          <div className="row">
            <h2 className="serif">{profile.fullName}</h2>
            <span className="pill gold-pill">{profile.role}</span>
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
          <section className="panel">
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
