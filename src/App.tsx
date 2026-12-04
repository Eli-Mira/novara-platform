import { AuthProvider, useAuth } from './context/AuthContext';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';

function Gate() {
  const { loading, profile } = useAuth();

  if (loading) {
    return (
      <div className="loading">
        <div>
          <div className="spinner" />
          <p>Loading Novara...</p>
        </div>
      </div>
    );
  }

  if (!profile || !profile.onboarded) return <Auth />;
  return <Dashboard />;
}

export default function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}
