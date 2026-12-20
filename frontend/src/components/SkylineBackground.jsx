import React from 'react';

export default function SkylineBackground() {
  return (
    <div className="hero-backdrop-art" aria-hidden="true">
      {/* Extra hero vignette so centered title pops sharply over Spider-City */}
      <div className="spidercity-scrim" />

      {/* Delicate moonlit top-right spider web */}
      <svg className="corner-web corner-web-tr" viewBox="0 0 340 340" fill="none">
        <g stroke="#cfe8ff" strokeOpacity="0.24" strokeWidth="1.2">
          <line x1="340" y1="0" x2="12" y2="34" />
          <line x1="340" y1="0" x2="48" y2="145" />
          <line x1="340" y1="0" x2="128" y2="245" />
          <line x1="340" y1="0" x2="225" y2="315" />
          <line x1="340" y1="0" x2="312" y2="338" />
          <path d="M275 0C268 42 292 78 340 90" />
          <path d="M208 0C198 76 244 138 340 160" />
          <path d="M138 0C130 112 198 202 340 232" />
          <path d="M68 0C62 150 156 264 340 302" />
        </g>
      </svg>
    </div>
  );
}
