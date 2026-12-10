import React, { useEffect, useRef } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { setServerDownHandler } from './api/api';
import ProtectedRoute from './components/ProtectedRoute';
import { ToastProvider, useToast } from './components/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import EventDashboard from './pages/EventDashboard';
import LandingPage from './pages/LandingPage';
import TeamRegistrationPage from './pages/TeamRegistrationPage';

function AppRoutes() {
  const toast = useToast();
  const { user, ready, loginSuccess, logout } = useAuth();
  const lastNetToastRef = useRef(0);

  useEffect(() => {
    setServerDownHandler((msg) => {
      const now = Date.now();
      if (now - lastNetToastRef.current > 4000) {
        lastNetToastRef.current = now;
        toast.error(msg);
      }
    });
    return () => setServerDownHandler(null);
  }, [toast]);

  if (!ready) {
    return (
      <div className="loading" role="status">
        <span className="spinner" aria-hidden="true" />
        <span>Loading WebSling 2026…</span>
      </div>
    );
  }

  const handleAuth = (authedUser, isNewSignup = false) => {
    loginSuccess(authedUser, { isNewSignup });
  };

  return (
    <Routes>
      <Route path="/" element={<LandingPage user={user} onAuth={handleAuth} />} />
      <Route
        path="/login"
        element={
          user ? (
            <Navigate to="/events" replace />
          ) : (
            <LandingPage user={user} onAuth={handleAuth} initialModalMode="login" />
          )
        }
      />
      <Route
        path="/register"
        element={
          user ? (
            <Navigate to="/events" replace />
          ) : (
            <LandingPage user={user} onAuth={handleAuth} initialModalMode="register" />
          )
        }
      />
      <Route
        path="/events"
        element={
          <ProtectedRoute user={user}>
            <EventDashboard user={user} onLogout={logout} />
          </ProtectedRoute>
        }
      />
      <Route
        path="/events/:eventId/register"
        element={
          <ProtectedRoute user={user}>
            <TeamRegistrationPage user={user} onLogout={logout} />
          </ProtectedRoute>
        }
      />
      <Route
        path="/events/:eventId/team"
        element={
          <ProtectedRoute user={user}>
            <TeamRegistrationPage user={user} onLogout={logout} />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </ToastProvider>
  );
}
