import React from 'react';
import AnimatedTitle from './AnimatedTitle';
import SkylineBackground from './SkylineBackground';
import SwingingSpider from './SwingingSpider';
import TypewriterText from './TypewriterText';

export default function Hero({ onRegisterClick, onLoginClick }) {
  function scrollDown() {
    const target = document.getElementById('symposium-overview');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  }

  return (
    <section className="hero" aria-label="WebSling 2026 Hero">
      <SkylineBackground />

      {/* Top-left small WebSling 2026 logo inside dark corner curve (no nav links) */}
      <div className="hero-top-brand">
        <a href="/" className="brand brand-corner" aria-label="WebSling 2026 Home">
          <span className="hex-spider-badge" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="14" r="3.4" fill="#111115" />
              <circle cx="12" cy="9" r="2.2" fill="#111115" />
              <path d="M11 12.6H13L12 14L13 15.4H11L12 14L11 12.6Z" fill="#c8102e" />
              <path d="M9 10L5 7M9 12L4 12M9 14L5 17M15 10L19 7M15 12L20 12M15 14L19 17" stroke="#111115" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </span>
          <span className="brand-corner-text">
            <b>WebSling</b>
            <em>2026</em>
          </span>
        </a>
      </div>

      {/* Swinging spider hanging in top-right web corner */}
      <SwingingSpider
        className="spider-corner"
        duration="5.2s"
        delay="-0.6s"
        baseLength={58}
        stretch={38}
        size={48}
      />

      <div className="hero-content">
        <span className="eyebrow">
          <svg className="eyebrow-spark" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M8 1L9.8 6.2L15 8L9.8 9.8L8 15L6.2 9.8L1 8L6.2 6.2L8 1Z" fill="#c8102e" />
          </svg>
          <span>CSE-B presents</span>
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
