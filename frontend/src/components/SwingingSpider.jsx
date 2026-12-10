import React from 'react';

export default function SwingingSpider({
  className = '',
  duration = '5.2s',
  delay = '0s',
  baseLength = 76,
  stretch = 42,
  size = 44,
}) {
  const style = {
    '--spider-duration': duration,
    '--spider-delay': delay,
    '--thread-base': `${baseLength}px`,
    '--thread-stretch': `${stretch}px`,
  };

  return (
    <div className={`swinging-spider ${className}`.trim()} style={style} aria-hidden="true">
      <div className="spider-rig">
        <div className="spider-thread" />
        <svg
          className="spider-svg"
          width={size}
          height={size}
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Left legs */}
          <path d="M24 27L13 18L7 25" stroke="#18181f" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M23 32L10 30L5 39" stroke="#18181f" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M24 37L12 42L8 51" stroke="#18181f" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M27 41L19 51L17 59" stroke="#18181f" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          {/* Right legs */}
          <path d="M40 27L51 18L57 25" stroke="#18181f" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M41 32L54 30L59 39" stroke="#18181f" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M40 37L52 42L56 51" stroke="#18181f" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M37 41L45 51L47 59" stroke="#18181f" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          {/* Abdomen + Cephalothorax */}
          <ellipse cx="32" cy="39" rx="10" ry="12" fill="#18181f" />
          <circle cx="32" cy="24" r="6.5" fill="#18181f" />
          {/* Crimson hourglass accent */}
          <path d="M29 35H35L32 39L35 43H29L32 39L29 35Z" fill="#c8102e" />
          {/* Eyes */}
          <circle cx="29.6" cy="22" r="1.4" fill="#ffffff" />
          <circle cx="34.4" cy="22" r="1.4" fill="#ffffff" />
        </svg>
      </div>
    </div>
  );
}
