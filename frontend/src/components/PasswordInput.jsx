import React, { useId, useState } from 'react';

export default function PasswordInput({
  label,
  required = false,
  error = '',
  id: providedId,
  className = '',
  ...props
}) {
  const [show, setShow] = useState(false);
  const generatedId = useId();
  const inputId = providedId || generatedId;
  const errorId = `${inputId}-error`;

  return (
    <div className={`field ${error ? 'has-error' : ''} ${className}`.trim()}>
      <label htmlFor={inputId} className="field-label">
        <span>{label}</span>
        {required && <span className="req-star" aria-hidden="true">*</span>}
      </label>
      <div className="password-wrap">
        <input
          {...props}
          id={inputId}
          type={show ? 'text' : 'password'}
          autoComplete="new-password"
          required={required}
          aria-required={required ? 'true' : undefined}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={error ? errorId : undefined}
        />
        <button
          type="button"
          className="show-password"
          onClick={() => setShow((prev) => !prev)}
          aria-label={show ? `Hide ${label}` : `Show ${label}`}
          aria-pressed={show}
        >
          {show ? 'Hide' : 'Show'}
        </button>
      </div>
      {error && (
        <span id={errorId} className="field-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
