import React, { useCallback, useEffect, useRef, useState } from 'react';

const MUSIC_SRC = '/audio/am-i-dreaming.mp3';
const TARGET_VOLUME = 0.55;
const FADE_IN_MS = 1400;

export default function BackgroundMusic({ enabled = false }) {
  const audioRef = useRef(null);
  const fadeRafRef = useRef(null);
  const userPausedRef = useRef(false);
  const [audioState, setAudioState] = useState('idle'); // 'idle' | 'playing' | 'blocked' | 'paused'

  const cancelFade = useCallback(() => {
    if (fadeRafRef.current) {
      window.cancelAnimationFrame(fadeRafRef.current);
      fadeRafRef.current = null;
    }
  }, []);

  const fadeTo = useCallback((audio, targetVol, durationMs) => {
    cancelFade();
    const startVol = audio.volume;
    const startTime = performance.now();

    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      audio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * progress));
      if (progress < 1) {
        fadeRafRef.current = window.requestAnimationFrame(step);
      } else {
        fadeRafRef.current = null;
      }
    };

    fadeRafRef.current = window.requestAnimationFrame(step);
  }, [cancelFade]);

  const tryPlay = useCallback((withFade = true) => {
    const audio = audioRef.current;
    if (!audio || userPausedRef.current) return;

    if (withFade) {
      audio.volume = 0.02;
    } else {
      audio.volume = TARGET_VOLUME;
    }

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (audioRef.current !== audio) return;
          if (userPausedRef.current) {
            audio.pause();
            return;
          }
          setAudioState('playing');
          if (withFade) {
            fadeTo(audio, TARGET_VOLUME, FADE_IN_MS);
          }
        })
        .catch((err) => {
          if (audioRef.current !== audio) return;
          if (err && err.name === 'AbortError') return;
          if (!userPausedRef.current) {
            setAudioState('blocked');
          }
        });
    } else {
      setAudioState('playing');
      if (withFade) {
        fadeTo(audio, TARGET_VOLUME, FADE_IN_MS);
      }
    }
  }, [fadeTo]);

  useEffect(() => {
    const audio = new Audio(MUSIC_SRC);
    audio.preload = 'auto';
    audio.loop = true;
    audio.volume = 0;
    audioRef.current = audio;

    return () => {
      cancelFade();
      audio.pause();
      audio.src = '';
      audioRef.current = null;
    };
  }, [cancelFade]);

  useEffect(() => {
    if (!enabled) return undefined;

    const startTimer = window.setTimeout(() => {
      tryPlay(true);
    }, 180);

    const unlockOnGesture = (e) => {
      if (userPausedRef.current) return;
      if (e.target instanceof Element && e.target.closest('.bg-music-btn')) {
        return;
      }
      const audio = audioRef.current;
      if (audio && audio.paused) {
        tryPlay(true);
      }
    };

    window.addEventListener('pointerdown', unlockOnGesture, { passive: true });
    window.addEventListener('keydown', unlockOnGesture);

    return () => {
      window.clearTimeout(startTimer);
      window.removeEventListener('pointerdown', unlockOnGesture);
      window.removeEventListener('keydown', unlockOnGesture);
    };
  }, [enabled, tryPlay]);

  const handleToggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (audioState === 'playing') {
      userPausedRef.current = true;
      cancelFade();
      audio.pause();
      setAudioState('paused');
    } else {
      userPausedRef.current = false;
      tryPlay(false);
    }
  }, [audioState, cancelFade, tryPlay]);

  if (!enabled) return null;

  const isPlaying = audioState === 'playing';
  const label = isPlaying
    ? 'Tap to Mute'
    : audioState === 'paused'
    ? 'Tap to Unmute'
    : 'Tap for Music';

  return (
    <button
      type="button"
      className={`bg-music-btn${audioState === 'blocked' ? ' bg-music-btn--pulse' : ''}${isPlaying ? ' bg-music-btn--playing' : ''}`}
      onClick={handleToggle}
      aria-label={isPlaying ? 'Pause background music' : 'Play background music'}
      aria-pressed={isPlaying}
      title={label}
    >
      <span className="bg-music-bars" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span className="bg-music-label">{label}</span>
    </button>
  );
}
