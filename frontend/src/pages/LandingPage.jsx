import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AuthModal from '../components/AuthModal';
import Hero from '../components/Hero';

export default function LandingPage({ user, onAuth, initialModalMode = null }) {
  const navigate = useNavigate();
  const [modalOpen, setModalOpen] = useState(Boolean(initialModalMode));
  const [modalMode, setModalMode] = useState(initialModalMode || 'login');

  useEffect(() => {
    if (initialModalMode) {
      setModalMode(initialModalMode);
      setModalOpen(true);
    }
  }, [initialModalMode]);

  function openModal(mode) {
    if (user) {
      navigate('/events');
      return;
    }
    setModalMode(mode);
    setModalOpen(true);
  }

  function handleAuthSuccess(authedUser, isNewSignup = false) {
    onAuth(authedUser, isNewSignup);
    setModalOpen(false);
    navigate('/events', { replace: true });
  }

  return (
    <div className="landing-shell">
      <main>
        <Hero
          onRegisterClick={() => openModal('register')}
          onLoginClick={() => openModal('login')}
        />

        <section id="symposium-overview" className="landing-overview" aria-label="Symposium overview">
          <div className="overview-card">
            <span className="eyebrow">CSE-B TECHNICAL SYMPOSIUM</span>
            <h2>Three Flagship Events. Teams of Three. One Unforgettable Day.</h2>
            <p className="muted">
              Create your account or log in to explore ZERO SHOT, SPEC TELEPATHY, and AUTO OPS on
              29.12.2026 at F Block, register your 3-member squad, and unlock event WhatsApp groups.
            </p>
            <div className="overview-actions">
              <button type="button" className="button primary" onClick={() => openModal('register')}>
                {user ? 'Open Events Dashboard' : 'Create Account'}
              </button>
              {!user && (
                <button type="button" className="button secondary" onClick={() => openModal('login')}>
                  Log in
                </button>
              )}
            </div>
          </div>
        </section>
      </main>

      <AuthModal
        isOpen={modalOpen}
        mode={modalMode}
        onModeChange={setModalMode}
        onClose={() => setModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
