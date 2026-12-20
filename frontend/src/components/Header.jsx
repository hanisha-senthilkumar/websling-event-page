import React from 'react';
import { Link } from 'react-router-dom';

export default function Header({ user, onLogout, loggingOut = false }) {
  return (
    <header className="dash-topbar">
      <Link className="brand brand-light" to="/events" aria-label="WebSling 2026 Events">
        <span className="spider-mark-badge" aria-hidden="true">
          <img
            src="/cursors/spider-emblem-dark.svg"
            alt=""
            width="24"
            height="24"
            className="spider-emblem-img"
          />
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
