import React from 'react';

const WEB_LETTERS = ['W', 'e', 'b'];
const SLING_LETTERS = ['S', 'l', 'i', 'n', 'g'];
const YEAR_LETTERS = ['2', '0', '2', '6'];

export default function AnimatedTitle() {
  return (
    <div className="animated-title-wrap">
      <h1 className="hero-title" aria-label="WebSling 2026">
        <span className="title-word-orbit">
          <svg
            className="orbit-swoosh-ring"
            viewBox="0 0 760 185"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <path
              className="swoosh-path-black"
              d="M552 24C658 10 726 14 726 34C726 60 626 96 502 120"
              stroke="#0d0d11"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <path
              className="swoosh-path-crimson"
              d="M44 114C14 142 54 166 208 162C414 156 654 100 714 44C726 32 700 18 572 26"
              stroke="#c8102e"
              strokeWidth="6.5"
              strokeLinecap="round"
            />
            <circle cx="52" cy="110" r="4.5" fill="#c8102e" />
          </svg>

          <span className="title-word">
            <span className="word-black">
              {WEB_LETTERS.map((ch, idx) => (
                <span
                  key={`w-${idx}`}
                  className="reveal-letter"
                  style={{ animationDelay: `${idx * 55}ms` }}
                  aria-hidden="true"
                >
                  {ch}
                </span>
              ))}
            </span>
            <span className="word-crimson">
              {SLING_LETTERS.map((ch, idx) => (
                <span
                  key={`s-${idx}`}
                  className="reveal-letter sling-shimmer"
                  style={{ animationDelay: `${(idx + WEB_LETTERS.length) * 55}ms` }}
                  aria-hidden="true"
                >
                  {ch}
                </span>
              ))}
            </span>
          </span>
        </span>

        <span className="title-year">
          {YEAR_LETTERS.map((ch, idx) => (
            <span
              key={`y-${idx}`}
              className="reveal-letter"
              style={{ animationDelay: `${(idx + 8) * 55}ms` }}
              aria-hidden="true"
            >
              {ch}
            </span>
          ))}
        </span>
      </h1>
    </div>
  );
}
