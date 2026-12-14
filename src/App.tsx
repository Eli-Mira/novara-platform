import { AuthProvider, useAuth } from './context/AuthContext';
import { PreferencesProvider, usePreferences } from './context/PreferencesContext';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';

function Gate() {
  const { loading, profile } = useAuth();
  const { t } = usePreferences();

  if (loading) {
    return (
      <div className="loading" role="status" aria-live="polite" aria-busy="true">
        <div>
          <div className="spinner" aria-hidden="true" />
          <p>{t('loading')}</p>
        </div>
      </div>
    );
  }

  if (!profile || !profile.onboarded) return <Auth />;
  return <Dashboard />;
}

export default function App() {
  return (
    <PreferencesProvider>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </PreferencesProvider>
  );
}
