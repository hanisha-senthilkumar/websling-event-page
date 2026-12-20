import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AuthModal from '../components/AuthModal';
import Hero from '../components/Hero';
import RoamingSpider from '../components/RoamingSpider';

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
      <RoamingSpider />
      <main>
        <Hero
          onRegisterClick={() => openModal('register')}
          onLoginClick={() => openModal('login')}
        />

        <section id="symposium-overview" className="landing-overview" aria-label="Symposium overview">
          <div className="overview-grid">
            <div className="overview-copy">
              <span className="overview-eyebrow">ABOUT THE SYMPOSIUM</span>
              <h2 className="overview-title">
                Inside <span>WebSling 2026</span>
              </h2>
              <p className="overview-text">
                Engineered by the Department of Computer Science &amp; Engineering (CSE-B), WebSling
                2026 brings together AI prompt builders, web squads, and ML innovators on{' '}
                <strong>29.12.2026</strong> at <strong>F Block</strong>.
              </p>
              <p className="overview-text">
                Create your account or log in to explore ZERO SHOT, SPEC TELEPATHY, and AUTO OPS,
                register your 3-member squad, and unlock event WhatsApp groups.
              </p>

              <div className="overview-stats">
                <div className="overview-stat-card">
                  <strong className="stat-white">03</strong>
                  <span>Flagship Events</span>
                </div>
                <div className="overview-stat-card">
                  <strong className="stat-crimson">03</strong>
                  <span>Members / Squad</span>
                </div>
                <div className="overview-stat-card">
                  <strong className="stat-white">29 Dec</strong>
                  <span>F Block Arena</span>
                </div>
              </div>

              <div className="overview-actions">
                <button type="button" className="button primary brutal-btn" onClick={() => openModal('register')}>
                  {user ? 'Open Events Dashboard' : 'Create Account'}
                </button>
                {!user && (
                  <button type="button" className="button overview-login-btn" onClick={() => openModal('login')}>
                    Log in
                  </button>
                )}
              </div>
            </div>

            <div className="manifest-card" aria-label="WebSling 2026 event manifest">
              <div className="manifest-header">
                <div className="manifest-dots" aria-hidden="true">
                  <span className="dot-red" />
                  <span className="dot-white" />
                  <span className="dot-dim" />
                </div>
                <span className="manifest-filename">websling-2026.manifest.json</span>
              </div>
              <pre className="manifest-code">
                <code>
                  <span className="tok-brace">{'{'}</span>
                  {'\n  '}
                  <span className="tok-key">"organizer"</span>
                  <span className="tok-punct">: </span>
                  <span className="tok-str">"CSE-B Technical Symposium"</span>
                  <span className="tok-punct">,</span>
                  {'\n  '}
                  <span className="tok-key">"edition"</span>
                  <span className="tok-punct">: </span>
                  <span className="tok-str">"WebSling 2026"</span>
                  <span className="tok-punct">,</span>
                  {'\n  '}
                  <span className="tok-key">"motto"</span>
                  <span className="tok-punct">: </span>
                  <span className="tok-str">"Code • Create • Compete"</span>
                  <span className="tok-punct">,</span>
                  {'\n  '}
                  <span className="tok-key">"date"</span>
                  <span className="tok-punct">: </span>
                  <span className="tok-str">"29.12.2026"</span>
                  <span className="tok-punct">,</span>
                  {'\n  '}
                  <span className="tok-key">"venue"</span>
                  <span className="tok-punct">: </span>
                  <span className="tok-str">"F Block"</span>
                  <span className="tok-punct">,</span>
                  {'\n  '}
                  <span className="tok-key">"tracks"</span>
                  <span className="tok-punct">: [</span>
                  {'\n    '}
                  <span className="tok-str">"ZERO SHOT (AI &amp; Prompting)"</span>
                  <span className="tok-punct">,</span>
                  {'\n    '}
                  <span className="tok-str">"SPEC TELEPATHY (Team Web Dev)"</span>
                  <span className="tok-punct">,</span>
                  {'\n    '}
                  <span className="tok-str">"AUTO OPS (ML &amp; Algorithms)"</span>
                  {'\n  '}
                  <span className="tok-punct">],</span>
                  {'\n  '}
                  <span className="tok-key">"status"</span>
                  <span className="tok-punct">: </span>
                  <span className="tok-str">"REGISTRATIONS_OPEN"</span>
                  {'\n'}
                  <span className="tok-brace">{'}'}</span>
                </code>
              </pre>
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
