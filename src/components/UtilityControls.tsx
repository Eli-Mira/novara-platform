import { usePreferences } from '../context/PreferencesContext';

export default function UtilityControls({
  variant = 'default',
  compact = false,
}: {
  variant?: 'default' | 'on-dark';
  compact?: boolean;
}) {
  const { theme, toggleTheme, toggleLang, t } = usePreferences();
  const dark = theme === 'midnight';
  const cls = 'util-btn' + (variant === 'on-dark' ? ' on-dark' : '') + (compact ? ' compact' : '');

  return (
    <div className="util-controls" role="group" aria-label="Appearance and language">
      <button
        type="button"
        className={cls}
        onClick={toggleTheme}
        aria-label={dark ? t('lightMode') : t('darkMode')}
        title={dark ? t('lightMode') : t('darkMode')}
      >
        <span aria-hidden="true">{dark ? '☼' : '◐'}</span>
        {!compact && <span>{dark ? t('lightMode') : t('darkMode')}</span>}
      </button>
      <button
        type="button"
        className={cls + ' lang-btn'}
        onClick={toggleLang}
        aria-label={t('switchLangAria')}
        title={t('switchLangAria')}
      >
        <span>{t('switchLangLabel')}</span>
      </button>
    </div>
  );
}
