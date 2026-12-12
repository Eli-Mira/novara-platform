import { useEffect, useState, type FormEvent } from 'react';
import { usePreferences } from '../context/PreferencesContext';
import { LIVE_URL } from '../lib/site';
import NovaraMark from './NovaraMark';

export default function GitHubAuthorizeModal({
  open,
  mode,
  busy,
  error,
  initialHandle = '',
  onClose,
  onAuthorize,
}: {
  open: boolean;
  mode: 'demo' | 'supabase';
  busy: boolean;
  error: string | null;
  initialHandle?: string;
  onClose: () => void;
  onAuthorize: (input: { handle: string; fullName: string }) => Promise<void>;
}) {
  const { t } = usePreferences();
  const [handle, setHandle] = useState(initialHandle);
  const [fullName, setFullName] = useState('');

  useEffect(() => {
    if (!open) return;
    setHandle(initialHandle);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, initialHandle, onClose]);

  if (!open) return null;

  const cleanHandle = handle.trim().replace(/^@/, '');
  const redirectTarget =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin + window.location.pathname
      : LIVE_URL;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    await onAuthorize({ handle: cleanHandle, fullName: fullName.trim() });
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="modal oauth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gh-oauth-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="oauth-header-icons" aria-hidden="true">
          <div className="oauth-app-badge"><NovaraMark size={52} /></div>
          <span className="oauth-dashed" />
          <span className="oauth-check">✓</span>
          <span className="oauth-dashed" />
          <div className="oauth-gh-badge">
            <svg viewBox="0 0 16 16" width="28" height="28" fill="currentColor">
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
            </svg>
          </div>
        </div>

        <h2 id="gh-oauth-title" className="oauth-title">{t('ghAuthTitle')}</h2>

        <form className="oauth-card" onSubmit={(event) => void handleSubmit(event)}>
          <div className="oauth-row">
            <span className="oauth-mini-avatar"><NovaraMark size={34} /></span>
            <div>
              <strong>{t('ghAuthBy')}</strong>
              <p className="small muted">
                {t('ghAuthWants')} {cleanHandle ? <strong>@{cleanHandle}</strong> : null}
              </p>
            </div>
          </div>

          <div className="oauth-row oauth-scope">
            <span className="oauth-globe" aria-hidden="true">🌐</span>
            <div>
              <strong>{t('ghScopeTitle')}</strong>
              <p className="small muted">{t('ghScopeDesc')}</p>
            </div>
          </div>

          {mode === 'demo' && (
            <div className="oauth-inputs">
              <div className="field">
                <label htmlFor="oauth-gh-handle">{t('ghHandleLabel')}</label>
                <input
                  id="oauth-gh-handle"
                  value={handle}
                  onChange={(event) => setHandle(event.target.value)}
                  placeholder="your-github-handle"
                  autoComplete="username"
                  autoFocus
                  required
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="oauth-gh-name">{t('ghNameLabel')}</label>
                <input
                  id="oauth-gh-name"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder="Eli Mira"
                  autoComplete="name"
                />
              </div>
            </div>
          )}

          {error && <div className="alert" role="alert" style={{ marginTop: 12, marginBottom: 0 }}>{error}</div>}

          <div className="oauth-actions">
            <button
              className="btn oauth-approve block"
              type="submit"
              disabled={busy || (mode === 'demo' && !cleanHandle)}
            >
              {busy
                ? t('working')
                : cleanHandle
                  ? t('ghAuthorizeBtn') + ' @' + cleanHandle
                  : t('ghAuthorizeBtn') + ' Novara'}
            </button>
            <button className="btn ghost block small" type="button" onClick={onClose}>
              {t('ghCancelBtn')}
            </button>
          </div>

          <p className="oauth-redirect">
            {t('ghRedirectNote')} <code>{redirectTarget}</code>
          </p>
        </form>

        <div className="oauth-foot-meta">
          <span>⊘ {t('ghBadgeNotOwned')}</span>
          <span>◎ {t('ghBadgeScope')}</span>
        </div>
        {mode === 'demo' && <p className="oauth-demo-note">{t('ghDemoNote')}</p>}
      </div>
    </div>
  );
}
