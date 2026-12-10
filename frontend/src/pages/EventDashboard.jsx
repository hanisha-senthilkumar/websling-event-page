import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import EventCard from '../components/EventCard';
import Footer from '../components/Footer';
import GiftsPrizesSection from '../components/GiftsPrizesSection';
import Header from '../components/Header';
import { useToast } from '../components/ToastContext';
import { useAuth } from '../context/AuthContext';
import { messageOf } from '../utils/validation';

export default function EventDashboard({ user: userProp, onLogout: onLogoutProp }) {
  const navigate = useNavigate();
  const toast = useToast();
  const {
    user: ctxUser,
    events,
    eventsLoading,
    eventsLoaded,
    prefetchEvents,
    logout: ctxLogout,
  } = useAuth();

  const user = userProp ?? ctxUser;
  const onLogout = onLogoutProp ?? ctxLogout;
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (eventsLoaded) return undefined;
    let active = true;
    prefetchEvents().catch((err) => {
      if (!active) return;
      toast.error(messageOf(err));
    });
    return () => {
      active = false;
    };
  }, [eventsLoaded, prefetchEvents, toast]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await onLogout();
      toast.success('Logged out successfully.');
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setLoggingOut(false);
    }
  }

  const statusLoading = eventsLoading && !eventsLoaded;

  return (
    <div className="dashboard-shell">
      <Header user={user} onLogout={handleLogout} loggingOut={loggingOut} />

      <main className="dashboard">
        <header className="dash-head">
          <div>
            <span className="eyebrow">WEBSLING 2026</span>
            <h1>Choose your event.</h1>
            <p className="muted">
              Signed in as <strong>{user?.email}</strong>. Register your team of 3 and get ready to compete.
            </p>
          </div>
        </header>

        <section className="event-grid" aria-label="Technical Events">
          {events.map((event) => (
            <EventCard key={event.id} event={event} statusLoading={statusLoading} />
          ))}
        </section>

        <GiftsPrizesSection />
      </main>

      <Footer />
    </div>
  );
}
