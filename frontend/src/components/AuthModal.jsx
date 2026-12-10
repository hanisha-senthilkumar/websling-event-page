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

        <div className="modal-brand-icon" aria-hidden="true">
          <svg width="34" height="34" viewBox="0 0 36 36" fill="none">
            <circle cx="18" cy="18" r="17" fill="#fff0f2" stroke="#ffd1d9" />
            <path
              d="M18 8V28M9.5 13L26.5 23M26.5 13L9.5 23"
              stroke="#c8102e"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          </svg>
        </div>

        <span className="modal-eyebrow">YOUR TEAM STARTS HERE</span>
        <h2 id="auth-modal-title" className="modal-heading">
          Welcome to <span>WebSling.</span>
        </h2>

        <div className="pill-tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={!isRegister}
            className={`pill-tab ${!isRegister ? 'active' : ''}`}
            onClick={() => handleTabSwitch('login')}
          >
            Log in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isRegister}
            className={`pill-tab ${isRegister ? 'active' : ''}`}
            onClick={() => handleTabSwitch('register')}
          >
            Create account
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
      </div>
    </div>
  );
}
