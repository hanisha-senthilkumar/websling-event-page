import React from 'react';

export default function SkylineBackground() {
  return (
    <div className="hero-backdrop-art" aria-hidden="true">
      {/* Left-side sweeping black + crimson wave */}
      <svg
        className="hero-corner-tl"
        viewBox="0 0 420 720"
        preserveAspectRatio="none"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          className="hero-wave-crimson"
          d="M0 0H412C338 56 244 166 196 314C174 382 194 426 150 492C106 558 44 624 0 688V0Z"
          fill="#c8102e"
        />
        <path
          className="hero-wave-black"
          d="M0 0H384C310 54 216 162 168 310C146 378 166 420 122 484C78 548 22 608 0 656V0Z"
          fill="#0d0d11"
        />
      </svg>

      {/* Top-right spider web */}
      <svg className="corner-web corner-web-tr" viewBox="0 0 340 340" fill="none">
        <g stroke="#b98a94" strokeOpacity="0.48" strokeWidth="1.3">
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

      {/* City skyline silhouette */}
      <svg
        className="skyline-svg"
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M0 120V82H38V56H74V78H106V44H144V70H174V54H210V84H244V38H278V26H298V38H326V76H368V52H404V86H442V40H484V66H516V48H556V80H598V30H642V64H682V46H724V78H764V20H796V56H836V42H880V76H922V34H968V68H1012V48H1056V84H1098V38H1136V18H1158V38H1194V70H1234V44H1278V74H1318V50H1360V80H1402V54H1440V120H0Z"
          fill="#e3e6ee"
        />
      </svg>

      {/* Bottom sweeping black + crimson ribbons */}
      <svg
        className="hero-bottom-waves"
        viewBox="0 0 1440 110"
        preserveAspectRatio="none"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path d="M0 24C185 32 345 78 510 110H0V24Z" fill="#c8102e" />
        <path d="M0 42C175 48 330 88 475 110H0V42Z" fill="#0d0d11" />
        <path d="M1440 20C1245 34 1085 78 920 110H1440V20Z" fill="#c8102e" />
        <path d="M1440 38C1255 48 1105 88 960 110H1440V38Z" fill="#0d0d11" />
      </svg>
    </div>
  );
}
