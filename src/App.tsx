import { AuthProvider, useAuth } from './context/AuthContext';
import { PreferencesProvider, usePreferences } from './context/PreferencesContext';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';

function Gate() {
  const { loading, profile } = useAuth();
  const { t } = usePreferences();

  if (loading) {
    return (
      <div className="loading">
        <div>
          <div className="spinner" />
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
