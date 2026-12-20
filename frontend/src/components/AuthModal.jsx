import React, { useEffect, useRef, useState } from 'react';
import api from '../api/api';
import PasswordInput from './PasswordInput';
import { useToast } from './ToastContext';
import { messageOf, validateLoginForm, validateSignupForm } from '../utils/validation';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function AuthModal({ isOpen, mode = 'login', onModeChange, onClose, onSuccess }) {
  const toast = useToast();
  const modalRef = useRef(null);
  const closeBtnRef = useRef(null);
  const lastFocusedRef = useRef(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setFieldErrors({});
  }, [mode, isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    lastFocusedRef.current = document.activeElement;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      const firstInput = modalRef.current?.querySelector('input');
      (firstInput || closeBtnRef.current)?.focus();
    }, 20);

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!busy) onClose();
        return;
      }
      if (event.key === 'Tab' && modalRef.current) {
        const focusable = Array.from(modalRef.current.querySelectorAll(FOCUSABLE_SELECTOR));
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
      if (lastFocusedRef.current && typeof lastFocusedRef.current.focus === 'function') {
        lastFocusedRef.current.focus();
      }
    };
  }, [isOpen, busy, onClose]);

  if (!isOpen) return null;

  const isRegister = mode === 'register';

  function handleTabSwitch(nextMode) {
    if (busy) return;
    setFieldErrors({});
    onModeChange(nextMode);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;

    const errors = isRegister
      ? validateSignupForm({ email, password, confirm_password: confirmPassword })
      : validateLoginForm({ email, password });

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      if (isRegister && errors.confirm_password === 'Passwords do not match.') {
        toast.error('Passwords do not match.');
      }
      return;
    }

    setBusy(true);
    try {
      if (isRegister) {
        const res = await api.post('/auth/register', {
          email: email.trim(),
          password,
          confirm_password: confirmPassword,
        });
        toast.success(res.message || 'Account created successfully!');
        onSuccess(res.user, true);
      } else {
        const res = await api.post('/auth/login', {
          email: email.trim(),
          password,
        });
        toast.success(res.message || 'Login successful!');
        onSuccess(res.user, false);
      }
    } catch (err) {
      const msg = messageOf(err);
      toast.error(msg);
      if (msg.toLowerCase().includes('email')) {
        setFieldErrors((prev) => ({ ...prev, email: msg }));
      } else if (msg.toLowerCase().includes('password')) {
        setFieldErrors((prev) => ({ ...prev, password: msg }));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="auth-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onClose();
        }
      }}
    >
      <div
        ref={modalRef}
        className="auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
      >
        <button
          ref={closeBtnRef}
          type="button"
          className="modal-close"
          onClick={() => !busy && onClose()}
          aria-label="Close authentication modal"
        >
          ×
        </button>

        {/* Subtle crimson corner spiderwebs matching portal card design */}
        <svg className="auth-web-deco auth-web-tl" viewBox="0 0 260 260" fill="none" aria-hidden="true">
          <g stroke="#e01b3d" strokeWidth="2.2" strokeLinecap="round">
            <line x1="0" y1="0" x2="250" y2="38" />
            <line x1="0" y1="0" x2="222" y2="112" />
            <line x1="0" y1="0" x2="170" y2="176" />
            <line x1="0" y1="0" x2="104" y2="226" />
            <line x1="0" y1="0" x2="34" y2="252" />
            <path d="M58 9 Q48 34 26 48 Q16 56 8 58" />
            <path d="M112 17 Q96 64 56 96 Q34 112 15 114" />
            <path d="M168 26 Q142 96 86 142 Q52 168 22 172" />
            <path d="M222 34 Q188 128 118 186 Q72 222 28 228" />
          </g>
        </svg>
        <svg className="auth-web-deco auth-web-br" viewBox="0 0 220 220" fill="none" aria-hidden="true">
          <g stroke="#e01b3d" strokeWidth="1.9" strokeLinecap="round" strokeOpacity="0.85">
            <line x1="220" y1="220" x2="20" y2="188" />
            <line x1="220" y1="220" x2="54" y2="122" />
            <line x1="220" y1="220" x2="106" y2="66" />
            <line x1="220" y1="220" x2="162" y2="24" />
            <path d="M160 211 Q166 184 190 162 Q204 148 214 142" />
            <path d="M108 202 Q122 154 156 116 Q184 86 206 72" />
            <path d="M56 194 Q78 126 126 74 Q162 36 198 18" />
          </g>
        </svg>

        <div className="modal-header-row">
          <div className="modal-hex-badge" aria-hidden="true">
            <img
              src="/cursors/spider-emblem-dark.svg"
              alt=""
              width="34"
              height="34"
              className="spider-emblem-img"
            />
          </div>
          <div className="modal-header-copy">
            <span className="modal-eyebrow">WEBSLING 2026 PORTAL</span>
            <h2 id="auth-modal-title" className="modal-heading">
              {isRegister ? 'Create Account' : 'Welcome Back'}
            </h2>
          </div>
        </div>
        <p className="modal-subtitle">
          {isRegister
            ? 'Create your student account to explore events and register your 3-member squad.'
            : 'Sign in with your student account to enter the WebSling arena and register your squad.'}
        </p>

        <div className="pill-tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={isRegister}
            className={`pill-tab ${isRegister ? 'active' : ''}`}
            onClick={() => handleTabSwitch('register')}
          >
            Sign Up
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!isRegister}
            className={`pill-tab ${!isRegister ? 'active' : ''}`}
            onClick={() => handleTabSwitch('login')}
          >
            Log In
          </button>
        </div>

        <form onSubmit={handleSubmit} className="stack-form" noValidate>
          <div className={`field ${fieldErrors.email ? 'has-error' : ''}`}>
            <label htmlFor="auth-email" className="field-label">
              <span>Email</span>
              <span className="req-star" aria-hidden="true">*</span>
            </label>
            <input
              id="auth-email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
              }}
              placeholder="you@college.edu"
              autoComplete="off"
              required
              aria-required="true"
              aria-invalid={fieldErrors.email ? 'true' : 'false'}
              aria-describedby={fieldErrors.email ? 'auth-email-error' : undefined}
            />
            {fieldErrors.email && (
              <span id="auth-email-error" className="field-error" role="alert">
                {fieldErrors.email}
              </span>
            )}
          </div>

          <PasswordInput
            label="Password"
            name="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: '' }));
            }}
            placeholder={isRegister ? 'Minimum 8 characters' : 'Enter your password'}
            required
            minLength={8}
            error={fieldErrors.password}
          />

          {isRegister && (
            <PasswordInput
              label="Confirm Password"
              name="confirm_password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (fieldErrors.confirm_password) {
                  setFieldErrors((p) => ({ ...p, confirm_password: '' }));
                }
              }}
              placeholder="Re-enter your password"
              required
              minLength={8}
              error={fieldErrors.confirm_password}
            />
          )}

          <button type="submit" className="button primary full modal-submit" disabled={busy}>
            {busy ? (
              <>
                <span className="spinner" aria-hidden="true" />
                <span>{isRegister ? 'Creating account…' : 'Signing in…'}</span>
              </>
            ) : (
              <>
                <span>{isRegister ? 'Create account' : 'Log in'}</span>
                <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path
                    d="M4 10H16M16 10L11 5M16 10L11 15"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </>
            )}
          </button>
        </form>

        <p className="modal-footer-meta">
          I Year • Zero Shot &nbsp;|&nbsp; II Year • Spec Telepathy &nbsp;|&nbsp; III Year • Auto Ops
        </p>
      </div>
    </div>
  );
}
