import React from 'react';
import { Link } from 'react-router-dom';

export default function Header({ user, onLogout, loggingOut = false }) {
  return (
    <header className="dash-topbar">
      <Link className="brand brand-light" to="/events" aria-label="WebSling 2026 Events">
        <span className="spider-mark-badge" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 3V21M5 7L19 17M19 7L5 17"
              stroke="#c8102e"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        </span>
        <span className="brand-text">
          <b>WebSling</b>
          <em>2026</em>
        </span>
      </Link>

      {user && (
        <div className="dash-topbar-actions">
          <span className="user-pill" title={user.email}>
            {user.email}
          </span>
          <button
            type="button"
            className="button secondary small-btn"
            onClick={onLogout}
            disabled={loggingOut}
          >
            {loggingOut ? 'Logging out…' : 'Logout'}
          </button>
        </div>
      )}
    </header>
  );
}
