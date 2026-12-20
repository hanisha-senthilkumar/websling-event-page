import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { setServerDownHandler } from './api/api';
import BackgroundMusic from './components/BackgroundMusic';
import IntroAnimation from './components/IntroAnimation';
import ProtectedRoute from './components/ProtectedRoute';
import SpiderCityBackdrop from './components/SpiderCityBackdrop';
import { ToastProvider, useToast } from './components/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import EventDashboard from './pages/EventDashboard';
import LandingPage from './pages/LandingPage';
import TeamRegistrationPage from './pages/TeamRegistrationPage';

function AppRoutes() {
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, ready, loginSuccess, logout } = useAuth();
  const lastNetToastRef = useRef(0);
  const [showIntro, setShowIntro] = useState(true);

  const handleIntroFinish = useCallback(() => {
    setShowIntro(false);
    if (user && location.pathname === '/') {
      navigate('/events', { replace: true });
    }
  }, [user, location.pathname, navigate]);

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

  const handleAuth = (authedUser, isNewSignup = false) => {
    loginSuccess(authedUser, { isNewSignup });
  };

  return (
    <>
      <SpiderCityBackdrop />
      {showIntro && <IntroAnimation onFinish={handleIntroFinish} />}
      <BackgroundMusic enabled={!showIntro} />
      {!ready ? (
        <div className="loading" role="status">
          <span className="spinner" aria-hidden="true" />
          <span>Loading WebSling 2026…</span>
        </div>
      ) : (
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
      )}
    </>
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
