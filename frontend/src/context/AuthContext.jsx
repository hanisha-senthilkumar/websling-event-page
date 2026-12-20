import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import api, { clearCsrfToken, initCsrfToken } from '../api/api';
import { EVENTS_CONFIG } from '../config/events';

const AuthContext = createContext(null);

function buildDefaultEvents() {
  return EVENTS_CONFIG.map((event) => ({ ...event, registered: false }));
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [events, setEvents] = useState(buildDefaultEvents);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventsLoaded, setEventsLoaded] = useState(false);
  const eventsPromiseRef = useRef(null);
  const userRef = useRef(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const prefetchEvents = useCallback(async ({ force = false } = {}) => {
    if (!userRef.current && !force) return null;
    if (eventsPromiseRef.current && !force) {
      return eventsPromiseRef.current;
    }

    setEventsLoading(true);
    const req = api
      .get('/events')
      .then((res) => {
        const nextEvents = res?.events || buildDefaultEvents();
        setEvents(nextEvents);
        setEventsLoaded(true);
        return nextEvents;
      })
      .finally(() => {
        setEventsLoading(false);
        if (eventsPromiseRef.current === req) {
          eventsPromiseRef.current = null;
        }
      });

    eventsPromiseRef.current = req;
    return req;
  }, []);

  useEffect(() => {
    let active = true;
    Promise.allSettled([initCsrfToken(), api.get('/auth/me', { silent401: true })])
      .then(([, meResult]) => {
        if (!active) return;
        if (meResult.status === 'fulfilled' && meResult.value?.user) {
          const authed = meResult.value.user;
          userRef.current = authed;
          setUser(authed);
          prefetchEvents({ force: true }).catch(() => {});
        } else {
          userRef.current = null;
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, [prefetchEvents]);

  const loginSuccess = useCallback(
    (authedUser, { isNewSignup = false } = {}) => {
      userRef.current = authedUser;
      setUser(authedUser);
      if (isNewSignup) {
        eventsPromiseRef.current = null;
        setEvents(buildDefaultEvents());
        setEventsLoaded(true);
        setEventsLoading(false);
      } else {
        setEventsLoaded(false);
        prefetchEvents({ force: true }).catch(() => {});
      }
    },
    [prefetchEvents]
  );

  const upsertCachedRegistration = useCallback((eventId, registration, extras = {}) => {
    if (!eventId || !registration) return;
    setEvents((prev) => {
      const base = prev.length ? prev : buildDefaultEvents();
      return base.map((ev) => {
        if (ev.id !== eventId) return ev;
        const next = {
          ...ev,
          registered: true,
          registration_id: registration.registration_id,
          team_name: registration.team_name,
        };
        if (Array.isArray(extras.coordinators)) {
          next.coordinators = extras.coordinators;
        }
        if (extras.whatsapp_url) {
          next.whatsapp_url = extras.whatsapp_url;
        }
        if ('whatsapp_is_placeholder' in extras) {
          next.whatsapp_is_placeholder = Boolean(extras.whatsapp_is_placeholder);
        }
        return next;
      });
    });
    setEventsLoaded(true);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch (err) {
      if (err?.isNetworkError) {
        try {
          await new Promise((resolve) => setTimeout(resolve, 250));
          await api.post('/auth/logout');
        } catch {
          // Proceed with local session cleanup so transient network hiccups never trap the user.
        }
      } else if (err?.status !== 401) {
        throw err;
      }
    } finally {
      clearCsrfToken();
      eventsPromiseRef.current = null;
      userRef.current = null;
      setUser(null);
      setEvents(buildDefaultEvents());
      setEventsLoaded(false);
      setEventsLoading(false);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        ready,
        events,
        eventsLoading,
        eventsLoaded,
        loginSuccess,
        prefetchEvents,
        upsertCachedRegistration,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
