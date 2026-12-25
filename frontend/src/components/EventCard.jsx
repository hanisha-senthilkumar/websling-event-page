import React from 'react';
import { Link } from 'react-router-dom';
import { EventIllustration } from './EventIllustrations';

const FLOAT_CLASSES = {
  'zero-shot': 'float-card-1',
  'spec-telepathy': 'float-card-2',
  'auto-ops': 'float-card-3',
};

function SplitEventTitle({ name }) {
  const parts = String(name || '').split(' ');
  const first = parts[0] || '';
  const rest = parts.slice(1).join(' ');
  return (
    <h2>
      <span className="card-title-black">{first}</span>
      {rest && <span className="card-title-crimson">{rest}</span>}
    </h2>
  );
}

export default function EventCard({ event, statusLoading = false }) {
  const floatClass = FLOAT_CLASSES[event.id] || 'float-card-1';
  const isBlackTheme = event.id === 'spec-telepathy';
  const isComingSoon = Boolean(event.coming_soon || event.comingSoon);
  const isClosed = Boolean(event.registration_closed || event.registrationClosed);
  const targetRoute = `/events/${event.id}/register`;

  return (
    <div className={`event-card-float ${floatClass}`}>
      <article className={`event-card ${isBlackTheme ? 'event-card-dark-accent' : ''}`}>
        {/* Subtle radial web watermark in top-right */}
        <svg className="card-web-watermark" viewBox="0 0 150 150" fill="none" aria-hidden="true">
          <g stroke={isBlackTheme ? '#111115' : '#e01b3d'} strokeOpacity={isBlackTheme ? '0.11' : '0.14'} strokeWidth="1.2">
            <line x1="150" y1="0" x2="10" y2="30" />
            <line x1="150" y1="0" x2="36" y2="86" />
            <line x1="150" y1="0" x2="86" y2="128" />
            <line x1="150" y1="0" x2="132" y2="146" />
            <path d="M110 0C106 28 122 46 150 52" />
            <path d="M70 0C66 48 96 82 150 92" />
            <path d="M32 0C28 68 72 118 150 130" />
          </g>
        </svg>

        {event.id === 'zero-shot' && (
          <img
            src="/cursors/spider-emblem-dark.svg"
            alt=""
            width="34"
            height="34"
            className="card-corner-spider spider-emblem-img"
            aria-hidden="true"
          />
        )}

        <span className="corner-triangle corner-tr" aria-hidden="true" />
        <span className="corner-triangle corner-bl" aria-hidden="true" />

        <span className={`event-category ${isBlackTheme ? 'cat-black' : ''}`}>
          {event.category}
        </span>

        <div className="card-header-row">
          <SplitEventTitle name={event.name} />
          <div className="event-art">
            <EventIllustration eventId={event.id} />
          </div>
        </div>

        {isComingSoon ? (
          <div className="event-coming-soon">
            <span className="coming-soon-pill">COMING SOON</span>
            <p>{event.announcement || 'Will be announced soon.'}</p>
          </div>
        ) : (
          <>
            <p className="event-description">{event.description}</p>

            <div className="event-meta">
              <div className="meta-row">
                <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <rect x="3" y="4" width="14" height="13" rx="2.5" stroke="#c8102e" strokeWidth="1.8" />
                  <line x1="3" y1="8.5" x2="17" y2="8.5" stroke="#c8102e" strokeWidth="1.8" />
                  <line x1="7" y1="2.5" x2="7" y2="5.5" stroke="#111115" strokeWidth="1.8" strokeLinecap="round" />
                  <line x1="13" y1="2.5" x2="13" y2="5.5" stroke="#111115" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                <span>Date: {event.date}</span>
              </div>
              <div className="meta-row">
                <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <circle cx="10" cy="10" r="7" stroke="#c8102e" strokeWidth="1.8" />
                  <path d="M10 6V10.2L13 12" stroke="#111115" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                <span>Timing: {event.timing}</span>
              </div>
              <div className="meta-row">
                <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path
                    d="M10 17C10 17 15.5 12.2 15.5 8.2C15.5 5.1 13 2.8 10 2.8C7 2.8 4.5 5.1 4.5 8.2C4.5 12.2 10 17 10 17Z"
                    stroke="#c8102e"
                    strokeWidth="1.8"
                  />
                  <circle cx="10" cy="8.2" r="2" fill="#111115" />
                </svg>
                <span>Venue: {event.venue}</span>
              </div>
            </div>

            {event.registered && Array.isArray(event.coordinators) && (
              <div className="coordinators-card-box">
                <strong>Coordinators</strong>
                {event.coordinators.map((coord, idx) => (
                  <p key={idx}>
                    <span>{coord.name}</span>
                    {' — '}
                    {coord.tel ? (
                      <a className="tel-link" href={`tel:${coord.tel}`}>
                        {coord.phone}
                      </a>
                    ) : (
                      <span className="muted-inline">{coord.phone}</span>
                    )}
                  </p>
                ))}
              </div>
            )}

            <div className="event-actions">
              {statusLoading ? (
                <button
                  type="button"
                  className={`button ${isBlackTheme ? 'dark-btn' : 'primary'}`}
                  disabled
                >
                  <span className="spinner" aria-hidden="true" />
                  <span>Checking status…</span>
                </button>
              ) : isClosed ? (
                <>
                  <span className="registration-closed-badge" role="status">
                    Registration Closed
                  </span>
                  {event.registered && (
                    <Link
                      className={`button ${isBlackTheme ? 'dark-btn' : 'primary'}`}
                      to={targetRoute}
                    >
                      <span>View / Edit Team</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  )}
                </>
              ) : (
                <Link
                  className={`button ${isBlackTheme ? 'dark-btn' : 'primary'}`}
                  to={targetRoute}
                >
                  <span>{event.registered ? 'View / Edit Team' : 'Register'}</span>
                  <span aria-hidden="true">→</span>
                </Link>
              )}

              {event.registered && event.whatsapp_url && (
                <a
                  className="button secondary whatsapp-btn"
                  href={event.whatsapp_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Join WhatsApp Group
                </a>
              )}

              {event.registered && !event.whatsapp_url && event.whatsapp_is_placeholder && (
                <span className="placeholder-note">WhatsApp group link coming soon</span>
              )}
            </div>
          </>
        )}
      </article>
    </div>
  );
}
