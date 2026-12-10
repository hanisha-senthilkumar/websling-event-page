import React, { useEffect, useState } from 'react';

export default function TypewriterText({
  text = 'Code • Create • Compete',
  typeSpeed = 72,
  eraseSpeed = 42,
  holdMs = 1750,
  pauseMs = 450,
  className = '',
}) {
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const [displayed, setDisplayed] = useState(() => (reducedMotion ? text : ''));
  const [phase, setPhase] = useState('typing');

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event) => setReducedMotion(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setDisplayed(text);
      return undefined;
    }

    let timer;
    if (phase === 'typing') {
      if (displayed.length < text.length) {
        timer = window.setTimeout(() => {
          setDisplayed(text.slice(0, displayed.length + 1));
        }, typeSpeed);
      } else {
        timer = window.setTimeout(() => setPhase('erasing'), holdMs);
      }
    } else if (phase === 'erasing') {
      if (displayed.length > 0) {
        timer = window.setTimeout(() => {
          setDisplayed(text.slice(0, displayed.length - 1));
        }, eraseSpeed);
      } else {
        timer = window.setTimeout(() => setPhase('typing'), pauseMs);
      }
    }

    return () => window.clearTimeout(timer);
  }, [displayed, eraseSpeed, holdMs, pauseMs, phase, reducedMotion, text, typeSpeed]);

  return (
    <p className={`tagline typewriter ${className}`.trim()} aria-label={text}>
      <span aria-hidden="true">
        {displayed.split('').map((ch, idx) =>
          ch === '•' ? (
            <span key={idx} className="tagline-dot">
              {ch}
            </span>
          ) : (
            <React.Fragment key={idx}>{ch}</React.Fragment>
          )
        )}
      </span>
      {!reducedMotion && <span className="typewriter-caret" aria-hidden="true">|</span>}
    </p>
  );
}
