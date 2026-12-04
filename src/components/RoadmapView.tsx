import { useState } from 'react';
import type { Roadmap } from '../types';

const TRACKS: { id: string; label: string; steps: { title: string; hours: number; resource?: string }[] }[] = [
  {
    id: 'frontend',
    label: 'Frontend systems',
    steps: [
      { title: 'Layout primitives and spacing scales', hours: 3, resource: 'Every Layout, chapters 1–2' },
      { title: 'Accessible form patterns', hours: 4, resource: 'MDN forms guide' },
      { title: 'Design tokens in CSS', hours: 2, resource: 'Novara design notes' },
      { title: 'State that survives a refresh', hours: 3, resource: 'React docs, managing state' },
      { title: 'Ship one reviewed surface', hours: 6, resource: 'Sprint board' },
    ],
  },
  {
    id: 'backend',
    label: 'Backend and data',
    steps: [
      { title: 'Model the domain before the tables', hours: 3, resource: 'Supabase schema guide' },
      { title: 'Row-level security from day one', hours: 4, resource: 'Supabase RLS guide' },
      { title: 'Write the audit trail first', hours: 3, resource: 'Novara decision log' },
      { title: 'Idempotent endpoints', hours: 4, resource: 'Stripe API notes' },
      { title: 'Ship one reviewed endpoint', hours: 6, resource: 'Sprint board' },
    ],
  },
  {
    id: 'product',
    label: 'Product thinking',
    steps: [
      { title: 'Write a one-page problem brief', hours: 2 },
      { title: 'Run three student interviews', hours: 4, resource: 'Interview script' },
      { title: 'Define the smallest shippable slice', hours: 2 },
      { title: 'Instrument the outcome', hours: 3, resource: 'Measurement note' },
      { title: 'Run a retrospective with evidence', hours: 3, resource: 'Retro board' },
    ],
  },
  {
    id: 'research',
    label: 'Research and discovery',
    steps: [
      { title: 'Frame the question without a solution', hours: 2 },
      { title: 'Recruit five representative students', hours: 3 },
      { title: 'Synthesise without flattening people', hours: 4 },
      { title: 'Turn findings into one decision', hours: 2 },
      { title: 'Present evidence to the team', hours: 3 },
    ],
  },
];

export default function RoadmapView({
  roadmap,
  skills,
  onCreate,
  onToggle,
}: {
  roadmap?: Roadmap;
  skills: string[];
  onCreate: (track: string, goal: string) => void;
  onToggle: (stepId: string) => void;
}) {
  const suggested = skills.some((skill) => /figma|design|css/i.test(skill))
    ? TRACKS[0]
    : skills.some((skill) => /sql|backend|api/i.test(skill))
      ? TRACKS[1]
      : TRACKS[2];
  const [track, setTrack] = useState(suggested.id);
  const [goal, setGoal] = useState('');
  const done = roadmap?.steps.filter((step) => step.done).length ?? 0;
  const total = roadmap?.steps.length ?? 0;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const nextStep = roadmap?.steps.find((step) => !step.done);

  if (!roadmap) {
    return (
      <section className="panel">
        <div className="row between">
          <div>
            <h2 className="serif">Learning roadmap</h2>
            <p className="small muted">A short, honest path from where you are to one shippable capability. Suggested from your skills — always editable.</p>
          </div>
          <span className="pill">5 steps</span>
        </div>
        <form
          className="stack-form"
          onSubmit={(event) => {
            event.preventDefault();
            onCreate(track, goal);
          }}
        >
          <div className="form-grid">
            <div className="field">
              <label htmlFor="roadmap-track">Track</label>
              <select id="roadmap-track" value={track} onChange={(event) => setTrack(event.target.value)}>
                {TRACKS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="roadmap-goal">What should be different after this?</label>
              <input id="roadmap-goal" value={goal} onChange={(event) => setGoal(event.target.value)} placeholder="I can own a small product surface without a design hand-off." required minLength={10} maxLength={240} />
            </div>
          </div>
          <div className="roadmap-preview">
            {TRACKS.find((item) => item.id === track)?.steps.map((step, index) => (
              <div className="roadmap-step preview" key={step.title}>
                <span className="step-index">{String(index + 1).padStart(2, '0')}</span>
                <div><strong>{step.title}</strong><span className="tiny muted">{step.hours}h · {step.resource ?? 'Self-directed'}</span></div>
              </div>
            ))}
          </div>
          <div className="modal-actions">
            <button className="btn gold" type="submit" disabled={goal.trim().length < 10}>Start this roadmap</button>
          </div>
        </form>
      </section>
    );
  }

  return (
    <section className="panel">
      <div className="row between">
        <div>
          <span className="tiny gold">LEARNING ROADMAP</span>
          <h2 className="serif">{roadmap.track}</h2>
          <p className="small muted">{roadmap.goal || 'One capability, built deliberately.'}</p>
        </div>
        <span className="pill gold-pill">{pct}%</span>
      </div>
      <div className="progress-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: Math.max(4, pct) + '%' }} />
      </div>
      <div className="roadmap-list">
        {roadmap.steps.map((step, index) => (
          <label className={'roadmap-step' + (step.done ? ' done' : '')} key={step.id}>
            <input type="checkbox" checked={step.done} onChange={() => onToggle(step.id)} />
            <span className="step-index">{String(index + 1).padStart(2, '0')}</span>
            <span className="step-copy">
              <strong>{step.title}</strong>
              <span className="tiny muted">{step.hours}h{step.resource ? ' · ' + step.resource : ''}</span>
            </span>
            <span className="tiny muted">{step.done ? 'Done' : 'Open'}</span>
          </label>
        ))}
      </div>
      {nextStep && (
        <div className="next-step">
          <span className="tiny gold">NEXT</span>
          <strong>{nextStep.title}</strong>
          <span className="tiny muted">{nextStep.hours} focused hours. Finishing a step logs a milestone in your ledger; it never changes your role.</span>
        </div>
      )}
    </section>
  );
}
