import { useEffect, useRef, useState } from 'react';

export default function FocusTimer({ minutesToday, onComplete }: { minutesToday: number; onComplete: (minutes: number) => void }) {
  const [duration, setDuration] = useState(25);
  const [remaining, setRemaining] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const interval = useRef<number | null>(null);

  useEffect(() => {
    if (!running) return;
    interval.current = window.setInterval(() => {
      setRemaining((value) => {
        if (value <= 1) {
          window.clearInterval(interval.current ?? undefined);
          setRunning(false);
          setDone((count) => count + 1);
          onComplete(duration);
          return duration * 60;
        }
        return value - 1;
      });
    }, 1000);
    return () => {
      if (interval.current) window.clearInterval(interval.current);
    };
  }, [running, duration, onComplete]);

  function choose(next: number) {
    setDuration(next);
    setRemaining(next * 60);
    setRunning(false);
  }

  const progress = 1 - remaining / (duration * 60);
  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;

  return (
    <div className="focus-card panel">
      <div className="row between">
        <div>
          <span className="tiny gold">Focus</span>
          <h2 className="serif">One block at a time</h2>
        </div>
        <span className="focus-bolt" aria-hidden="true">ϟ</span>
      </div>
      <div className="focus-ring" style={{ ['--progress' as string]: String(progress) }}>
        <div>
          <strong>{String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}</strong>
          <span>{running ? 'In focus' : done > 0 ? done + ' blocks today' : 'Ready'}</span>
        </div>
      </div>
      <div className="focus-durations" role="group" aria-label="Focus duration">
        {[25, 45, 60].map((value) => (
          <button key={value} type="button" className={'chip' + (duration === value ? ' on' : '')} onClick={() => choose(value)} aria-pressed={duration === value}>
            {value}m
          </button>
        ))}
      </div>
      <div className="focus-actions">
        <button className="btn" type="button" onClick={() => setRunning((value) => !value)}>
          {running ? 'Pause' : 'Start'}
        </button>
        <button className="icon-btn" type="button" aria-label="Reset timer" onClick={() => { setRunning(false); setRemaining(duration * 60); }}>↺</button>
      </div>
      <p className="focus-foot">{minutesToday} focus minutes logged this week. Pause whenever; the block still counts.</p>
    </div>
  );
}
