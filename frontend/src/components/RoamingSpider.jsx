import React, { useEffect, useRef } from 'react';

const TRAIL_MAX_POINTS = 34;
const TRAIL_LIFETIME_MS = 2200;

// Perimeter + scenic cross-page anchors (normalized 0..1 of viewport)
// Keeps the spider roaming freely across the landing page while favoring
// readable open space around the hero text and overview card.
const WAYPOINTS = [
  { x: 0.14, y: 0.22 },
  { x: 0.30, y: 0.14 },
  { x: 0.62, y: 0.13 },
  { x: 0.84, y: 0.20 },
  { x: 0.90, y: 0.40 },
  { x: 0.86, y: 0.66 },
  { x: 0.78, y: 0.82 },
  { x: 0.56, y: 0.86 },
  { x: 0.32, y: 0.84 },
  { x: 0.12, y: 0.72 },
  { x: 0.08, y: 0.48 },
  { x: 0.22, y: 0.34 },
  { x: 0.76, y: 0.32 },
  { x: 0.72, y: 0.58 },
  { x: 0.24, y: 0.62 },
  { x: 0.46, y: 0.20 },
];

// Articulated leg base attachment specs in local spider coords (facing UP = -Y)
const LEG_SPECS = [
  // [side (-1 left, +1 right), group (0 or 1 alternating), hipX, hipY, baseDeg, kLen, tLen, swing, bend]
  { id: 'L1', side: -1, group: 0, hx: -5.5, hy: -4.5, baseDeg: -138, kLen: 12.0, tLen: 11.5, swing: 15, bend: -52 },
  { id: 'L2', side: -1, group: 1, hx: -6.5, hy: -1.5, baseDeg: -160, kLen: 11.5, tLen: 11.0, swing: 14, bend: -42 },
  { id: 'L3', side: -1, group: 0, hx: -6.2, hy: 1.8,  baseDeg: 165,  kLen: 11.5, tLen: 11.5, swing: 14, bend: -34 },
  { id: 'L4', side: -1, group: 1, hx: -5.0, hy: 4.8,  baseDeg: 135,  kLen: 12.5, tLen: 12.5, swing: 16, bend: -28 },
  { id: 'R1', side: 1,  group: 1, hx: 5.5,  hy: -4.5, baseDeg: -42,  kLen: 12.0, tLen: 11.5, swing: 15, bend: 52 },
  { id: 'R2', side: 1,  group: 0, hx: 6.5,  hy: -1.5, baseDeg: -20,  kLen: 11.5, tLen: 11.0, swing: 14, bend: 42 },
  { id: 'R3', side: 1,  group: 1, hx: 6.2,  hy: 1.8,  baseDeg: 15,   kLen: 11.5, tLen: 11.5, swing: 14, bend: 34 },
  { id: 'R4', side: 1,  group: 0, hx: 5.0,  hy: 4.8,  baseDeg: 45,   kLen: 12.5, tLen: 12.5, swing: 16, bend: 28 },
];

const DEG2RAD = Math.PI / 180;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function cubicBezier(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x,
    y: mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y,
  };
}

function normalizeAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function buildLegPath(spec, phase, amp, breath) {
  const gPhase = phase + (spec.group === 1 ? Math.PI : 0);
  const swingDeg = Math.sin(gPhase) * spec.swing * amp;
  const lift = Math.max(0, Math.cos(gPhase)) * 2.2 * amp;

  const angle1 = (spec.baseDeg + swingDeg * spec.side + breath * spec.side) * DEG2RAD;
  const kx = spec.hx + Math.cos(angle1) * (spec.kLen + lift * 0.45);
  const ky = spec.hy + Math.sin(angle1) * (spec.kLen + lift * 0.45);

  const angle2 = angle1 + (spec.bend - swingDeg * 0.35 * spec.side) * DEG2RAD;
  const tx = kx + Math.cos(angle2) * spec.tLen;
  const ty = ky + Math.sin(angle2) * spec.tLen;

  return `M${spec.hx.toFixed(1)} ${spec.hy.toFixed(1)}L${kx.toFixed(1)} ${ky.toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}`;
}

export default function RoamingSpider() {
  const spiderRef = useRef(null);
  const canvasRef = useRef(null);
  const legRefs = useRef([]);

  useEffect(() => {
    const spiderEl = spiderRef.current;
    const canvasEl = canvasRef.current;
    if (!spiderEl || !canvasEl) return undefined;
    const ctx = canvasEl.getContext('2d');

    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let dpr = Math.min(2, window.devicePixelRatio || 1);

    const resize = () => {
      vw = window.innerWidth;
      vh = window.innerHeight;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvasEl.width = Math.max(1, Math.round(vw * dpr));
      canvasEl.height = Math.max(1, Math.round(vh * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const toScreen = (pt) => {
      const pad = vw < 640 ? 34 : 52;
      return {
        x: clamp(pt.x * vw, pad, Math.max(pad, vw - pad)),
        y: clamp(pt.y * vh, pad + 18, Math.max(pad + 18, vh - pad)),
      };
    };

    const pickNextWaypoint = (curIdx, avoidX, avoidY) => {
      let best = (curIdx + 1) % WAYPOINTS.length;
      for (let attempt = 0; attempt < 8; attempt++) {
        const idx = Math.floor(Math.random() * WAYPOINTS.length);
        if (idx === curIdx) continue;
        const p = toScreen(WAYPOINTS[idx]);
        const dFromCur = Math.hypot(p.x - toScreen(WAYPOINTS[curIdx]).x, p.y - toScreen(WAYPOINTS[curIdx]).y);
        if (dFromCur < Math.min(vw, vh) * 0.24) continue;
        if (avoidX !== null && Math.hypot(p.x - avoidX, p.y - avoidY) < 170) continue;
        best = idx;
        break;
      }
      return best;
    };

    let currentIdx = 1;
    let startPos = toScreen(WAYPOINTS[currentIdx]);
    let pos = { x: startPos.x, y: startPos.y };
    let angle = Math.PI * 0.35; // radians, 0 = up (-Y)
    let stridePhase = 0;
    let walkCount = 0;

    // Segment state
    let mode = 'walk'; // 'walk' | 'pause' | 'zip'
    let segStart = performance.now();
    let segDur = 2600;
    let pauseTurnOffset = 0;
    let pauseLookTarget = 0;
    let p0 = { ...pos };
    let p1 = { ...pos };
    let p2 = { ...pos };
    let p3 = { ...pos };
    let zipAnchor = null;

    // Silk trail points
    const trail = [];
    let lastTrailAt = 0;

    // Pointer flee cooldown
    let lastFleeAt = 0;

    const startWalkTo = (targetIdx, now, fastZip = false, overrideFrom = null) => {
      const target = toScreen(WAYPOINTS[targetIdx]);
      const from = overrideFrom ? { ...overrideFrom } : { ...pos };
      const dx = target.x - from.x;
      const dy = target.y - from.y;
      const dist = Math.hypot(dx, dy);

      p0 = from;
      p3 = target;

      // Natural organic curve offset perpendicular to travel line
      const nx = dist > 1 ? -dy / dist : 0;
      const ny = dist > 1 ? dx / dist : 1;
      const curveSign = Math.random() > 0.5 ? 1 : -1;
      const curveMag = fastZip
        ? dist * 0.14 * curveSign
        : Math.min(180, dist * (0.20 + Math.random() * 0.22)) * curveSign;

      p1 = {
        x: lerp(from.x, target.x, 0.33) + nx * curveMag,
        y: lerp(from.y, target.y, 0.33) + ny * curveMag * (fastZip ? 0.8 : 1.0),
      };
      p2 = {
        x: lerp(from.x, target.x, 0.67) + nx * curveMag * (fastZip ? 0.45 : -0.32),
        y: lerp(from.y, target.y, 0.67) + ny * curveMag * (fastZip ? 0.45 : -0.32),
      };

      const pad = vw < 640 ? 28 : 42;
      p1.x = clamp(p1.x, pad, vw - pad);
      p1.y = clamp(p1.y, pad, vh - pad);
      p2.x = clamp(p2.x, pad, vw - pad);
      p2.y = clamp(p2.y, pad, vh - pad);

      currentIdx = targetIdx;
      segStart = now;
      if (fastZip) {
        mode = 'zip';
        segDur = clamp(dist * 1.15, 420, 820);
        zipAnchor = { ...target };
      } else {
        mode = 'walk';
        const speedPxPerSec = vw < 640 ? 115 : 148 + Math.random() * 48;
        segDur = clamp((dist / speedPxPerSec) * 1000, 1450, 4200);
        zipAnchor = null;
      }
      walkCount += 1;
    };

    // Launch initial crawl right away in clear view
    const scaleInit = vw < 640 ? 0.86 : 1;
    spiderEl.style.transform = `translate3d(${(pos.x - 32).toFixed(2)}px, ${(pos.y - 32).toFixed(2)}px, 0) rotate(${(angle / DEG2RAD).toFixed(2)}deg) scale(${scaleInit})`;
    startWalkTo(pickNextWaypoint(currentIdx, null, null), performance.now(), false, pos);

    const handlePointerMove = (e) => {
      const now = performance.now();
      if (now - lastFleeAt < 900) return;
      const dist = Math.hypot(e.clientX - pos.x, e.clientY - pos.y);
      if (dist < 88) {
        lastFleeAt = now;
        const nextIdx = pickNextWaypoint(currentIdx, e.clientX, e.clientY);
        startWalkTo(nextIdx, now, true, pos);
      }
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    let rafId = null;

    const frame = (now) => {
      let stepDist = 0;
      let legAmp = 1;

      if (mode === 'walk' || mode === 'zip') {
        const rawU = clamp((now - segStart) / segDur, 0, 1);
        const u = mode === 'zip' ? easeInOutQuad(rawU) : easeInOutQuad(rawU);
        const next = cubicBezier(p0, p1, p2, p3, u);

        const vx = next.x - pos.x;
        const vy = next.y - pos.y;
        stepDist = Math.hypot(vx, vy);

        if (stepDist > 0.25) {
          const desired = Math.atan2(vy, vx) + Math.PI / 2;
          const diff = normalizeAngle(desired - angle);
          angle += diff * (mode === 'zip' ? 0.28 : 0.16);
        }

        pos = next;
        stridePhase += stepDist * (mode === 'zip' ? 0.11 : 0.24);
        legAmp = mode === 'zip' ? 0.65 : clamp(stepDist / 2.2, 0.25, 1.0);

        // Leave delicate silk dragline breadcrumbs
        if (now - lastTrailAt > (mode === 'zip' ? 20 : 48)) {
          lastTrailAt = now;
          trail.push({ x: pos.x, y: pos.y, t: now, zip: mode === 'zip' });
          if (trail.length > TRAIL_MAX_POINTS) trail.shift();
        }

        if (rawU >= 1) {
          mode = 'pause';
          segStart = now;
          segDur = 650 + Math.random() * 1150;
          pauseTurnOffset = 0;
          pauseLookTarget = (Math.random() - 0.5) * 0.65;
          zipAnchor = null;
        }
      } else {
        // Poised stop & quick scout turn
        const u = clamp((now - segStart) / segDur, 0, 1);
        const lookWave = Math.sin(u * Math.PI * 1.5) * pauseLookTarget;
        const delta = lookWave - pauseTurnOffset;
        angle += delta * 0.22;
        pauseTurnOffset = lookWave;
        legAmp = 0.08;

        if (u >= 1) {
          const nextIdx = pickNextWaypoint(currentIdx, null, null);
          const shouldZip = walkCount % 3 === 0;
          startWalkTo(nextIdx, now, shouldZip, pos);
        }
      }

      // Draw fading silk dragline & active zip web strand
      ctx.clearRect(0, 0, vw, vh);

      if (trail.length > 1) {
        while (trail.length > 0 && now - trail[0].t > TRAIL_LIFETIME_MS) {
          trail.shift();
        }
        ctx.lineCap = 'round';
        for (let i = 1; i < trail.length; i++) {
          const prev = trail[i - 1];
          const curr = trail[i];
          const age = 1 - (now - curr.t) / TRAIL_LIFETIME_MS;
          if (age <= 0) continue;
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(curr.x, curr.y);
          ctx.strokeStyle = curr.zip
            ? `rgba(255, 43, 79, ${(age * 0.72).toFixed(3)})`
            : `rgba(205, 232, 255, ${(age * 0.34).toFixed(3)})`;
          ctx.lineWidth = curr.zip ? 1.8 : 1.15;
          ctx.stroke();
        }
      }

      if (mode === 'zip' && zipAnchor) {
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
        ctx.lineTo(zipAnchor.x, zipAnchor.y);
        ctx.strokeStyle = 'rgba(255, 43, 79, 0.78)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Subtle body bob & leg articulation (zero React re-renders!)
      const bob = mode === 'walk' ? Math.sin(stridePhase * 2) * 0.65 : 0;
      const breath = Math.sin(now * 0.0045) * 1.4;
      const scale = vw < 640 ? 0.84 : 1;

      spiderEl.style.transform = `translate3d(${(pos.x - 32).toFixed(2)}px, ${(pos.y - 32 + bob).toFixed(2)}px, 0) rotate(${(angle / DEG2RAD).toFixed(2)}deg) scale(${scale})`;

      for (let i = 0; i < LEG_SPECS.length; i++) {
        const legEl = legRefs.current[i];
        if (!legEl) continue;
        legEl.setAttribute('d', buildLegPath(LEG_SPECS[i], stridePhase, legAmp, breath));
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, []);

  return (
    <div className="roaming-spider-layer" aria-hidden="true">
      <canvas ref={canvasRef} className="roaming-spider-trail" />
      <div ref={spiderRef} className="roaming-spider-actor">
        <svg
          width="64"
          height="64"
          viewBox="-34 -34 68 68"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* 8 articulated legs updated smoothly every frame */}
          {LEG_SPECS.map((spec, idx) => (
            <path
              key={spec.id}
              ref={(el) => {
                legRefs.current[idx] = el;
              }}
              d={buildLegPath(spec, 0, 0.2, 0)}
              stroke="#12141c"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}

          {/* Abdomen */}
          <ellipse cx="0" cy="6.5" rx="7.6" ry="9.4" fill="#12141c" stroke="#e2f0ff" strokeWidth="0.7" />
          {/* Crimson hourglass emblem */}
          <path d="M-2.6 3.1H2.6L0 6.5L2.6 9.9H-2.6L0 6.5L-2.6 3.1Z" fill="#ff2247" />

          {/* Cephalothorax / Head */}
          <circle cx="0" cy="-4.6" r="5.0" fill="#12141c" stroke="#e2f0ff" strokeWidth="0.7" />
          {/* Crisp fang mandibles */}
          <path d="M-2.2 -8.6L-1.4 -11.2M2.2 -8.6L1.4 -11.2" stroke="#18181f" strokeWidth="1.6" strokeLinecap="round" />

          {/* Gleaming white eyes */}
          <circle cx="-1.9" cy="-6.2" r="1.25" fill="#ffffff" />
          <circle cx="1.9" cy="-6.2" r="1.25" fill="#ffffff" />
          <circle cx="-3.6" cy="-5.2" r="0.7" fill="#ff3b5c" />
          <circle cx="3.6" cy="-5.2" r="0.7" fill="#ff3b5c" />
        </svg>
      </div>
    </div>
  );
}
