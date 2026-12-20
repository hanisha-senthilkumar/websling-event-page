import React from 'react';
import AnimatedTitle from './AnimatedTitle';
import SkylineBackground from './SkylineBackground';
import SwingingSpider from './SwingingSpider';
import TypewriterText from './TypewriterText';

export default function Hero({ onRegisterClick, onLoginClick }) {
  function scrollDown() {
    const target = document.getElementById('symposium-overview');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  return (
    <section className="hero" aria-label="WebSling 2026 Hero">
      <SkylineBackground />

      {/* Top-left KSR College of Engineering brand mark inside dark corner curve */}
      <div className="hero-top-brand">
        <a href="/" className="brand brand-corner" aria-label="KSR College of Engineering — WebSling 2026 Home">
          <span className="hex-spider-badge" aria-hidden="true">
            <img
              src="/cursors/spider-emblem-dark.svg"
              alt=""
              width="25"
              height="25"
              className="spider-emblem-img"
            />
          </span>
          <span className="brand-corner-text">
            <b>KSR</b>
            <em>COLLEGE OF ENGINEERING</em>
          </span>
        </a>
      </div>

      {/* Swinging crimson spider hanging in top-right moonlit web corner */}
      <SwingingSpider
        className="spider-corner"
        duration="5.2s"
        delay="-0.6s"
        baseLength={58}
        stretch={38}
        size={48}
        variant="red"
      />

      <div className="hero-content">
        <span className="eyebrow">
          <svg className="eyebrow-spark" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M8 1L9.8 6.2L15 8L9.8 9.8L8 15L6.2 9.8L1 8L6.2 6.2L8 1Z" fill="#c8102e" />
          </svg>
          <span>III CSE-B presents</span>
        </span>

        <AnimatedTitle />

        <TypewriterText text="Code • Create • Compete" />

        <div className="hero-actions">
          <button type="button" className="button primary hero-cta" onClick={onRegisterClick}>
            <span>Register Now</span>
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path
                d="M4 10H16M16 10L11 5M16 10L11 15"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          <button type="button" className="button secondary hero-login-btn" onClick={onLoginClick}>
            Login
          </button>
        </div>

        <button
          type="button"
          className="scroll-cue"
          onClick={scrollDown}
          aria-label="Scroll down to symposium overview"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M12 5V19M12 19L6 13M12 19L18 13"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </section>
  );
}
