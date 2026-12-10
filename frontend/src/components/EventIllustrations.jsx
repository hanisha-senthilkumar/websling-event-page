import React from 'react';

export function EventIllustration({ eventId }) {
  if (eventId === 'zero-shot') {
    return (
      <svg className="event-svg" viewBox="0 0 132 104" fill="none" aria-hidden="true">
        {/* Prompt badge */}
        <rect x="42" y="4" width="54" height="14" rx="4" fill="#111115" />
        <text x="48" y="14" fill="#ffffff" fontSize="7" fontFamily="monospace">
          &gt;_ prompt: UI
        </text>
        {/* Tiny spider */}
        <circle cx="20" cy="26" r="5" fill="#111115" />
        <circle cx="20" cy="19" r="3" fill="#c8102e" />
        <path d="M15 22L8 16M15 26L7 26M15 30L9 36M25 22L32 16M25 26L33 26M25 30L31 36" stroke="#111115" strokeWidth="1.5" strokeLinecap="round" />
        {/* AI neural oval */}
        <ellipse cx="44" cy="54" rx="14" ry="18" fill="#111115" stroke="#c8102e" strokeWidth="2" />
        <circle className="svg-pulse-node" cx="40" cy="48" r="2.2" fill="#ff4d6d" />
        <circle className="svg-pulse-node" cx="48" cy="54" r="2.2" fill="#ffffff" />
        <circle className="svg-pulse-node" cx="41" cy="60" r="2.2" fill="#ff4d6d" />
        {/* Dashboard screen */}
        <rect x="70" y="26" width="54" height="62" rx="8" fill="#ffffff" stroke="#111115" strokeWidth="2.4" />
        <rect x="70" y="26" width="54" height="12" rx="6" fill="#111115" />
        <circle cx="77" cy="32" r="2" fill="#c8102e" />
        <circle cx="84" cy="32" r="2" fill="#ffffff" />
        <rect className="svg-bar svg-bar-1" x="78" y="62" width="7" height="16" rx="1.5" fill="#111115" />
        <rect className="svg-bar svg-bar-2" x="88" y="52" width="7" height="26" rx="1.5" fill="#c8102e" />
        <rect className="svg-bar svg-bar-3" x="98" y="57" width="7" height="21" rx="1.5" fill="#111115" />
        <rect className="svg-bar svg-bar-2" x="108" y="47" width="7" height="31" rx="1.5" fill="#c8102e" />
        {/* { AI } pill */}
        <rect x="28" y="80" width="32" height="14" rx="4" fill="#ffffff" stroke="#111115" strokeWidth="1.6" />
        <text x="34" y="90" fill="#c8102e" fontSize="8" fontWeight="700" fontFamily="monospace">
          {'{ AI }'}
        </text>
      </svg>
    );
  }

  if (eventId === 'spec-telepathy') {
    return (
      <svg className="event-svg" viewBox="0 0 132 104" fill="none" aria-hidden="true">
        <path className="svg-sync-arc" d="M24 38C36 16 96 16 108 38" stroke="#c8102e" strokeWidth="1.8" strokeDasharray="3 3" />
        <rect x="52" y="10" width="28" height="14" rx="4" fill="#111115" />
        <text x="58" y="20" fill="#ffffff" fontSize="8" fontFamily="monospace">
          &lt;/&gt;
        </text>
        {/* Left & Right team nodes */}
        <circle className="svg-pulse-node" cx="16" cy="48" r="6" fill="#111115" />
        <path d="M7 66C7 60 25 60 25 66" fill="#c8102e" />
        <circle className="svg-pulse-node" cx="116" cy="48" r="6" fill="#111115" />
        <path d="M107 66C107 60 125 60 125 66" fill="#c8102e" />
        {/* Laptop */}
        <rect x="34" y="34" width="64" height="40" rx="5" fill="#111115" stroke="#c8102e" strokeWidth="1.8" />
        <text x="53" y="58" fill="#c8102e" fontSize="14" fontWeight="800" fontFamily="monospace">
          &lt;/&gt;
        </text>
        <path d="M26 76H106L101 82H31L26 76Z" fill="#111115" />
        {/* TEAM SYNC label */}
        <rect x="40" y="86" width="52" height="14" rx="4" fill="#ffffff" stroke="#111115" strokeWidth="1.6" />
        <text x="45" y="96" fill="#111115" fontSize="7" fontWeight="700" fontFamily="monospace">
          TEAM SYNC
        </text>
      </svg>
    );
  }

  return (
    <svg className="event-svg" viewBox="0 0 132 104" fill="none" aria-hidden="true">
      {/* Split brain: left white wireframe, right crimson filled */}
      <path
        d="M62 20C48 20 38 30 38 42C32 45 30 56 36 62C36 74 47 82 62 82V20Z"
        fill="#ffffff"
        stroke="#111115"
        strokeWidth="2.4"
      />
      <path d="M46 36C52 38 54 44 48 48M44 58C50 58 54 64 49 70" stroke="#111115" strokeWidth="1.8" strokeLinecap="round" />
      <path
        d="M64 20C78 20 88 30 88 42C94 45 96 56 90 62C90 74 79 82 64 82V20Z"
        fill="#c8102e"
        stroke="#111115"
        strokeWidth="2.4"
      />
      {/* Output neural links */}
      <line x1="92" y1="36" x2="114" y2="24" stroke="#111115" strokeWidth="2" />
      <line x1="94" y1="50" x2="118" y2="50" stroke="#111115" strokeWidth="2" />
      <line x1="92" y1="64" x2="114" y2="76" stroke="#111115" strokeWidth="2" />
      <circle className="svg-pulse-node" cx="116" cy="24" r="3.5" fill="#111115" />
      <circle className="svg-pulse-node" cx="120" cy="50" r="3.5" fill="#c8102e" />
      <circle className="svg-pulse-node" cx="116" cy="76" r="3.5" fill="#111115" />
      {/* algo.train() pill */}
      <rect x="34" y="86" width="58" height="14" rx="4" fill="#111115" />
      <text x="40" y="96" fill="#ffffff" fontSize="7" fontFamily="monospace">
        algo.train()
      </text>
    </svg>
  );
}

export function PrizeIcon({ kind }) {
  if (kind === 'gift') {
    return (
      <svg className="prize-svg prize-float" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect x="12" y="26" width="40" height="28" rx="6" fill="#fff5f7" stroke="#c8102e" strokeWidth="2.4" />
        <rect x="9" y="19" width="46" height="9" rx="3" fill="#c8102e" />
        <line x1="32" y1="19" x2="32" y2="54" stroke="#111115" strokeWidth="3" />
        <path d="M32 19C26 19 20 14 23 10C26 7 31 12 32 19Z" fill="#fff" stroke="#c8102e" strokeWidth="2" />
        <path d="M32 19C38 19 44 14 41 10C38 7 33 12 32 19Z" fill="#fff" stroke="#c8102e" strokeWidth="2" />
        <path className="sparkle-twinkle" d="M54 9L55.5 13L59.5 14.5L55.5 16L54 20L52.5 16L48.5 14.5L52.5 13L54 9Z" fill="#c8102e" />
      </svg>
    );
  }

  if (kind === 'trophy') {
    return (
      <svg className="prize-svg prize-float prize-delay-1" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path d="M20 14H44V28C44 35 38.6 40 32 40C25.4 40 20 35 20 28V14Z" fill="#fff5f7" stroke="#c8102e" strokeWidth="2.4" />
        <path d="M20 18H12C12 26 15 30 20 30" stroke="#111115" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M44 18H52C52 26 49 30 44 30" stroke="#111115" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M32 40V49M22 50H42" stroke="#111115" strokeWidth="3" strokeLinecap="round" />
        <path className="sparkle-twinkle" d="M32 20L34 25L39 26L35 29L36 34L32 31L28 34L29 29L25 26L30 25L32 20Z" fill="#c8102e" />
      </svg>
    );
  }

  return (
    <svg className="prize-svg prize-float prize-delay-2" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path
        d="M10 24C13 24 15 26.5 15 29.5C15 32.5 13 35 10 35V44H54V35C51 35 49 32.5 49 29.5C49 26.5 51 24 54 24V16H10V24Z"
        fill="#fff5f7"
        stroke="#c8102e"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <line x1="23" y1="16" x2="23" y2="44" stroke="#111115" strokeWidth="2" strokeDasharray="3 3" />
      <path className="sparkle-twinkle" d="M39 23L41 27.5L46 28L42.2 31.2L43.4 36L39 33.4L34.6 36L35.8 31.2L32 28L37 27.5L39 23Z" fill="#c8102e" />
      <circle cx="15" cy="52" r="2.2" fill="#c8102e" />
      <circle cx="49" cy="10" r="2.2" fill="#111115" />
    </svg>
  );
}
