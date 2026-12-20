import React, { useCallback, useEffect, useRef, useState } from 'react';

const FADE_DURATION_MS = 550;
const SAFETY_TIMEOUT_MS = 12000;
const SOUNDTRACK_SRC = '/intro/intro-soundtrack.wav';
const DEFAULT_VOLUME = 1.0;

function fadeOutAndStop(audio, durationMs = 220) {
  if (!audio) return;
  const startVol = audio.volume;
  const startTime = performance.now();

  const step = (now) => {
    const progress = Math.min(1, (now - startTime) / durationMs);
    audio.volume = Math.max(0, startVol * (1 - progress));
    if (progress < 1 && !audio.paused) {
      window.requestAnimationFrame(step);
    } else {
      audio.pause();
      audio.currentTime = 0;
    }
  };

  window.requestAnimationFrame(step);
}

export default function IntroAnimation({ onFinish }) {
  const iframeRef = useRef(null);
  const audioRef = useRef(null);
  const introApiRef = useRef(null);
  const onFinishRef = useRef(onFinish);
  const finishedRef = useRef(false);
  const completedNaturallyRef = useRef(false);
  const fadeTimerRef = useRef(null);
  const safetyTimerRef = useRef(null);
  const syncRafRef = useRef(null);
  const phaseRef = useRef('checking');

  // 'checking' | 'gate' | 'playing' | 'fading'
  const [phase, setPhase] = useState('checking');

  const updatePhase = useCallback((next) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  const clearSafetyTimer = useCallback(() => {
    if (safetyTimerRef.current) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const triggerExit = useCallback((natural = false) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    completedNaturallyRef.current = natural;
    clearSafetyTimer();

    if (syncRafRef.current) {
      window.cancelAnimationFrame(syncRafRef.current);
      syncRafRef.current = null;
    }

    const audio = audioRef.current;
    if (audio && !natural) {
      fadeOutAndStop(audio, 220);
    }

    updatePhase('fading');
    fadeTimerRef.current = window.setTimeout(() => {
      onFinishRef.current?.();
    }, FADE_DURATION_MS);
  }, [clearSafetyTimer, updatePhase]);

  const armSafetyTimer = useCallback(() => {
    clearSafetyTimer();
    safetyTimerRef.current = window.setTimeout(() => triggerExit(true), SAFETY_TIMEOUT_MS);
  }, [clearSafetyTimer, triggerExit]);

  const syncAudioToIntroStart = useCallback(() => {
    if (syncRafRef.current) {
      window.cancelAnimationFrame(syncRafRef.current);
      syncRafRef.current = null;
    }

    const waitForStart = () => {
      if (finishedRef.current || phaseRef.current !== 'playing') return;
      const api = introApiRef.current;
      const audio = audioRef.current;
      if (!api || !audio) return;

      const t = api.getState?.()?.time;
      if (typeof t === 'number' && t > 0.001) {
        if (Math.abs(audio.currentTime - t) > 0.14) {
          try {
            audio.currentTime = t;
          } catch {
            // Ignore seek errors before metadata loads
          }
        }
        return;
      }
      syncRafRef.current = window.requestAnimationFrame(waitForStart);
    };

    syncRafRef.current = window.requestAnimationFrame(waitForStart);
  }, []);

  const startIntroWithSound = useCallback((fromGesture = false) => {
    const audio = audioRef.current;
    const intro = introApiRef.current;
    if (!audio || finishedRef.current) return;

    audio.muted = false;
    audio.volume = DEFAULT_VOLUME;

    if (fromGesture) {
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore seek errors before metadata loads
      }
    }

    const playPromise = audio.play();
    const onAllowed = () => {
      if (audioRef.current !== audio || finishedRef.current) return;
      updatePhase('playing');
      armSafetyTimer();
      if (intro) {
        if (fromGesture && typeof intro.replay === 'function') {
          intro.replay();
        } else if (typeof intro.play === 'function') {
          intro.play();
        }
        syncAudioToIntroStart();
      }
    };

    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(onAllowed)
        .catch((err) => {
          if (audioRef.current !== audio || finishedRef.current) return;
          if (err && err.name === 'AbortError') return;
          // Autoplay blocked — hold the intro until user taps Enter so it ALWAYS plays with sound.
          if (intro && typeof intro.pause === 'function') {
            intro.pause();
          }
          updatePhase('gate');
        });
    } else {
      onAllowed();
    }
  }, [armSafetyTimer, syncAudioToIntroStart, updatePhase]);

  const handleLoad = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    const intro = win?.WebslingIntro || win?.KestrelIntro;
    if (!intro) return;

    introApiRef.current = intro;
    if (typeof intro.onComplete === 'function') {
      intro.onComplete(() => triggerExit(true));
    }

    if (phaseRef.current === 'playing') {
      if (typeof intro.replay === 'function') {
        intro.replay();
      }
      syncAudioToIntroStart();
    } else if (typeof intro.pause === 'function') {
      // Keep animation paused at frame 0 until audio is confirmed playing
      intro.pause();
    }
  }, [syncAudioToIntroStart, triggerExit]);

  useEffect(() => {
    const audio = new Audio(SOUNDTRACK_SRC);
    audio.preload = 'auto';
    audio.muted = false;
    audio.volume = DEFAULT_VOLUME;
    audioRef.current = audio;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Immediately try starting with sound ON. If blocked by browser autoplay policy,
    // pause on the branded "Enter WebSling" gate — never play the intro silently.
    startIntroWithSound(false);

    return () => {
      clearSafetyTimer();
      if (syncRafRef.current) {
        window.cancelAnimationFrame(syncRafRef.current);
        syncRafRef.current = null;
      }
      if (fadeTimerRef.current) {
        window.clearTimeout(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
      if (!completedNaturallyRef.current) {
        audio.pause();
        audio.currentTime = 0;
      }
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
      document.body.style.overflow = prevOverflow;
    };
  }, [clearSafetyTimer, startIntroWithSound]);

  useEffect(() => {
    if (phase !== 'gate') return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        startIntroWithSound(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, startIntroWithSound]);

  const showGate = phase === 'gate';

  return (
    <div
      className={`intro-overlay${phase === 'fading' ? ' intro-overlay--fading' : ''}`}
      role="dialog"
      aria-label="WebSling 2026 intro animation"
    >
      <iframe
        ref={iframeRef}
        src="/intro/index.html"
        title="WebSling Intro Animation"
        className="intro-iframe"
        onLoad={handleLoad}
        onError={() => triggerExit(false)}
        allow="autoplay"
      />

      {showGate && (
        <div className="intro-gate">
          <img
            src="/cursors/spider-emblem-red.svg"
            alt=""
            width="78"
            height="78"
            className="intro-gate-spider"
            aria-hidden="true"
          />
          <p className="intro-gate-eyebrow">III CSE-B Technical Symposium</p>
          <h1 className="intro-gate-title">
            Web<span>Sling</span> 2026
          </h1>
          <button
            type="button"
            className="intro-enter-btn"
            onClick={() => startIntroWithSound(true)}
          >
            <span aria-hidden="true">▶</span>
            <span>Enter WebSling</span>
          </button>
        </div>
      )}

      {phase === 'playing' && (
        <button
          type="button"
          className="intro-skip-btn"
          onClick={() => triggerExit(false)}
        >
          Skip Intro
        </button>
      )}
    </div>
  );
}
