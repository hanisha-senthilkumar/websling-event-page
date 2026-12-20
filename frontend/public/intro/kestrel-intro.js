(() => {
  'use strict';

  /* =========================================================================
     Websling Neon Blueprint Intro — 7.0s, 16:9 (1920x1080)
     Matches exact reference colors: deep midnight slate (#040811),
     icy cyan-blue blueprint city (#3AB5E8 / #80E3FF), coral-red webbing (#FF4E42),
     electric cyan muscle contours (#2EC5FF), warm red window accents (#DC4C38).
     ========================================================================= */
  const CONFIG = {
    width: 1920,
    height: 1080,
    duration: 7.0,
    targetFps: 120,
    siteTitle: '[WEBSLING]',
    loop: false,
    colors: {
      bgTop: '#040716',
      bgMid: '#0A1230',
      bgBot: '#131D48',
      cityCyan: '#3AB5E8',
      cityCyanMid: '#244A94',
      cityCyanFar: '#142352',
      cityCyanBright: '#80E3FF',
      cityElectricBlue: '#489CFF',
      cityElectricCore: '#9ED7FF',
      cityCrimson: '#FF2A44',
      cityCrimsonSoft: '#FF6B78',
      cityVioletHaze: '#4E1D61',
      red: '#FF4E42',
      redCore: '#FFABA0',
      redDim: '#C93B30',
      cyan: '#2EC5FF',
      cyanCore: '#E6FBFF',
      winRed: '#FF383E',
    },
    onComplete: null,
  };

  const params = new URLSearchParams(window.location.search);
  if (params.has('title')) {
    const raw = params.get('title').trim();
    if (raw) CONFIG.siteTitle = raw;
  }
  if (params.has('loop') === true && params.get('loop') === '1') CONFIG.loop = true;
  if (params.has('fps')) {
    const reqFps = parseInt(params.get('fps'), 10);
    if (Number.isFinite(reqFps) && reqFps >= 24 && reqFps <= 240) CONFIG.targetFps = reqFps;
  }

  /* -------------------------------------------------------------------------
     Canvas & Dual-Radius Optical Bloom Pipeline
     ------------------------------------------------------------------------- */
  const canvas = document.getElementById('scene');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: false });
  const W = CONFIG.width;
  const H = CONFIG.height;

  // Dynamic viewport state — canvas fills 100% of any screen aspect ratio edge-to-edge
  // while keeping WxH (1920x1080) as the virtual scene coordinate space.
  let viewW = W;
  let viewH = H;
  let dpr = 1;
  let viewScale = 1;
  let viewAspect = W / H;
  let isPortrait = false;
  let visX0 = 0;
  let visY0 = 0;
  let visX1 = W;
  let visY1 = H;
  let visW = W;
  let visH = H;

  const BW = 960;
  const BH = 540;
  let bloomW = BW;
  let bloomH = BH;
  let tightW = 480;
  let tightH = 270;
  let wideW = 240;
  let wideH = 135;

  const bloomSrc = document.createElement('canvas');
  bloomSrc.width = bloomW;
  bloomSrc.height = bloomH;
  const bctx = bloomSrc.getContext('2d');

  const bloomTight = document.createElement('canvas');
  bloomTight.width = tightW;
  bloomTight.height = tightH;
  const btCtx = bloomTight.getContext('2d');

  const bloomWide = document.createElement('canvas');
  bloomWide.width = wideW;
  bloomWide.height = wideH;
  const bwCtx = bloomWide.getContext('2d');

  const titleMask = document.createElement('canvas');
  titleMask.width = W;
  titleMask.height = 280;
  const tmCtx = titleMask.getContext('2d');

  const supportsFilter = typeof btCtx.filter === 'string';
  const scanlineCanvas = createScanlineTile();
  const grainCanvas = createGrainTile(256);

  // Pre-cached GPU gradients & repeating patterns (eliminates per-frame allocations at 120fps)
  const scanlinePattern = ctx.createPattern(scanlineCanvas, 'repeat');
  const grainPattern = ctx.createPattern(grainCanvas, 'repeat');

  let baseBgGrad = null;
  let skyBackdropGrad = null;
  let vignetteGrad = null;

  function rebuildViewportGradients() {
    baseBgGrad = ctx.createLinearGradient(0, visY0, 0, visY1);
    baseBgGrad.addColorStop(0, CONFIG.colors.bgTop);
    baseBgGrad.addColorStop(0.55, CONFIG.colors.bgMid);
    baseBgGrad.addColorStop(1, CONFIG.colors.bgBot);

    skyBackdropGrad = ctx.createLinearGradient(0, visY0, 0, visY1);
    skyBackdropGrad.addColorStop(0, '#040716');
    skyBackdropGrad.addColorStop(0.36, '#091130');
    skyBackdropGrad.addColorStop(0.68, '#101B4A');
    skyBackdropGrad.addColorStop(1, '#1A1C4B');

    const maxHalf = Math.max(visW, visH) * 0.68;
    const minHalf = Math.min(visW, visH) * 0.36;
    vignetteGrad = ctx.createRadialGradient(W * 0.5, H * 0.5, minHalf, W * 0.5, H * 0.5, maxHalf);
    vignetteGrad.addColorStop(0, 'rgba(4, 8, 17, 0)');
    vignetteGrad.addColorStop(1, 'rgba(2, 4, 10, 0.58)');
  }

  function resizeViewport() {
    const rawW = (typeof window.innerWidth === 'number' && window.innerWidth > 0) ? window.innerWidth : (canvas.width || W);
    const rawH = (typeof window.innerHeight === 'number' && window.innerHeight > 0) ? window.innerHeight : (canvas.height || H);
    const rawDpr = (typeof window.devicePixelRatio === 'number' && window.devicePixelRatio > 0) ? window.devicePixelRatio : 1;

    viewW = Math.max(1, Math.round(rawW));
    viewH = Math.max(1, Math.round(rawH));
    dpr = Math.max(1, Math.min(2, rawDpr));
    viewAspect = viewW / viewH;
    isPortrait = viewAspect < 1.0;

    // Height-locked cover framing:
    // - Keeps full 1080p vertical height edge-to-edge on EVERY device (zero floating/stretched buildings, zero empty bands).
    // - On portrait/narrow screens, visW < W and the camera smoothly tracks Spider-Man horizontally.
    // - On ultrawide screens, visW > W and sky/stars/city/river extend seamlessly past both sides.
    viewScale = viewH / H;
    visW = viewW / viewScale;
    visH = H;
    visY0 = 0;
    visY1 = H;
    visX0 = (W - visW) * 0.5;
    visX1 = visX0 + visW;

    const pxW = Math.max(1, Math.round(viewW * dpr));
    const pxH = Math.max(1, Math.round(viewH * dpr));
    if (canvas.width !== pxW) canvas.width = pxW;
    if (canvas.height !== pxH) canvas.height = pxH;

    // Keep bloom pyramid matching exact viewport aspect ratio so glow aligns pixel-for-pixel
    const bScale = Math.min(960 / Math.max(visW, visH), 0.5);
    bloomW = Math.max(64, Math.round(visW * bScale));
    bloomH = Math.max(64, Math.round(visH * bScale));
    tightW = Math.max(32, Math.round(bloomW * 0.5));
    tightH = Math.max(32, Math.round(bloomH * 0.5));
    wideW = Math.max(16, Math.round(bloomW * 0.25));
    wideH = Math.max(16, Math.round(bloomH * 0.25));

    if (bloomSrc.width !== bloomW) bloomSrc.width = bloomW;
    if (bloomSrc.height !== bloomH) bloomSrc.height = bloomH;
    if (bloomTight.width !== tightW) bloomTight.width = tightW;
    if (bloomTight.height !== tightH) bloomTight.height = tightH;
    if (bloomWide.width !== wideW) bloomWide.width = wideW;
    if (bloomWide.height !== wideH) bloomWide.height = wideH;

    rebuildViewportGradients();
  }

  function applyFrameCamera(focusX = W * 0.5) {
    if (visW < W) {
      const halfW = visW * 0.5;
      const clampedX = Math.max(halfW, Math.min(W - halfW, focusX));
      visX0 = clampedX - halfW;
      visX1 = clampedX + halfW;
    } else {
      visX0 = (W - visW) * 0.5;
      visX1 = visX0 + visW;
    }
    const effScale = viewScale * dpr;
    ctx.setTransform(effScale, 0, 0, effScale, -visX0 * effScale, -visY0 * effScale);
    bctx.setTransform(bloomW / visW, 0, 0, bloomH / visH, -visX0 * (bloomW / visW), -visY0 * (bloomH / visH));
  }

  resizeViewport();

  /* -------------------------------------------------------------------------
     Sprite Preloader & Keypoint Metadata
     ------------------------------------------------------------------------- */
  const SPRITE_DEFS = {
    crouch: {
      src: 'assets/hero-crouch.png',
      eye: { u: 0.895, v: 0.155 },
      frontHand: { u: 0.77, v: 0.94 },
      backHand: { u: 0.085, v: 0.445 },
      frontFoot: { u: 0.43, v: 0.91 },
    },
    leap: {
      src: 'assets/hero-leap.png',
      wristNozzle: { u: 0.878, v: 0.145 },
      shootPalm: { u: 0.903, v: 0.114 },
      shootWrist: { u: 0.903, v: 0.114 },
      backHand: { u: 0.12, v: 0.43 },
      backFoot: { u: 0.045, v: 0.945 },
      frontKnee: { u: 0.70, v: 0.61 },
    },
    swing: {
      src: 'assets/hero-swing.png',
      wristNozzle: { u: 0.891, v: 0.112 },
      gripTop: { u: 0.935, v: 0.050 },
      gripFist: { u: 0.940, v: 0.068 },
      gripBottom: { u: 0.946, v: 0.104 },
      backHand: { u: 0.13, v: 0.45 },
      backFoot: { u: 0.045, v: 0.915 },
      frontKnee: { u: 0.65, v: 0.66 },
    },
    rush: {
      src: 'assets/hero-rush.png',
      leftGripTop: { u: 0.051, v: 0.304 },
      leftFist: { u: 0.055, v: 0.326 },
      leftPinky: { u: 0.062, v: 0.352 },
      rightWristNozzle: { u: 0.625, v: 0.146 },
      rightWebHand: { u: 0.652, v: 0.112 },
      backFoot: { u: 0.745, v: 0.955 },
      kickFoot: { u: 0.955, v: 0.445 },
    },
  };

  const sprites = {};
  function loadSprites() {
    const entries = Object.entries(SPRITE_DEFS);
    return Promise.all(
      entries.map(([key, def]) =>
        new Promise((resolve) => {
          const img = new Image();
          img.onload = () => {
            sprites[key] = { ...def, img, w: img.naturalWidth, h: img.naturalHeight };
            resolve();
          };
          img.onerror = () => {
            sprites[key] = { ...def, img: null, w: 600, h: 500 };
            resolve();
          };
          img.src = def.src;
        })
      )
    );
  }

  /* -------------------------------------------------------------------------
     Deterministic PRNG & Math Utilities
     ------------------------------------------------------------------------- */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
  const normAngle = (a) => {
    let x = a;
    while (x > Math.PI) x -= Math.PI * 2;
    while (x < -Math.PI) x += Math.PI * 2;
    return x;
  };
  const smoothstep = (e0, e1, x) => {
    const t = invLerp(e0, e1, x);
    return t * t * (3 - 2 * t);
  };
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeInCubic = (t) => Math.pow(clamp(t, 0, 1), 3);
  const easeInOutCubic = (t) => {
    const x = clamp(t, 0, 1);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  };
  const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(t, 0, 1)));
  const easeInOutSine = (t) => -(Math.cos(Math.PI * clamp(t, 0, 1)) - 1) / 2;

  function createScanlineTile() {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 4;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(2, 6, 12, 0.34)';
    g.fillRect(0, 0, 4, 1);
    g.fillStyle = 'rgba(120, 215, 255, 0.04)';
    g.fillRect(0, 1, 4, 1);
    return c;
  }

  function createGrainTile(size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    const img = g.createImageData(size, size);
    const rng = mulberry32(90210);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (rng() + rng() + rng()) / 3;
      const v = Math.round(n * 255);
      img.data[i] = v;
      img.data[i + 1] = Math.min(255, v + 4);
      img.data[i + 2] = Math.min(255, v + 10);
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  function hexAlpha(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  /* -------------------------------------------------------------------------
     Dual-Target Vector Drawing Helpers
     ------------------------------------------------------------------------- */
  function strokeBoth(drawFn, color, width, alpha = 1, bloomAlpha = 0.85, bloomWidthMul = 1.55) {
    if (alpha <= 0.002) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    drawFn(ctx);
    ctx.stroke();
    ctx.restore();

    if (bloomAlpha > 0.002) {
      bctx.save();
      bctx.strokeStyle = color;
      bctx.lineWidth = Math.max(0.8, width * bloomWidthMul * 0.5);
      bctx.globalAlpha = bloomAlpha * alpha;
      bctx.lineCap = 'round';
      bctx.lineJoin = 'round';
      bctx.beginPath();
      drawFn(bctx);
      bctx.stroke();
      bctx.restore();
    }
  }

  function drawPartialLine(x1, y1, x2, y2, progress, color, width, alpha, bloomAlpha, drawTip = false) {
    const p = clamp(progress, 0, 1);
    if (p <= 0.001 || alpha <= 0.002) return;
    const ex = lerp(x1, x2, p);
    const ey = lerp(y1, y2, p);

    strokeBoth((c) => { c.moveTo(x1, y1); c.lineTo(ex, ey); }, color, width, alpha, bloomAlpha, 1.65);

    if (drawTip && p < 0.995) {
      drawSparkDot(ex, ey, Math.max(1.8, width * 1.45), CONFIG.colors.cityCyanBright, Math.sin(p * Math.PI) * 0.9 * alpha);
    }
  }

  function drawSparkDot(x, y, radius, color, alpha = 1) {
    if (alpha <= 0.005) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    bctx.save();
    bctx.globalAlpha = alpha;
    bctx.fillStyle = color;
    bctx.beginPath();
    bctx.arc(x, y, radius * 1.15, 0, Math.PI * 2);
    bctx.fill();
    bctx.restore();
  }

  function drawSegmentList(segs, progress, color, width, alpha, bloomAlpha, tips = false) {
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const p = clamp((progress - (s.delay || 0)) / Math.max(0.05, s.dur || 0.3), 0, 1);
      if (p <= 0) continue;
      drawPartialLine(
        s.x1, s.y1, s.x2, s.y2, p,
        s.color || color, s.w || width,
        (s.a !== undefined ? s.a : 1) * alpha,
        (s.ba !== undefined ? s.ba : 1) * bloomAlpha,
        tips && s.tip !== false
      );
    }
  }

  /* -------------------------------------------------------------------------
     Pixel-Art Midnight Sky, Stepped Night Clouds, Textured Moon & Glow Haze
     ------------------------------------------------------------------------- */
  const SKY_STARS = (() => {
    const rng = mulberry32(9901);
    const out = [];
    for (let i = 0; i < 84; i++) {
      const x = rng() * W;
      const y = 8 + rng() * 390;
      if (Math.hypot(x - 1495, y - 186) < 88) continue;
      out.push({
        x, y,
        s: rng() > 0.72 ? 3 : 2,
        phase: rng() * Math.PI * 2,
        a: 0.30 + rng() * 0.55,
      });
    }
    return out;
  })();

  const PIXEL_CLOUD_BANKS = (() => {
    const rng = mulberry32(71042);
    const makeBank = (cx, cy, wSpan, layers, frontOfMoon = false, moonLit = 0) => {
      const rects = [];
      for (let i = 0; i < layers; i++) {
        const u = layers > 1 ? i / (layers - 1) : 0.5;
        const rw = wSpan * lerp(0.32, 1.0, Math.sin(u * Math.PI * 0.85 + 0.18)) * (0.72 + rng() * 0.45);
        const rx = cx + (rng() - 0.5) * wSpan * 0.65 - rw * 0.5;
        const ry = cy + (u - 0.5) * (layers * 5.2);
        const rh = 6 + Math.floor(rng() * 6) * 2;
        rects.push({ x: Math.round(rx / 4) * 4, y: Math.round(ry / 4) * 4, w: Math.round(rw / 4) * 4, h: rh, tone: 0 });
        if (rng() > 0.32) {
          const hw = rw * (0.42 + rng() * 0.34);
          rects.push({
            x: Math.round((rx + (moonLit > 0 ? rng() * 14 : (rw - hw) * 0.4)) / 4) * 4,
            y: Math.round((ry + (moonLit > 0 ? 4 : -4)) / 4) * 4,
            w: Math.round(hw / 4) * 4,
            h: Math.max(4, rh - 4),
            tone: moonLit > 1 ? (rng() > 0.4 ? 3 : 2) : (moonLit > 0 ? 2 : 1),
          });
        }
      }
      return { cx, cy, frontOfMoon, rects };
    };
    return [
      makeBank(185, 182, 440, 14, false, 1),
      makeBank(510, 148, 360, 12, false, 0),
      makeBank(845, 198, 320, 10, false, 0),
      makeBank(1035, 118, 250, 9, false, 1),
      makeBank(1245, 252, 260, 8, false, 1),
      makeBank(1660, 96, 420, 14, false, 2),
      makeBank(1845, 186, 420, 15, false, 2),
      makeBank(1685, 312, 390, 11, false, 1),
      // Crisp dark navy cloud ribbons drifting right across the lower-right moon limb
      makeBank(1515, 224, 340, 7, true, 1),
      makeBank(1740, 248, 260, 6, true, 2),
      makeBank(1385, 268, 230, 5, true, 1),
    ];
  })();

  const MOON_CRATER_PATCHES = [
    // Upper-left & western Maria (dark slate-blue)
    { u: -0.34, v: -0.32, rw: 0.28, rh: 0.24, col: '#5E80CA' },
    { u: -0.52, v: -0.14, rw: 0.26, rh: 0.30, col: '#698BD3' },
    { u: -0.22, v: -0.08, rw: 0.24, rh: 0.22, col: '#5273BE' },
    { u: -0.44, v: 0.16, rw: 0.26, rh: 0.22, col: '#6F90D6' },
    { u: -0.12, v: 0.24, rw: 0.22, rh: 0.20, col: '#6182CB' },
    // Eastern / upper-right seas & crater bays
    { u: 0.08, v: -0.38, rw: 0.28, rh: 0.20, col: '#6B8BD1' },
    { u: 0.34, v: -0.18, rw: 0.24, rh: 0.26, col: '#587AC4' },
    { u: 0.20, v: 0.06, rw: 0.28, rh: 0.20, col: '#7495DA' },
    { u: 0.44, v: 0.22, rw: 0.18, rh: 0.18, col: '#6384CD' },
    // Bright icy highland rims & crater glints
    { u: 0.06, v: 0.44, rw: 0.24, rh: 0.12, col: '#F0F7FF' },
    { u: -0.20, v: 0.48, rw: 0.18, rh: 0.10, col: '#E3F0FF' },
    { u: 0.24, v: -0.50, rw: 0.22, rh: 0.10, col: '#EDF5FF' },
    { u: -0.04, v: -0.16, rw: 0.14, rh: 0.12, col: '#C4DEFF' },
  ];

  function drawPixelClouds(frontPass, driftX, alpha) {
    if (alpha <= 0.005) return;
    const tones = ['#0C163A', '#132154', '#1E357C', '#2E4EA3'];
    for (const bank of PIXEL_CLOUD_BANKS) {
      if (bank.frontOfMoon !== frontPass) continue;
      for (const r of bank.rects) {
        const px = r.x + driftX;
        if (px + r.w < -160 || px > W + 160) continue;
        ctx.fillStyle = tones[r.tone];
        ctx.globalAlpha = alpha * (frontPass ? 0.92 : 0.86);
        ctx.fillRect(px, r.y, r.w, r.h);
      }
    }
  }

  function drawPixelMoon(cx, cy, R, alpha, drawP = 1) {
    if (alpha <= 0.005) return;
    const moonA = alpha * smoothstep(0.0, 0.35, drawP);
    if (moonA <= 0.005) return;

    // Soft outer moonlight atmosphere bloom
    ctx.save();
    const halo = ctx.createRadialGradient(cx, cy, R * 0.65, cx, cy, R * 3.1);
    halo.addColorStop(0, hexAlpha('#9DC4FF', 0.40 * moonA));
    halo.addColorStop(0.35, hexAlpha('#3A6AD8', 0.22 * moonA));
    halo.addColorStop(1, 'rgba(6, 12, 34, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 3.1, 0, Math.PI * 2);
    ctx.fill();

    // Base luminous pixel-stepped circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();

    const discGrad = ctx.createRadialGradient(cx - R * 0.22, cy - R * 0.22, R * 0.1, cx, cy, R);
    discGrad.addColorStop(0, '#EBF4FF');
    discGrad.addColorStop(0.58, '#BFD8FF');
    discGrad.addColorStop(1, '#7CA2EE');
    ctx.globalAlpha = moonA;
    ctx.fillStyle = discGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();

    // Subtle quantized pixel grid mare & crater patches matching the reference photo
    for (const p of MOON_CRATER_PATCHES) {
      const rx = Math.round((cx + p.u * R - p.rw * R * 0.5) / 4) * 4;
      const ry = Math.round((cy + p.v * R - p.rh * R * 0.5) / 4) * 4;
      const rw = Math.max(4, Math.round((p.rw * R) / 4) * 4);
      const rh = Math.max(4, Math.round((p.rh * R) / 4) * 4);
      ctx.globalAlpha = moonA * 0.72;
      ctx.fillStyle = p.col;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.fillRect(rx + 4, ry - 4, Math.max(4, rw - 8), rh + 8);
    }

    // Crisp illuminated rim arc on top-left
    ctx.strokeStyle = hexAlpha('#F5FAFF', moonA * 0.85);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, R - 1.5, Math.PI * 0.85, Math.PI * 1.9);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // Subtle moonlight halo onto optical bloom canvas
    bctx.save();
    bctx.globalAlpha = moonA * 0.34;
    bctx.fillStyle = '#9BC2FF';
    bctx.beginPath();
    bctx.arc(cx, cy, R * 1.02, 0, Math.PI * 2);
    bctx.fill();
    bctx.restore();
  }

  function drawNightSkyAtmosphere(t, vpX, vpY, alpha = 1, mode = 'skyline', panX = 0, panY = 0, drawP = 1) {
    if (alpha <= 0.005) return;

    const skyX0 = visX0 - 120;
    const skyY0 = visY0 - 120;
    const skyW = visW + 240;
    const skyH = visH + 240;

    ctx.save();
    // Deep midnight indigo sky gradient (pre-cached for 120fps)
    ctx.globalAlpha = alpha;
    ctx.fillStyle = skyBackdropGrad;
    ctx.fillRect(skyX0, skyY0, skyW, skyH);

    // Rich violet-magenta & crimson city light-pollution haze rising behind skyline
    const violetGlow = ctx.createRadialGradient(vpX, 740, 40, vpX, 740, Math.max(880, visW * 0.58));
    violetGlow.addColorStop(0, hexAlpha('#6D226D', 0.44 * alpha * smoothstep(0.0, 0.5, drawP)));
    violetGlow.addColorStop(0.42, hexAlpha('#411859', 0.28 * alpha * smoothstep(0.0, 0.5, drawP)));
    violetGlow.addColorStop(1, 'rgba(10, 14, 40, 0)');
    ctx.fillStyle = violetGlow;
    ctx.fillRect(skyX0, skyY0, skyW, skyH);

    if (mode === 'skyline') {
      // Empire State crown ambient crimson-red sky wash
      const esbX = TARGET_TOWER_BASE.x + panX * 0.78;
      const esbY = 278 + panY * 0.78;
      const esbHalo = ctx.createRadialGradient(esbX, esbY, 12, esbX, esbY, 240);
      esbHalo.addColorStop(0, hexAlpha('#FF2644', 0.28 * alpha * smoothstep(0.15, 0.85, drawP)));
      esbHalo.addColorStop(0.45, hexAlpha('#941A46', 0.14 * alpha * smoothstep(0.15, 0.85, drawP)));
      esbHalo.addColorStop(1, 'rgba(8, 12, 32, 0)');
      ctx.fillStyle = esbHalo;
      ctx.fillRect(skyX0, skyY0, skyW, skyH);
    }

    // Crisp square pixel stars in upper night sky (plus extra tiled stars for tall portrait/ultrawide screens)
    const starParallaxX = panX * 0.08;
    const starParallaxY = panY * 0.08;
    for (const s of SKY_STARS) {
      const tw = 0.55 + 0.45 * Math.sin(t * 2.1 + s.phase);
      ctx.globalAlpha = s.a * tw * alpha;
      ctx.fillStyle = '#D4E6FF';
      ctx.fillRect(s.x + starParallaxX, s.y + starParallaxY, s.s, s.s);
      if (visY0 < -40) {
        const yUp = -((s.y + 40) * (Math.abs(visY0) + 120) / 480) + 20;
        if (yUp >= visY0 - 60) ctx.fillRect(s.x + starParallaxX, yUp + starParallaxY, s.s, s.s);
      }
      if (visX0 < -40 && s.x < 600) {
        ctx.fillRect(s.x - 620 + starParallaxX, s.y + starParallaxY, s.s, s.s);
      }
      if (visX1 > W + 40 && s.x > W - 600) {
        ctx.fillRect(s.x + 620 + starParallaxX, s.y + starParallaxY, s.s, s.s);
      }
    }

    // Gentle cloud drift
    const cloudShift = t * 4.5 + panX * 0.14;
    if (mode !== 'tunnel') {
      drawPixelClouds(false, cloudShift, alpha);
    } else {
      drawPixelClouds(false, cloudShift * 0.4, alpha * 0.55);
    }
    ctx.restore();

    // Full Pixel Moon (upper right at x=1495, y=186 matching reference composition)
    const moonX = mode === 'canyon' ? 1480 - (t - 4.1) * 55 : mode === 'tunnel' ? 960 : 1495 + panX * 0.10;
    const moonY = mode === 'tunnel' ? 175 : 186 + panY * 0.10;
    const moonR = mode === 'tunnel' ? 46 : mode === 'canyon' ? 68 : 74;
    drawPixelMoon(moonX, moonY, moonR, mode === 'tunnel' ? alpha * 0.45 : alpha, drawP);

    if (mode !== 'tunnel') {
      ctx.save();
      drawPixelClouds(true, cloudShift * 1.12, alpha);
      ctx.restore();
    }
  }

  /* -------------------------------------------------------------------------
     Architectural Manhattan Skyline Builders + Empire State Building
     ------------------------------------------------------------------------- */
  const TARGET_TOWER_BASE = { x: 1152, lockY: 278, spireTopY: 136 };

  function generateOfficeWindows(rng, rows, cols, density = 0.11, biasWarm = 0.58) {
    const lit = [];
    for (let r = 1; r < rows - 1; r++) {
      if (rng() < density * 1.65) {
        const span = 1 + Math.floor(rng() * Math.min(4, cols - 1));
        const c0 = Math.floor(rng() * Math.max(1, cols - span));
        const warm = rng() < biasWarm;
        const purple = !warm && rng() < 0.28;
        for (let k = 0; k < span; k++) {
          if (rng() < 0.88) lit.push({ r, c: c0 + k, warm, purple });
        }
      }
    }
    return lit;
  }

  function buildShot1Skyline() {
    const rng = mulberry32(4207);
    const buildings = [];

    // Far dark indigo skyline silhouettes stretching seamlessly edge-to-edge (including ultrawide flanks)
    const farDefs = [
      { x: -240, w: 96, top: 418 }, { x: -136, w: 92, top: 372 }, { x: -34, w: 88, top: 428 },
      { x: 64, w: 94, top: 356 }, { x: 168, w: 84, top: 404 }, { x: 260, w: 92, top: 382 },
      { x: 358, w: 58, top: 446 },
      { x: 420, w: 88, top: 430 }, { x: 515, w: 82, top: 392 }, { x: 608, w: 96, top: 412 },
      { x: 712, w: 86, top: 342 }, { x: 810, w: 102, top: 382 }, { x: 922, w: 96, top: 346 },
      { x: 1028, w: 72, top: 415 }, { x: 1226, w: 94, top: 378 }, { x: 1328, w: 84, top: 425 },
      { x: 1420, w: 72, top: 530 }, { x: 1502, w: 76, top: 495 }, { x: 1588, w: 92, top: 365 },
      { x: 1686, w: 86, top: 405 }, { x: 1780, w: 96, top: 318 }, { x: 1885, w: 92, top: 375 },
      { x: 1986, w: 96, top: 348 }, { x: 2090, w: 88, top: 402 }, { x: 2186, w: 98, top: 366 },
    ];
    farDefs.forEach((b, i) => {
      const floors = 32 + Math.floor(rng() * 14);
      const cols = 7 + Math.floor(rng() * 5);
      buildings.push({
        layer: 0, x: b.x, w: b.w, top: b.top, bottom: 1180,
        sideW: 18 + rng() * 14, floors, cols,
        stepped: rng() > 0.45,
        hasAntenna: rng() > 0.42,
        antennaH: 38 + rng() * 64,
        delay: 0.02 + (i / farDefs.length) * 0.20,
        litWindows: generateOfficeWindows(rng, floors, cols, 0.14, 0.48),
        beaconPhase: rng() * Math.PI * 2,
      });
    });

    // Mid-Manhattan signature towers matched directly to reference composition, extended edge-to-edge for Shot 3 & ultrawide
    const midDefs = [
      { x: -195, w: 108, top: 462, side: 26, theme: 'red' },
      { x: -78, w: 112, top: 398, side: 28, stepped: true, theme: 'blueGlass', antenna: 54 },
      { x: 44, w: 96, top: 444, side: 24, theme: 'violetBlue' },
      { x: 150, w: 118, top: 366, side: 30, stepped: true, theme: 'redDeco', antenna: 62 },
      { x: 278, w: 86, top: 432, side: 22, theme: 'mixed' },
      { x: 372, w: 88, top: 388, side: 24, theme: 'blueGlass', antenna: 48 },
      { x: 468, w: 104, top: 448, side: 26, theme: 'red', antenna: 58 },
      { x: 584, w: 114, top: 408, side: 30, stepped: true, theme: 'red' },
      { x: 706, w: 70, top: 465, side: 20, theme: 'red' },
      { x: 786, w: 88, top: 238, side: 24, theme: 'blueGlass', antenna: 66, slantRoof: 14 },
      { x: 882, w: 108, top: 398, side: 30, stepped: true, theme: 'crimsonBand' },
      { x: 998, w: 92, top: 455, side: 24, theme: 'violetBlue', antenna: 48 },
      { x: 1252, w: 74, top: 470, side: 22, theme: 'red' },
      { x: 1334, w: 80, top: 294, side: 22, theme: 'mixed', antenna: 52 },
      { x: 1422, w: 88, top: 538, side: 24, theme: 'violetBlue' },
      { x: 1522, w: 68, top: 472, side: 20, theme: 'blueGlass', bottom: 862 },
      { x: 1600, w: 104, top: 432, side: 28, theme: 'mixed', bottom: 862, stepped: true },
      { x: 1712, w: 96, top: 234, side: 28, theme: 'redDeco', bottom: 862, stepped: true, antenna: 72 },
      { x: 1818, w: 118, top: 368, side: 30, theme: 'blueRed', bottom: 862 },
      { x: 1946, w: 106, top: 422, side: 26, theme: 'redDeco', bottom: 862, stepped: true },
      { x: 2062, w: 112, top: 384, side: 28, theme: 'blueGlass', bottom: 862, antenna: 58 },
      { x: 2184, w: 108, top: 446, side: 26, theme: 'mixed', bottom: 862 },
    ];
    midDefs.forEach((b, i) => {
      const bot = b.bottom || 1180;
      const floors = 34 + Math.floor(rng() * 14);
      const cols = 8 + Math.floor(rng() * 5);
      const biasWarm = b.theme === 'blueGlass' ? 0.24 : (b.theme === 'red' || b.theme === 'redDeco' || b.theme === 'crimsonBand') ? 0.78 : 0.56;
      buildings.push({
        layer: 1, x: b.x, w: b.w, top: b.top, bottom: bot, sideW: b.side,
        floors, cols, stepped: !!b.stepped, theme: b.theme || 'mixed',
        hasAntenna: !!b.antenna || rng() > 0.55,
        antennaH: b.antenna || (48 + rng() * 62),
        slantRoof: b.slantRoof || 0,
        delay: 0.08 + (i / midDefs.length) * 0.24,
        litWindows: generateOfficeWindows(rng, floors, cols, b.theme === 'blueGlass' ? 0.22 : 0.19, biasWarm),
        beaconPhase: rng() * Math.PI * 2,
      });
    });

    // Continuous dense Lower Manhattan waterfront block grounded cleanly below frame edge (zero floating island towers)
    const nearDefs = [
      { x: -120, w: 165, top: 760, side: 36, bottom: 1240, theme: 'red', hvac: true },
      { x: 52, w: 185, top: 718, side: 38, bottom: 1240, theme: 'mixed', roofBox: true, waterTower: true },
      { x: 246, w: 162, top: 778, side: 34, bottom: 1240, theme: 'blueGlass', hvac: true },
      { x: 416, w: 172, top: 734, side: 36, bottom: 1240, theme: 'red', roofBox: true },
      { x: 596, w: 148, top: 798, side: 30, bottom: 1240, theme: 'mixed', hvac: true },
      { x: 750, w: 128, top: 762, side: 28, bottom: 1240, theme: 'red', roofBox: true },
      { x: 885, w: 175, top: 742, side: 38, bottom: 1240, theme: 'mixed', roofBox: true, waterTower: true },
      { x: 1068, w: 162, top: 782, side: 34, bottom: 1240, theme: 'red', hvac: true },
    ];
    nearDefs.forEach((b, i) => {
      const floors = 14 + Math.floor(rng() * 4);
      const cols = 9 + Math.floor(rng() * 3);
      buildings.push({
        layer: 2, x: b.x, w: b.w, top: b.top, bottom: b.bottom, sideW: b.side,
        floors, cols, theme: b.theme, roofBox: !!b.roofBox, hvac: !!b.hvac, delay: 0.16 + i * 0.06,
        litWindows: generateOfficeWindows(rng, floors, cols, 0.26, b.theme === 'red' ? 0.78 : 0.55),
        beaconPhase: rng() * Math.PI * 2,
      });
    });

    buildings.forEach((b) => {
      const segs = [];
      const lx = b.x;
      const rx = b.x + b.w;
      const sx = b.x - b.sideW;
      const skew = b.layer === 2 ? 16 : b.layer === 1 ? 12 : 8;
      const syTop = b.top + skew;

      segs.push({ x1: lx, y1: b.bottom, x2: lx, y2: b.top, delay: b.delay, dur: 0.26, a: 0.55 });
      segs.push({ x1: rx, y1: b.bottom, x2: rx, y2: b.top, delay: b.delay + 0.04, dur: 0.26, a: 0.65 });
      segs.push({ x1: sx, y1: b.bottom, x2: sx, y2: syTop, delay: b.delay + 0.02, dur: 0.24, a: 0.40 });
      segs.push({ x1: lx, y1: b.top, x2: rx, y2: b.top + (b.slantRoof || 0), delay: b.delay + 0.18, dur: 0.14, a: 0.72 });
      segs.push({ x1: sx, y1: syTop, x2: lx, y2: b.top, delay: b.delay + 0.16, dur: 0.12, a: 0.48 });

      if (b.stepped) {
        const cw = b.w * 0.58;
        const cl = lx + (b.w - cw) * 0.5;
        const cr = cl + cw;
        const ct = b.top - 48;
        segs.push({ x1: cl, y1: b.top, x2: cl, y2: ct, delay: b.delay + 0.22, dur: 0.14, a: 0.6 });
        segs.push({ x1: cr, y1: b.top, x2: cr, y2: ct, delay: b.delay + 0.22, dur: 0.14, a: 0.6 });
        segs.push({ x1: cl, y1: ct, x2: cr, y2: ct, delay: b.delay + 0.25, dur: 0.12, a: 0.7 });
      }
      if (b.hasAntenna) {
        const ax = lx + b.w * 0.5;
        const topBase = b.stepped ? b.top - 48 : b.top;
        segs.push({ x1: ax, y1: topBase, x2: ax, y2: topBase - b.antennaH, delay: b.delay + 0.28, dur: 0.14, w: 1.4, a: 0.75 });
        b.beaconPos = { x: ax, y: topBase - b.antennaH };
      }

      b.segs = segs;
      b.skew = skew;
    });

    return buildings;
  }

  function buildTargetTower() {
    const tx = TARGET_TOWER_BASE.x;
    // Iconic Empire State Building profile: base setbacks, tall slender lit shaft, glowing crimson Art Deco crown, needle spire
    const tiers = [
      { w: 156, top: 472, bot: 1180, side: 38, cols: 8, floors: 34 },
      { w: 112, top: 342, bot: 1180, side: 26, cols: 6, floors: 38 },
      { w: 86, top: 302, bot: 342, side: 20, cols: 5, floors: 5 },
      { w: 64, top: 262, bot: 302, side: 14, cols: 4, floors: 5, crimsonCrown: true },
      { w: 38, top: 232, bot: 262, side: 9, cols: 3, floors: 4, crimsonCrown: true },
    ];
    const segs = [];
    tiers.forEach((tr, ti) => {
      const lx = tx - tr.w / 2;
      const rx = tx + tr.w / 2;
      const sx = lx - tr.side;
      const skew = 14 - ti * 2.0;
      const d = 0.04 + ti * 0.045;

      segs.push({ x1: lx, y1: tr.bot, x2: lx, y2: tr.top, delay: d, dur: 0.24, w: 1.6, a: 0.78 });
      segs.push({ x1: rx, y1: tr.bot, x2: rx, y2: tr.top, delay: d + 0.02, dur: 0.24, w: 1.8, a: 0.85, color: tr.crimsonCrown ? CONFIG.colors.cityCrimsonSoft : '#5F8DE8' });
      segs.push({ x1: sx, y1: tr.bot + skew, x2: sx, y2: tr.top + skew, delay: d + 0.02, dur: 0.22, w: 1.2, a: 0.45 });
      segs.push({ x1: lx, y1: tr.top, x2: rx, y2: tr.top, delay: d + 0.14, dur: 0.14, w: 1.6, color: tr.crimsonCrown ? CONFIG.colors.cityCrimsonSoft : '#5F8DE8' });
    });

    // Illuminated needle spire reaching y=136
    segs.push({ x1: tx - 11, y1: 232, x2: tx - 3, y2: 184, delay: 0.26, dur: 0.18, w: 2.0, color: '#E8CCFF' });
    segs.push({ x1: tx + 11, y1: 232, x2: tx + 3, y2: 184, delay: 0.26, dur: 0.18, w: 2.0, color: '#E8CCFF' });
    segs.push({ x1: tx, y1: 232, x2: tx, y2: TARGET_TOWER_BASE.spireTopY, delay: 0.28, dur: 0.18, w: 2.2, color: CONFIG.colors.cityCrimson });

    // Dense crisp vertical office light columns down main shaft & violet transition toward base
    const rng = mulberry32(8821);
    const litWindows = [];
    tiers.forEach((tr, ti) => {
      if (ti >= 3) return;
      for (let f = 0; f < tr.floors; f++) {
        const yFrac = lerp(tr.top, tr.bot, f / tr.floors) / 920;
        for (let c = 0; c < tr.cols; c++) {
          const density = ti === 1 ? 0.68 : 0.28;
          if (rng() < density) {
            litWindows.push({
              ti, f, c,
              tone: yFrac > 0.72 ? (rng() > 0.35 ? 'violet' : 'red') : yFrac > 0.52 ? 'softBlue' : 'brightBlue',
            });
          }
        }
      }
    });

    return { x: tx, tiers, segs, litWindows };
  }

  function buildParallaxCanyon() {
    const rng = mulberry32(13379);
    const makeLayer = (count, spanW, minH, maxH, minW, maxW, yBase, sideMul, minF, maxF, minC, maxC) => {
      const list = [];
      let cursor = -400;
      for (let i = 0; i < count; i++) {
        const w = minW + rng() * (maxW - minW);
        const hh = minH + rng() * (maxH - minH);
        const gap = 14 + rng() * 52;
        const floors = minF + Math.floor(rng() * (maxF - minF));
        const cols = minC + Math.floor(rng() * (maxC - minC));
        list.push({
          x: cursor, w, top: yBase - hh, bottom: 1220, sideW: w * sideMul,
          floors, cols,
          stepped: rng() > 0.35,
          slantRoof: rng() > 0.72 ? (rng() > 0.5 ? 28 : -28) : 0,
          xBraceBand: rng() > 0.45 ? Math.floor(floors * 0.38) : -1,
          antenna: rng() > 0.35 ? 55 + rng() * 110 : 0,
          waterTower: rng() > 0.62,
          theme: rng() > 0.72 ? 'blueGlass' : rng() > 0.42 ? 'redDeco' : 'mixed',
          beaconPhase: rng() * Math.PI * 2,
          lit: generateOfficeWindows(rng, floors, cols, 0.22, rng() > 0.45 ? 0.62 : 0.32),
        });
        cursor += w + gap;
      }
      return { list, period: Math.max(spanW, cursor) };
    };

    const far = makeLayer(26, 4400, 480, 920, 145, 255, 1100, 0.22, 24, 38, 7, 12);
    const mid = makeLayer(22, 4800, 620, 1140, 210, 355, 1120, 0.26, 34, 52, 9, 15);

    const near = [
      { x: 40, w: 350, top: -90, bottom: 1220, sideW: 92, cols: 13, floors: 54, xBraceBand: 24, theme: 'redDeco', lit: generateOfficeWindows(rng, 54, 13, 0.22, 0.65) },
      { x: 520, w: 315, top: 155, bottom: 1220, sideW: 82, cols: 11, floors: 44, stepped: true, antenna: 95, waterTower: true, theme: 'blueGlass', lit: generateOfficeWindows(rng, 44, 11, 0.24, 0.28) },
      { x: 1120, w: 335, top: 56, bottom: 1220, sideW: 88, cols: 12, floors: 48, anchorIdx: 0, xBraceBand: 16, hvac: true, theme: 'redDeco', lit: generateOfficeWindows(rng, 48, 12, 0.22, 0.60) },
      { x: 1585, w: 340, top: 175, bottom: 1220, sideW: 86, cols: 12, floors: 42, stepped: true, antenna: 110, theme: 'mixed', lit: generateOfficeWindows(rng, 42, 12, 0.22, 0.55) },
      { x: 2140, w: 355, top: 52, bottom: 1220, sideW: 94, cols: 13, floors: 50, anchorIdx: 1, xBraceBand: 18, hvac: true, theme: 'blueGlass', lit: generateOfficeWindows(rng, 50, 13, 0.24, 0.30) },
      { x: 2630, w: 380, top: -110, bottom: 1220, sideW: 102, cols: 14, floors: 56, xBraceBand: 22, theme: 'redDeco', lit: generateOfficeWindows(rng, 56, 14, 0.22, 0.64) },
      { x: 3150, w: 325, top: 140, bottom: 1220, sideW: 84, cols: 11, floors: 45, stepped: true, waterTower: true, theme: 'mixed', lit: generateOfficeWindows(rng, 45, 11, 0.22, 0.52) },
    ];

    const fgWipes = [
      { x: 920, w: 220, top: 835, cols: 7, floors: 9, antenna: 88 },
      { x: 1940, w: 260, top: 810, cols: 8, floors: 10, waterTower: true },
      { x: 2940, w: 230, top: 830, cols: 7, floors: 9, antenna: 76 },
      { x: 3880, w: 270, top: 805, cols: 8, floors: 10, hvac: true },
      { x: 4780, w: 240, top: 838, cols: 7, floors: 9, antenna: 92 },
    ];

    return { far, mid, near, fgWipes };
  }

  function buildAmbientParticles(count, seed) {
    const rng = mulberry32(seed);
    const out = [];
    for (let i = 0; i < count; i++) {
      const cPick = rng();
      out.push({
        x: rng() * W, y: rng() * H, r: 0.8 + rng() * 1.8,
        vx: -14 - rng() * 24, vy: -4 + (rng() - 0.5) * 14, phase: rng() * Math.PI * 2,
        color: cPick < 0.72 ? CONFIG.colors.cityCyanBright : cPick < 0.88 ? CONFIG.colors.cyan : CONFIG.colors.red,
        alpha: 0.16 + rng() * 0.36,
      });
    }
    return out;
  }

  const shot1Skyline = buildShot1Skyline();
  const targetTower = buildTargetTower();
  const canyon = buildParallaxCanyon();
  const dustParticles = buildAmbientParticles(64, 7771);

  /* -------------------------------------------------------------------------
     Shot 1–3 Foreground Rooftop: Dark Brick Parapet, Steel Fire Escape,
     Water Tower, Glowing Crimson Multi-Pane Windows & Spider Graffiti Emblem
     ------------------------------------------------------------------------- */
  function drawSpiderGraffiti(g, cx, cy, sc, alpha) {
    if (alpha <= 0.01) return;
    g.save();
    g.translate(cx, cy);
    g.scale(sc, sc);
    g.globalAlpha = alpha;
    g.fillStyle = '#9E1E2E';
    g.strokeStyle = '#B8283A';
    g.lineCap = 'round';
    g.lineJoin = 'miter';

    // Abdomen & cephalothorax painted emblem
    g.beginPath();
    g.moveTo(0, -34); g.lineTo(9, -20); g.lineTo(6, -10); g.lineTo(14, 6);
    g.lineTo(11, 24); g.lineTo(0, 38); g.lineTo(-11, 24); g.lineTo(-14, 6);
    g.lineTo(-6, -10); g.lineTo(-9, -20);
    g.closePath();
    g.fill();

    // Jagged 8 spider legs sweeping left & right
    const legs = [
      [[-8, -14], [-34, -44], [-46, -86]],
      [[-10, -6], [-48, -24], [-64, -64]],
      [[-11, 4], [-50, 12], [-58, 56]],
      [[-8, 14], [-34, 40], [-36, 76]],
    ];
    for (const side of [-1, 1]) {
      g.lineWidth = 6.2;
      g.beginPath();
      for (const poly of legs) {
        g.moveTo(poly[0][0] * side, poly[0][1]);
        g.lineTo(poly[1][0] * side, poly[1][1]);
        g.lineTo(poly[2][0] * side, poly[2][1]);
      }
      g.stroke();

      // Finer jagged outer claw tips & drip streaks
      g.lineWidth = 2.6;
      g.beginPath();
      for (const poly of legs) {
        const tip = poly[2];
        g.moveTo(tip[0] * side, tip[1]);
        g.lineTo((tip[0] + (tip[1] < 0 ? -4 : 3)) * side, tip[1] + (tip[1] < 0 ? -12 : 14));
      }
      g.stroke();
    }
    g.restore();
  }

  function drawBrickLedge(drawP, alpha, shiftX = 0, shiftY = 0, heroGlow = 0) {
    if (alpha <= 0.005 || drawP <= 0.001) return;
    const vis = smoothstep(0.02, 0.36, drawP) * alpha;

    ctx.save(); bctx.save();
    ctx.translate(shiftX, shiftY);
    bctx.translate(shiftX, shiftY);

    // 1. Far-left Brick Building Corner + Silhouette Steel Fire Escape + Water Tower
    if (vis > 0.01) {
      ctx.save();
      ctx.globalAlpha = vis;

      // Left upper building mass (extended to viewport top & left edges for ultrawide/portrait)
      const leftExtX = Math.min(-120, visX0 - 120);
      const leftExtY = Math.min(-100, visY0 - 120);
      const leftGrad = ctx.createLinearGradient(leftExtX, 0, 215, 0);
      leftGrad.addColorStop(0, '#050610');
      leftGrad.addColorStop(0.75, '#090917');
      leftGrad.addColorStop(1, '#120D1D');
      ctx.fillStyle = leftGrad;
      ctx.fillRect(leftExtX, leftExtY, 206 - leftExtX, 725 - leftExtY);

      // Faint red/indigo brick courses on left wall
      ctx.fillStyle = 'rgba(42, 16, 28, 0.42)';
      for (let r = 0; r < 18; r++) {
        const by = 40 + r * 36;
        for (let bx = -100 + (r % 2) * 32; bx < 188; bx += 64) {
          if ((r * 7 + bx) % 5 === 0) ctx.fillRect(bx, by, 42, 16);
        }
      }

      // Cool moonlight vertical rim edge on right corner of left building
      ctx.strokeStyle = hexAlpha('#2C4B9E', vis * 0.72);
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(206, -100); ctx.lineTo(206, 712);
      ctx.stroke();

      // Silhouetted Steel Fire Escape on far-left wall
      const feCol = '#04060E';
      const feRim = '#1E346E';
      for (const fy of [68, 226, 384]) {
        ctx.fillStyle = feCol;
        ctx.fillRect(-60, fy, 198, 12);
        ctx.fillRect(-60, fy - 42, 198, 4);
        ctx.strokeStyle = feCol;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        for (let px = -50; px <= 134; px += 16) {
          ctx.moveTo(px, fy - 42); ctx.lineTo(px, fy);
        }
        ctx.stroke();
        // Faint moonlight glints along horizontal balcony top rail
        ctx.strokeStyle = hexAlpha(feRim, vis * 0.55);
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(20, fy - 42); ctx.lineTo(138, fy - 42);
        ctx.stroke();
      }
      // Diagonal zigzag steel stairs between landings
      ctx.strokeStyle = feCol;
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(118, 68); ctx.lineTo(14, 226);
      ctx.moveTo(20, 226); ctx.lineTo(126, 384);
      ctx.moveTo(124, 384); ctx.lineTo(36, 535);
      ctx.stroke();

      // Rooftop Wooden Water Tower perched on far-left parapet (x=185, tucked cleanly left/behind hero head)
      const wtX = 185;
      const wtTop = 278;
      const wtDeck = 428;
      const wtBase = 710;
      ctx.strokeStyle = hexAlpha('#2B499B', vis * 0.72);
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(wtX - 42, wtDeck); ctx.lineTo(wtX - 58, wtBase);
      ctx.moveTo(wtX + 42, wtDeck); ctx.lineTo(wtX + 58, wtBase);
      ctx.moveTo(wtX - 18, wtDeck); ctx.lineTo(wtX - 24, wtBase);
      ctx.moveTo(wtX + 18, wtDeck); ctx.lineTo(wtX + 24, wtBase);
      ctx.lineWidth = 3.0;
      ctx.moveTo(wtX - 46, wtDeck + 45); ctx.lineTo(wtX + 48, wtDeck + 125);
      ctx.moveTo(wtX + 46, wtDeck + 45); ctx.lineTo(wtX - 48, wtDeck + 125);
      ctx.moveTo(wtX - 50, wtDeck + 125); ctx.lineTo(wtX + 54, wtDeck + 205);
      ctx.moveTo(wtX + 50, wtDeck + 125); ctx.lineTo(wtX - 54, wtDeck + 205);
      ctx.stroke();

      // Wooden tank barrel & conical roof
      ctx.fillStyle = '#0B122C';
      ctx.fillRect(wtX - 48, wtTop + 34, 96, wtDeck - wtTop - 34);
      ctx.fillStyle = '#1D3375';
      ctx.fillRect(wtX + 18, wtTop + 34, 28, wtDeck - wtTop - 34); // moonlit right staves
      ctx.beginPath();
      ctx.moveTo(wtX - 54, wtTop + 34);
      ctx.lineTo(wtX, wtTop);
      ctx.lineTo(wtX + 54, wtTop + 34);
      ctx.closePath();
      ctx.fillStyle = '#0A1028';
      ctx.fill();
      // Moonlight rim on conical roof & hoops
      ctx.strokeStyle = hexAlpha('#4A79DF', vis * 0.88);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(wtX, wtTop); ctx.lineTo(wtX + 54, wtTop + 34);
      ctx.moveTo(wtX - 48, wtTop + 62); ctx.lineTo(wtX + 48, wtTop + 62);
      ctx.moveTo(wtX - 48, wtTop + 98); ctx.lineTo(wtX + 48, wtTop + 98);
      ctx.moveTo(wtX - 56, wtDeck); ctx.lineTo(wtX + 56, wtDeck);
      ctx.stroke();

      // 2. Main Foreground Brick Parapet Wall (supporting Spider-Man crouch perch at y=708..772, full-bleed down to visY1)
      const wallExtX = Math.min(-120, visX0 - 120);
      const wallExtBot = Math.max(1180, visY1 + 160);
      const wallGrad = ctx.createLinearGradient(0, 708, 0, wallExtBot);
      wallGrad.addColorStop(0, '#090A18');
      wallGrad.addColorStop(0.22, '#140B1A');
      wallGrad.addColorStop(0.65, '#190C19');
      wallGrad.addColorStop(1, '#090610');
      ctx.fillStyle = wallGrad;
      ctx.beginPath();
      ctx.moveTo(wallExtX, 708); ctx.lineTo(892, 718); ctx.lineTo(955, 778); ctx.lineTo(955, wallExtBot); ctx.lineTo(wallExtX, wallExtBot);
      ctx.closePath();
      ctx.fill();

      // Top parapet stone surface sloping cleanly from back edge to front cornice
      const ledgeGrad = ctx.createLinearGradient(0, 708, 0, 868);
      ledgeGrad.addColorStop(0, '#101B3C');
      ledgeGrad.addColorStop(0.65, '#090D1F');
      ledgeGrad.addColorStop(1, '#060712');
      ctx.fillStyle = ledgeGrad;
      ctx.beginPath();
      ctx.moveTo(-120, 708); ctx.lineTo(892, 718); ctx.lineTo(952, 772); ctx.lineTo(-120, 868);
      ctx.closePath();
      ctx.fill();

      // Brick masonry courses along front wall
      ctx.strokeStyle = 'rgba(130, 38, 48, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let r = 0; r < 9; r++) {
        const yL = 944 + r * 32;
        const yR = 828 + r * 34;
        ctx.moveTo(-120, yL); ctx.lineTo(942, yR);
        const offset = (r % 2) * 38;
        for (let bx = -90 + offset; bx < 920; bx += 76) {
          const u = (bx + 120) / 1062;
          const yy = lerp(yL, yR, u);
          ctx.moveTo(bx, yy); ctx.lineTo(bx, yy + 32);
        }
      }
      ctx.stroke();

      // Painted Crimson Spider Emblem Graffiti visibly on the lower-left wall under Spider-Man's feet
      drawSpiderGraffiti(ctx, 185, 972, 1.15, vis * 0.88);
      drawSpiderGraffiti(bctx, 185, 972, 1.15, vis * 0.28);

      // Warm subtle red + cyan reflection beneath Spider-Man on roof stone
      if (heroGlow > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const ag = ctx.createRadialGradient(545, 768, 24, 545, 768, 260);
        ag.addColorStop(0, hexAlpha(CONFIG.colors.cityCrimson, 0.24 * heroGlow * vis));
        ag.addColorStop(0.5, hexAlpha(CONFIG.colors.cityElectricBlue, 0.10 * heroGlow * vis));
        ag.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.moveTo(-120, 708); ctx.lineTo(892, 718); ctx.lineTo(952, 772); ctx.lineTo(-120, 868);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 3. Glowing Scarlet Multi-Pane Windows on Lower-Right Brick Shed Bulkhead (reference red windows!)
      const winStartP = smoothstep(0.18, 0.65, drawP) * alpha;
      if (winStartP > 0.01) {
        const brickWins = [
          { x: 618, y: 866, w: 62, h: 112, cols: 2, rows: 3 },
          { x: 734, y: 856, w: 72, h: 118, cols: 2, rows: 3 },
        ];
        for (const bw of brickWins) {
          // Warm crimson light spill onto surrounding dark bricks
          const spill = ctx.createRadialGradient(bw.x + bw.w * 0.5, bw.y + bw.h * 0.5, 10, bw.x + bw.w * 0.5, bw.y + bw.h * 0.5, 130);
          spill.addColorStop(0, hexAlpha('#FF1E22', 0.36 * winStartP));
          spill.addColorStop(1, 'rgba(18, 8, 16, 0)');
          ctx.fillStyle = spill;
          ctx.fillRect(bw.x - 70, bw.y - 50, bw.w + 140, bw.h + 100);

          // Recessed stone lintel & sill
          ctx.fillStyle = '#07050C';
          ctx.fillRect(bw.x - 5, bw.y - 8, bw.w + 10, 8);
          ctx.fillRect(bw.x - 5, bw.y + bw.h, bw.w + 10, 7);

          // Glowing blazing crimson glass interior
          const wg = ctx.createLinearGradient(bw.x, bw.y, bw.x, bw.y + bw.h);
          wg.addColorStop(0, '#FF4D36');
          wg.addColorStop(0.55, '#FF1A1E');
          wg.addColorStop(1, '#A60C18');
          ctx.globalAlpha = winStartP;
          ctx.fillStyle = wg;
          ctx.fillRect(bw.x, bw.y, bw.w, bw.h);

          // Window sash mullions
          ctx.fillStyle = '#120810';
          for (let c = 1; c < bw.cols; c++) {
            ctx.fillRect(bw.x + (bw.w * c) / bw.cols - 2.5, bw.y, 5, bw.h);
          }
          for (let r = 1; r < bw.rows; r++) {
            ctx.fillRect(bw.x, bw.y + (bw.h * r) / bw.rows - 2.5, bw.w, 5);
          }

          // Bloom glow
          bctx.save();
          bctx.globalAlpha = winStartP * 0.65;
          bctx.fillStyle = '#FF2A32';
          bctx.fillRect(bw.x, bw.y, bw.w, bw.h);
          bctx.restore();
        }

        // Stepped neighbor roof facade extending right toward harbor edge (x=885..1185) with blue & red windows
        ctx.globalAlpha = vis;
        ctx.fillStyle = '#090C1C';
        ctx.fillRect(928, 868, 228, Math.max(260, visY1 - 868 + 160));
        ctx.fillStyle = '#1B3475';
        ctx.fillRect(928, 868, 228, 5);
        for (const sw of [
          { x: 964, y: 904, w: 34, h: 48, col: '#FF3232' },
          { x: 1018, y: 904, w: 32, h: 48, col: '#FF2A36' },
          { x: 1084, y: 904, w: 38, h: 52, col: '#3B95FF' },
          { x: 964, y: 974, w: 34, h: 44, col: '#2C75E0' },
          { x: 1084, y: 974, w: 38, h: 48, col: '#6CB8FF' },
        ]) {
          ctx.globalAlpha = winStartP * 0.92;
          ctx.fillStyle = sw.col;
          ctx.fillRect(sw.x, sw.y, sw.w, sw.h);
          ctx.fillStyle = '#090C1C';
          ctx.fillRect(sw.x + sw.w * 0.5 - 1.5, sw.y, 3, sw.h);
          ctx.fillRect(sw.x, sw.y + sw.h * 0.5 - 1.5, sw.w, 3);
        }
      }

      // Cool moonlight coping bevel lines along top roof parapet edge
      ctx.globalAlpha = vis;
      ctx.strokeStyle = hexAlpha('#4372D4', 0.85);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-120, 708); ctx.lineTo(892, 718); ctx.lineTo(952, 772);
      ctx.moveTo(-120, 868); ctx.lineTo(952, 772);
      ctx.stroke();

      ctx.strokeStyle = hexAlpha('#233C82', 0.72);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-120, 932); ctx.lineTo(952, 818);
      ctx.moveTo(952, 772); ctx.lineTo(952, 1180);
      ctx.stroke();

      ctx.restore();
    }

    ctx.restore(); bctx.restore();
  }

  function drawHorizonGrid() {
    // Ground-plane grid suppressed in painterly pixel-city mode so East River & rooftops shine cleanly
  }

  /* -------------------------------------------------------------------------
     Brooklyn Bridge & East River Animated Reflections (Lower-Right Harbor)
     ------------------------------------------------------------------------- */
  function drawBrooklynBridgeAndHarbor(drawP, alpha, t) {
    if (alpha <= 0.005 || drawP <= 0.005) return;
    const vis = smoothstep(0.06, 0.48, drawP) * alpha;
    if (vis <= 0.005) return;

    const riverTop = 858;
    const towerX = 1735;
    const towerW = 144;
    const towerTop = 556;
    const deckAtTowerY = 738;
    const deckLeftX = 1090;
    const deckLeftY = 812;
    const deckRightX = 1980;
    const deckRightY = 716;

    ctx.save();

    // 1. East River Harbor Water & Shoreline Promenade (originates cleanly behind foreground waterfront piers at x=1080 so left skyline runs full-height to the bottom edge)
    const waterExtR = Math.max(W + 160, visX1 + 180);
    const waterExtBot = Math.max(H + 180, visY1 + 260);
    const waterGrad = ctx.createLinearGradient(0, riverTop, 0, waterExtBot);
    waterGrad.addColorStop(0, '#070C26');
    waterGrad.addColorStop(0.28, '#0A1132');
    waterGrad.addColorStop(0.68, '#060A20');
    waterGrad.addColorStop(1, '#040716');
    ctx.globalAlpha = vis;
    ctx.fillStyle = waterGrad;
    ctx.fillRect(1080, riverTop, waterExtR - 1080, waterExtBot - riverTop);

    // Harbor seawall promenade ledge at riverTop right of waterfront piers
    ctx.fillStyle = '#15255A';
    ctx.fillRect(1080, riverTop - 3, waterExtR - 1080, 4);

    // Distant waterfront lights along promenade
    const lightFade = smoothstep(0.22, 0.72, drawP) * alpha;
    if (lightFade > 0.01) {
      for (let wx = 1140; wx <= Math.max(1920, visX1 + 80); wx += 28) {
        ctx.globalAlpha = lightFade * (0.45 + 0.35 * ((wx * 13) % 5) / 5);
        ctx.fillStyle = wx % 56 === 0 ? '#FFB06B' : '#FF5A6E';
        ctx.fillRect(wx, riverTop - 4, 4, 3);
      }

      // Vertical Shimmering Pixel-Art Water Reflections (crimson, electric blue, warm amber)
      const reflectBands = [
        { x0: 1275, x1: 1485, cols: ['#8C1A48', '#D82756', '#FF4C6E'], seed: 11 },
        { x0: 1515, x1: 1705, cols: ['#2563EB', '#4B9CFF', '#90D0FF'], seed: 29 },
        { x0: 1690, x1: 1890, cols: ['#B5375C', '#FF7B54', '#FFB36C'], seed: 47 },
      ];
      for (const band of reflectBands) {
        const rows = Math.max(26, Math.ceil((waterExtBot - riverTop) / 10));
        for (let r = 0; r < rows; r++) {
          const ry = riverTop + 6 + r * 8.5;
          if (ry > waterExtBot) break;
          const depth = r / rows;
          const waveX = Math.sin(t * 2.9 + r * 0.75 + band.seed) * (6 + depth * 10);
          const count = 2 + ((r + band.seed) % 3);
          for (let k = 0; k < count; k++) {
            const u = (k + 0.5 + Math.sin(r * 1.9 + band.seed) * 0.25) / count;
            const rw = 14 + ((r * 7 + k * 13) % 28);
            const rx = lerp(band.x0, band.x1 - rw, clamp(u, 0, 1)) + waveX;
            const flicker = 0.58 + 0.42 * Math.sin(t * 3.8 + r + k * 2.1);
            ctx.globalAlpha = lightFade * lerp(0.82, 0.22, depth) * flicker;
            ctx.fillStyle = band.cols[(r + k) % band.cols.length];
            ctx.fillRect(Math.round(rx / 2) * 2, Math.round(ry / 2) * 2, rw, 4);
          }
        }
      }

      // Bloom shimmer on East River highlights
      bctx.save();
      bctx.globalAlpha = lightFade * 0.26;
      bctx.fillStyle = '#D92E5E';
      bctx.fillRect(1300, riverTop + 14, 160, 135);
      bctx.fillStyle = '#3B8CFF';
      bctx.fillRect(1535, riverTop + 14, 145, 145);
      bctx.restore();
    }

    // 2. Main Catenary Suspension Cables & Diagonal Stay Fan
    ctx.globalAlpha = vis;
    const txLeft = towerX - towerW * 0.34;
    const txRight = towerX + towerW * 0.34;
    const sagPeakY = 762;
    const cableSagCtrlX = 1385;
    const cableSagCtrlY = 812;

    ctx.strokeStyle = '#1E3168';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    // Main left parabolic span
    ctx.moveTo(deckLeftX, 782);
    ctx.quadraticCurveTo(cableSagCtrlX, cableSagCtrlY, txLeft, towerTop + 8);
    // Main right parabolic span
    ctx.moveTo(txRight, towerTop + 8);
    ctx.quadraticCurveTo(1865, 692, deckRightX, 616);
    // Second parallel background cable for 3D bridge depth
    ctx.moveTo(deckLeftX, 792);
    ctx.quadraticCurveTo(cableSagCtrlX + 16, cableSagCtrlY + 10, txRight - 8, towerTop + 12);
    ctx.stroke();

    // Vertical steel suspender ropes along main curve
    ctx.strokeStyle = hexAlpha('#2B448A', vis * 0.82);
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    for (let x = deckLeftX + 18; x < towerX - 48; x += 22) {
      const s = (x - deckLeftX) / (txLeft - deckLeftX);
      const u = 1 - s;
      const cy = u * u * 782 + 2 * u * s * cableSagCtrlY + s * s * (towerTop + 8);
      const dy = lerp(deckLeftY, deckAtTowerY, (x - deckLeftX) / (towerX - deckLeftX));
      if (dy > cy) {
        ctx.moveTo(x, cy);
        ctx.lineTo(x, dy);
      }
    }
    for (let x = txRight + 16; x < deckRightX; x += 24) {
      const s = (x - txRight) / (deckRightX - txRight);
      const u = 1 - s;
      const cy = u * u * (towerTop + 8) + 2 * u * s * 692 + s * s * 616;
      const dy = lerp(deckAtTowerY, deckRightY, (x - towerX) / (deckRightX - towerX));
      if (dy > cy) {
        ctx.moveTo(x, cy);
        ctx.lineTo(x, dy);
      }
    }
    // Radiating Brooklyn Bridge diagonal stay cables from tower summit
    for (let k = 0; k < 10; k++) {
      const targetX = lerp(1310, towerX - 66, k / 9);
      const targetY = lerp(deckLeftY, deckAtTowerY, (targetX - deckLeftX) / (towerX - deckLeftX));
      ctx.moveTo(txLeft, towerTop + 12);
      ctx.lineTo(targetX, targetY);
    }
    ctx.stroke();

    // 3. Sweeping Bridge Roadway Deck & Warm Amber-Coral Streetlamps
    ctx.fillStyle = '#070B1E';
    ctx.beginPath();
    ctx.moveTo(deckLeftX, deckLeftY - 4);
    ctx.lineTo(towerX + 40, deckAtTowerY - 6);
    ctx.lineTo(deckRightX, deckRightY - 6);
    ctx.lineTo(deckRightX, deckRightY + 14);
    ctx.lineTo(towerX + 40, deckAtTowerY + 14);
    ctx.lineTo(deckLeftX, deckLeftY + 10);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#3353A4';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(deckLeftX, deckLeftY - 4);
    ctx.lineTo(towerX + 40, deckAtTowerY - 6);
    ctx.lineTo(deckRightX, deckRightY - 6);
    ctx.stroke();

    if (lightFade > 0.01) {
      bctx.save();
      bctx.globalAlpha = lightFade * 0.45;
      bctx.fillStyle = '#FF9C66';
      for (let lx = deckLeftX + 16; lx <= 1930; lx += 28) {
        const ly = lx <= towerX
          ? lerp(deckLeftY, deckAtTowerY, (lx - deckLeftX) / (towerX - deckLeftX))
          : lerp(deckAtTowerY, deckRightY, (lx - towerX) / (deckRightX - towerX));
        ctx.globalAlpha = lightFade * 0.92;
        ctx.fillStyle = '#FFB673';
        ctx.fillRect(lx - 2, ly - 9, 4, 4);
        ctx.globalAlpha = lightFade * 0.35;
        ctx.fillStyle = '#FF6A4A';
        ctx.fillRect(lx - 4, ly - 11, 8, 8);
        bctx.fillRect(lx - 3, ly - 10, 6, 6);
      }
      bctx.restore();
    }

    // 4. Brooklyn Bridge Iconic Gothic Double-Arch Stone Tower (silhouetted crisp over deck)
    ctx.globalAlpha = vis;
    const tL = towerX - towerW * 0.5;
    const tR = towerX + towerW * 0.5;
    const archW = 30;
    const archGap = 18;
    const archBaseY = deckAtTowerY - 2;
    const archPeakY = towerTop + 44;

    // Draw solid masonry tower with two open pointed Gothic lancet windows via even-odd fill
    ctx.fillStyle = '#080C20';
    ctx.beginPath();
    ctx.moveTo(tL, riverTop + 26);
    ctx.lineTo(tL + 4, towerTop + 26);
    ctx.lineTo(tL - 4, towerTop + 18);
    ctx.lineTo(tL - 4, towerTop);
    ctx.lineTo(tR + 4, towerTop);
    ctx.lineTo(tR + 4, towerTop + 18);
    ctx.lineTo(tR - 4, towerTop + 26);
    ctx.lineTo(tR, riverTop + 26);
    ctx.closePath();

    // Two pointed Gothic arches carved open
    for (const acx of [towerX - archW * 0.5 - archGap * 0.5, towerX + archW * 0.5 + archGap * 0.5]) {
      ctx.moveTo(acx - archW * 0.5, archBaseY);
      ctx.lineTo(acx - archW * 0.5, archPeakY + 30);
      ctx.quadraticCurveTo(acx - archW * 0.42, archPeakY + 4, acx, archPeakY);
      ctx.quadraticCurveTo(acx + archW * 0.42, archPeakY + 4, acx + archW * 0.5, archPeakY + 30);
      ctx.lineTo(acx + archW * 0.5, archBaseY);
      ctx.closePath();
    }
    ctx.fill('evenodd');

    // Moonlight stone cornice & buttress highlights + flagpole beacon
    ctx.strokeStyle = hexAlpha('#355AB8', vis * 0.85);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(tL - 4, towerTop); ctx.lineTo(tR + 4, towerTop);
    ctx.moveTo(tL - 2, towerTop + 18); ctx.lineTo(tR + 2, towerTop + 18);
    ctx.moveTo(tL + 4, towerTop + 26); ctx.lineTo(tL, riverTop + 22);
    ctx.moveTo(towerX, towerTop); ctx.lineTo(towerX, towerTop - 32);
    ctx.stroke();
    drawSparkDot(towerX, towerTop - 34, 2.2, CONFIG.colors.cityCrimson, vis * (0.55 + 0.45 * Math.sin(t * 4.0)));

    ctx.restore();
  }

  function drawSkyline(drawP, alpha, panX = 0, panY = 0, beamScanX = null, beamAlpha = 0, targetLockPulse = 0, t = 0) {
    if (alpha <= 0.005) return;

    const drawFacadeDetails = (b, fillAlpha, layerIdx) => {
      if (fillAlpha <= 0.02) return;
      const baseBot = Math.min(b.bottom, 1180);
      const drawBot = Math.max(b.bottom, visY1 + 260);
      const floorStep = (baseBot - b.top) / Math.max(8, b.floors);
      const colStep = b.w / b.cols;
      const winReveal = smoothstep(0.10, 0.55, drawP - b.delay);

      // Architectural curtain-wall mullions & floor spandrel bands grounded cleanly to bottom of viewport
      if (winReveal > 0.05) {
        ctx.save();
        ctx.strokeStyle = hexAlpha(layerIdx === 0 ? '#182A66' : layerIdx === 1 ? '#223D8A' : '#2C4CA6', alpha * winReveal * (layerIdx === 0 ? 0.34 : 0.44));
        ctx.lineWidth = layerIdx === 2 ? 1.0 : 0.75;
        ctx.beginPath();
        for (let c = 1; c < b.cols; c++) {
          const mx = b.x + c * colStep;
          ctx.moveTo(mx, b.top); ctx.lineTo(mx, drawBot);
        }
        const totalFloors = Math.ceil((drawBot - b.top) / floorStep);
        for (let f = 1; f < totalFloors; f++) {
          const fy = b.top + f * floorStep;
          if (fy > drawBot) break;
          ctx.moveTo(b.x, fy); ctx.lineTo(b.x + b.w, fy);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Electric-blue illuminated upper curtain wall + bright glass floors for signature blue towers
      if (b.theme === 'blueGlass' && winReveal > 0.05) {
        const gH = Math.min(baseBot - b.top, (baseBot - b.top) * 0.62);
        const blueGlow = ctx.createLinearGradient(b.x, b.top, b.x, b.top + gH);
        blueGlow.addColorStop(0, hexAlpha('#62BCFF', 0.62 * winReveal * alpha));
        blueGlow.addColorStop(0.55, hexAlpha('#2B72E8', 0.34 * winReveal * alpha));
        blueGlow.addColorStop(1, 'rgba(12, 24, 62, 0)');
        ctx.fillStyle = blueGlow;
        ctx.fillRect(b.x, b.top, b.w, gH);
        ctx.fillStyle = hexAlpha('#9BD9FF', 0.35 * winReveal * alpha);
        for (let f = 1; f < Math.min(14, b.floors - 2); f += 2) {
          ctx.fillRect(b.x + 4, b.top + f * floorStep, b.w - 8, 2.5);
        }
      }

      if (b.stepped && b.theme === 'redDeco' && winReveal > 0.05) {
        const cw = b.w * 0.58;
        const cl = b.x + (b.w - cw) * 0.5;
        ctx.fillStyle = hexAlpha('#FF2C48', winReveal * alpha * 0.85);
        ctx.fillRect(cl + cw * 0.16, b.top - 40, cw * 0.68, 7);
        ctx.fillRect(cl + cw * 0.16, b.top - 24, cw * 0.68, 7);
      }

      if (b.roofBox && winReveal > 0.05) {
        const rbx = b.x + b.w * 0.22;
        const rbw = b.w * 0.38;
        ctx.fillStyle = '#070B20';
        ctx.fillRect(rbx, b.top - 26, rbw, 26);
        ctx.strokeStyle = hexAlpha('#2E52AE', alpha * winReveal * 0.8);
        ctx.lineWidth = 1.2;
        ctx.strokeRect(rbx, b.top - 26, rbw, 26);
        ctx.fillStyle = hexAlpha('#FF3242', alpha * winReveal * 0.72);
        ctx.fillRect(rbx + 8, b.top - 16, rbw * 0.28, 6);
      }
      if (b.hvac && winReveal > 0.05) {
        const hx = b.x + b.w * 0.64;
        ctx.fillStyle = '#070B20';
        ctx.fillRect(hx, b.top - 18, 36, 18);
        ctx.strokeStyle = hexAlpha('#2E52AE', alpha * winReveal * 0.75);
        ctx.strokeRect(hx, b.top - 18, 36, 18);
      }

      if (winReveal > 0.05 && b.litWindows.length > 0) {
        const wA = alpha * winReveal * (layerIdx === 0 ? 0.62 : 0.92);
        const ww = Math.max(3, colStep - 4);
        const wh = Math.max(3, Math.min(6, floorStep - 4));
        ctx.save();
        ctx.globalAlpha = wA;
        if (layerIdx >= 1) {
          bctx.save();
          bctx.globalAlpha = wA * 0.36;
        }
        for (const win of b.litWindows) {
          const wy = b.top + win.r * floorStep + 2;
          if (wy > baseBot - 4) continue;
          const wx = b.x + win.c * colStep + 2;
          const wCol = win.warm
            ? ((win.r + win.c) % 4 === 0 ? '#FF6A4A' : '#FF2C3B')
            : win.purple ? '#985CFF'
            : ((win.r + win.c) % 3 === 0 ? '#9CD7FF' : '#4296FF');
          ctx.fillStyle = wCol;
          ctx.fillRect(wx, wy, ww, wh);
          if (layerIdx >= 1 && (win.warm || b.theme === 'blueGlass')) {
            bctx.fillStyle = wCol;
            bctx.fillRect(wx, wy, ww, wh);
          }
        }
        ctx.restore();
        if (layerIdx >= 1) bctx.restore();
      }

      if (b.beaconPos && winReveal > 0.4) {
        const pulse = 0.42 + 0.58 * Math.max(0, Math.sin(t * 4.2 + b.beaconPhase));
        drawSparkDot(b.beaconPos.x, b.beaconPos.y, 2.2, CONFIG.colors.cityCrimson, alpha * winReveal * pulse);
      }
    };

    const drawLayer = (layerIdx, rimCol, wBase, aMul, baMul) => {
      const par = layerIdx === 0 ? 0.30 : layerIdx === 1 ? 0.56 : 0.84;
      ctx.save(); bctx.save();
      ctx.translate(panX * par, panY * par);
      bctx.translate(panX * par, panY * par);

      for (const b of shot1Skyline) {
        if (b.layer !== layerIdx) continue;
        const drawBot = Math.max(b.bottom, visY1 + 260);
        const boxFill = smoothstep(0.04, 0.38, drawP - b.delay);
        if (boxFill > 0.01) {
          ctx.save();
          ctx.globalAlpha = boxFill * alpha * (layerIdx === 2 ? 0.98 : layerIdx === 1 ? 0.95 : 0.86);
          const bGrad = ctx.createLinearGradient(b.x, b.top, b.x, drawBot);
          if (layerIdx === 0) {
            bGrad.addColorStop(0, '#09102E');
            bGrad.addColorStop(0.55, '#121948');
            bGrad.addColorStop(0.85, '#19143A');
            bGrad.addColorStop(1, '#06091A');
          } else {
            bGrad.addColorStop(0, '#0A1233');
            bGrad.addColorStop(0.52, '#0D1336');
            bGrad.addColorStop(0.82, '#1A1134');
            bGrad.addColorStop(1, '#050817');
          }
          ctx.fillStyle = bGrad;
          if (b.slantRoof) {
            ctx.beginPath();
            ctx.moveTo(b.x, drawBot); ctx.lineTo(b.x, b.top);
            ctx.lineTo(b.x + b.w, b.top + b.slantRoof); ctx.lineTo(b.x + b.w, drawBot);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillRect(b.x, b.top, b.w, drawBot - b.top);
          }
          // Darker shadowed left side face for crisp 3D depth
          ctx.fillStyle = layerIdx === 0 ? '#070C22' : '#060A1D';
          ctx.beginPath();
          ctx.moveTo(b.x - b.sideW, b.top + b.skew);
          ctx.lineTo(b.x, b.top);
          ctx.lineTo(b.x, drawBot);
          ctx.lineTo(b.x - b.sideW, drawBot);
          ctx.closePath();
          ctx.fill();
          if (b.stepped) {
            const cw = b.w * 0.58;
            ctx.fillStyle = layerIdx === 0 ? '#09102E' : '#0A1233';
            ctx.fillRect(b.x + (b.w - cw) * 0.5, b.top - 48, cw, 48);
          }
          ctx.restore();
        }

        drawFacadeDetails(b, boxFill, layerIdx);

        let scanPing = 0;
        if (beamScanX !== null && beamAlpha > 0.02 && layerIdx >= 1) {
          scanPing = Math.max(0, 1 - Math.abs(b.x + b.w * 0.5 - beamScanX) / 160) * beamAlpha;
        }
        drawSegmentList(b.segs, drawP, rimCol, wBase, alpha * aMul, baMul, false);
        if (drawBot > b.bottom + 2 && drawP > 0.25) {
          strokeBoth(
            (c) => {
              c.moveTo(b.x, b.bottom); c.lineTo(b.x, drawBot);
              c.moveTo(b.x + b.w, b.bottom); c.lineTo(b.x + b.w, drawBot);
              c.moveTo(b.x - b.sideW, b.bottom); c.lineTo(b.x - b.sideW, drawBot);
            },
            rimCol, wBase, alpha * aMul * smoothstep(0.25, 0.70, drawP), baMul * 0.45, 1.1
          );
        }
        if (scanPing > 0.04) {
          strokeBoth(
            (c) => { c.moveTo(b.x, b.bottom); c.lineTo(b.x, b.top); c.lineTo(b.x + b.w, b.top); c.lineTo(b.x + b.w, b.bottom); },
            CONFIG.colors.cityCyanBright, 1.8, scanPing * 0.65, 0.85
          );
        }
      }
      ctx.restore(); bctx.restore();
    };

    // Far & Mid Skyline
    drawLayer(0, '#1C316E', 0.95, 0.65, 0.14);
    drawLayer(1, '#2D52A8', 1.25, 0.80, 0.25);

    // Warm violet-magenta & crimson city mist pool right above the harbor & bridge (full-bleed width, soft top & bottom fade)
    const harborMist = smoothstep(0.10, 0.65, drawP) * alpha;
    if (harborMist > 0.01) {
      ctx.save();
      const mistG = ctx.createLinearGradient(0, 620, 0, 920);
      mistG.addColorStop(0, 'rgba(72, 24, 82, 0)');
      mistG.addColorStop(0.55, hexAlpha('#782268', 0.28 * harborMist));
      mistG.addColorStop(0.78, hexAlpha('#94285F', 0.30 * harborMist));
      mistG.addColorStop(1, 'rgba(20, 14, 48, 0)');
      ctx.fillStyle = mistG;
      ctx.fillRect(visX0 - 160, 620, visW + 320, 300);
      ctx.restore();
    }

    // Centerpiece Empire State Building (x=1152) with Crimson Floodlit Art Deco Crown
    ctx.save(); bctx.save();
    ctx.translate(panX * 0.78, panY * 0.78);
    bctx.translate(panX * 0.78, panY * 0.78);
    const ttFill = smoothstep(0.06, 0.42, drawP);
    if (ttFill > 0.01) {
      ctx.save();
      ctx.globalAlpha = ttFill * alpha * 0.97;
      targetTower.tiers.forEach((tr, ti) => {
        const lx = targetTower.x - tr.w / 2;
        const sx = lx - tr.side;
        const skew = 14 - ti * 2.0;

        if (tr.crimsonCrown) {
          const cg = ctx.createLinearGradient(lx, tr.top, lx, tr.bot);
          cg.addColorStop(0, '#FF2B46');
          cg.addColorStop(0.5, '#D41738');
          cg.addColorStop(1, '#681036');
          ctx.fillStyle = cg;
        } else {
          const tg = ctx.createLinearGradient(lx, tr.top, lx, tr.bot);
          tg.addColorStop(0, '#14235A');
          tg.addColorStop(0.55, '#121B4C');
          tg.addColorStop(1, '#070B20');
          ctx.fillStyle = tg;
        }
        ctx.fillRect(lx, tr.top, tr.w, tr.bot - tr.top);

        // Shadowed left Art Deco setback flank
        ctx.fillStyle = tr.crimsonCrown ? '#700C28' : '#060A1E';
        ctx.beginPath();
        ctx.moveTo(sx, tr.top + skew); ctx.lineTo(lx, tr.top);
        ctx.lineTo(lx, tr.bot); ctx.lineTo(sx, tr.bot + skew);
        ctx.closePath();
        ctx.fill();

        // Crimson vertical flutes on upper crown tiers
        if (tr.crimsonCrown) {
          ctx.fillStyle = '#FF7A88';
          for (let c = 1; c < tr.cols; c++) {
            const fx = lx + (tr.w * c) / tr.cols - 1.5;
            ctx.fillRect(fx, tr.top + 3, 3, tr.bot - tr.top - 6);
          }
        }
      });

      // Crimson crown floodlight bloom onto bctx
      const cTier = targetTower.tiers[3];
      bctx.save();
      bctx.globalAlpha = ttFill * alpha * 0.72;
      bctx.fillStyle = '#FF213F';
      bctx.fillRect(targetTower.x - cTier.w * 0.45, cTier.top, cTier.w * 0.9, cTier.bot - cTier.top + 18);
      bctx.restore();

      // Dense luminous vertical window stripes down main Empire State shaft
      const winFade = smoothstep(0.16, 0.72, drawP) * alpha;
      if (winFade > 0.01) {
        for (const win of targetTower.litWindows) {
          const tr = targetTower.tiers[win.ti];
          const lx = targetTower.x - tr.w / 2;
          const cStep = tr.w / tr.cols;
          const fStep = (tr.bot - tr.top) / tr.floors;
          const wx = lx + win.c * cStep + 3;
          const wy = tr.top + win.f * fStep + 2;
          if (wy > 920) continue;
          const col = win.tone === 'brightBlue' ? '#B8D4FF'
            : win.tone === 'softBlue' ? '#7096F0'
            : win.tone === 'violet' ? '#9163DE' : '#FF475C';
          ctx.globalAlpha = winFade * 0.88;
          ctx.fillStyle = col;
          ctx.fillRect(wx, wy, Math.max(3, cStep - 6), Math.max(3, Math.min(5, fStep - 4)));
        }
      }
      ctx.restore();
    }
    drawSegmentList(targetTower.segs, drawP, '#3E68C8', 1.5, alpha, 0.52, false);
    if (targetLockPulse > 0.01) {
      const tr = targetTower.tiers[3];
      const lx = targetTower.x - tr.w / 2;
      const rx = targetTower.x + tr.w / 2;
      strokeBoth(
        (c) => { c.moveTo(lx, tr.bot); c.lineTo(lx, tr.top); c.lineTo(rx, tr.top); c.lineTo(rx, tr.bot); },
        CONFIG.colors.cyanCore, 2.4, targetLockPulse * 0.9, 1.0
      );
      drawSparkDot(targetTower.x, TARGET_TOWER_BASE.spireTopY - 6, 4.2, CONFIG.colors.cyanCore, targetLockPulse * 0.95);
    }
    if (drawP > 0.45) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 5.0);
      drawSparkDot(targetTower.x, TARGET_TOWER_BASE.spireTopY - 4, 2.6, CONFIG.colors.cityCrimson, smoothstep(0.45, 0.85, drawP) * alpha * (0.45 + 0.55 * pulse));
    }
    ctx.restore(); bctx.restore();

    // East River Harbor Reflections + Brooklyn Bridge on Right Background, then Near Harbor Buildings
    ctx.save(); bctx.save();
    ctx.translate(panX * 0.68, panY * 0.68);
    bctx.translate(panX * 0.68, panY * 0.68);
    drawBrooklynBridgeAndHarbor(drawP, alpha, t);
    ctx.restore(); bctx.restore();

    drawLayer(2, '#2B4C9E', 1.45, 0.88, 0.34);
  }

  /* -------------------------------------------------------------------------
     High-Res Sprite Drawer (Main Canvas + Optical Bloom Layer)
     ------------------------------------------------------------------------- */
  function drawHeroSprite(spriteObj, x, y, w, h, opts = {}) {
    if (!spriteObj || !spriteObj.img) return;
    const {
      alpha = 1,
      rot = 0,
      pivotU = 0.5,
      pivotV = 0.5,
      bloomMul = 0.72,
      ghost = false,
      scaleX = 1,
      scaleY = 1,
    } = opts;
    if (alpha <= 0.005) return;

    const px = w * pivotU;
    const py = h * pivotV;

    const paint = (g, a, comp = null) => {
      g.save();
      if (comp) g.globalCompositeOperation = comp;
      g.globalAlpha = a;
      g.translate(x + px, y + py);
      g.rotate(rot);
      g.scale(scaleX, scaleY);
      g.drawImage(spriteObj.img, -px, -py, w, h);
      g.restore();
    };

    if (ghost) {
      paint(ctx, alpha * 0.38, 'lighter');
      paint(bctx, alpha * 0.65);
      return;
    }

    paint(ctx, alpha);
    if (bloomMul > 0.01) paint(bctx, alpha * bloomMul);
  }

  function spriteAnchorPt(x, y, w, h, u, v, rot = 0, pivotU = 0.5, pivotV = 0.5, scaleX = 1, scaleY = 1) {
    const px = w * pivotU;
    const py = h * pivotV;
    const lx = (u * w - px) * scaleX;
    const ly = (v * h - py) * scaleY;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    return {
      x: x + px + lx * c - ly * s,
      y: y + py + lx * s + ly * c,
    };
  }

  // Aerodynamic slipstream ribbons trailing off Spider-Man's limbs along his velocity vector
  function drawHeroSlipstream(streams, velDir, speedNorm, t, alpha = 1) {
    const s = clamp(speedNorm, 0, 1.5);
    if (s <= 0.08 || alpha <= 0.01) return;

    for (let k = 0; k < streams.length; k++) {
      const st = streams[k];
      const d = st.dir || velDir;
      const vLen = Math.hypot(d.x, d.y) || 1;
      const vx = -d.x / vLen;
      const vy = -d.y / vLen;
      const nx = -vy;
      const ny = vx;

      const len = st.len * (0.55 + s * 0.72);
      const pts = [];
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const ripple = Math.sin(u * 4.5 - t * 28 + k * 1.7) * (1.2 + u * 3.2) * u;
        const arcBend = st.bend ? st.bend * u * u : 0;
        pts.push({
          x: st.pt.x + vx * len * u + nx * (ripple + arcBend),
          y: st.pt.y + vy * len * u + ny * (ripple + arcBend),
        });
      }
      strokeTaperedCurve(
        pts,
        st.color || CONFIG.colors.cityCyanBright,
        st.width || 1.5,
        0.2,
        alpha * clamp(s * 0.68, 0, 0.72) * (st.alphaMul || 1),
        0.58,
        1.2
      );
    }
  }

  /* -------------------------------------------------------------------------
     Articulated Multi-Part Hero Rig Builder & Forward-Kinematics Renderer
     ------------------------------------------------------------------------- */
  const rigs = { crouch: null, leap: null, rush: null };

  function extractRigPart(spriteObj, polyUV, ellipsesUV, pu, pv) {
    const c = document.createElement('canvas');
    c.width = spriteObj.w;
    c.height = spriteObj.h;
    const g = c.getContext('2d');
    g.save();
    g.beginPath();
    if (polyUV && polyUV.length >= 3) {
      g.moveTo(polyUV[0][0] * spriteObj.w, polyUV[0][1] * spriteObj.h);
      for (let i = 1; i < polyUV.length; i++) {
        g.lineTo(polyUV[i][0] * spriteObj.w, polyUV[i][1] * spriteObj.h);
      }
      g.closePath();
    }
    if (ellipsesUV) {
      for (const e of ellipsesUV) {
        g.moveTo((e[0] + e[2]) * spriteObj.w, e[1] * spriteObj.h);
        g.ellipse(e[0] * spriteObj.w, e[1] * spriteObj.h, e[2] * spriteObj.w, e[3] * spriteObj.h, 0, 0, Math.PI * 2);
      }
    }
    g.clip('nonzero');
    if (spriteObj.img) g.drawImage(spriteObj.img, 0, 0, spriteObj.w, spriteObj.h);
    g.restore();
    c.__rigPart = { src: spriteObj.src, polyUV, ellipsesUV };
    return { canvas: c, w: spriteObj.w, h: spriteObj.h, pu, pv };
  }

  function buildHeroRigs() {
    const cs = sprites.crouch;
    rigs.crouch = {
      w: cs.w,
      h: cs.h,
      parts: {
        body: extractRigPart(cs, [[0.31, 0.44], [0.44, 0.21], [0.52, 0.16], [0.57, 0.17], [0.76, 0.16], [0.84, 0.28], [0.99, 0.50], [0.99, 1.00], [0.31, 1.00]], [[0.62, 0.46, 0.18, 0.18], [0.50, 0.22, 0.045, 0.05]], 0.72, 0.90),
        head: extractRigPart(cs, [[0.73, 0.01], [0.99, 0.01], [0.99, 0.34], [0.84, 0.34], [0.74, 0.22]], [[0.85, 0.18, 0.11, 0.14]], 0.83, 0.28),
        backUpperArm: extractRigPart(cs, [[0.27, 0.20], [0.53, 0.18], [0.54, 0.33], [0.28, 0.36]], [[0.51, 0.23, 0.05, 0.06], [0.30, 0.26, 0.05, 0.06]], 0.51, 0.23),
        backForearm: extractRigPart(cs, [[0.01, 0.28], [0.32, 0.22], [0.33, 0.34], [0.19, 0.53], [0.01, 0.54]], [[0.30, 0.26, 0.05, 0.06]], 0.30, 0.26),
      },
    };

    const ls = sprites.leap;
    const ss = sprites.swing;
    rigs.leap = {
      w: ls.w,
      h: ls.h,
      sw: ss.w,
      sh: ss.h,
      parts: {
        head: extractRigPart(ls, [[0.515, 0.03], [0.675, 0.03], [0.675, 0.18], [0.635, 0.238], [0.575, 0.238], [0.525, 0.185]], [[0.59, 0.145, 0.078, 0.098]], 0.585, 0.215),
        torso: extractRigPart(ls, [[0.415, 0.20], [0.64, 0.19], [0.685, 0.22], [0.655, 0.32], [0.615, 0.51], [0.55, 0.605], [0.445, 0.605], [0.39, 0.525], [0.385, 0.34], [0.395, 0.245]], [[0.50, 0.41, 0.11, 0.17], [0.425, 0.255, 0.035, 0.038]], 0.50, 0.40),
        frontUpperArm: extractRigPart(ls, [[0.645, 0.21], [0.77, 0.16], [0.80, 0.25], [0.67, 0.30]], [[0.665, 0.248, 0.044, 0.046], [0.765, 0.208, 0.036, 0.040]], 0.665, 0.248),
        frontForearm: extractRigPart(ls, [[0.75, 0.175], [0.862, 0.115], [0.89, 0.185], [0.78, 0.255]], [[0.765, 0.208, 0.036, 0.040], [0.868, 0.148, 0.025, 0.028]], 0.765, 0.208),
        thwipHand: extractRigPart(ls, [[0.848, 0.01], [0.995, 0.01], [0.995, 0.20], [0.858, 0.195]], [[0.872, 0.146, 0.022, 0.025]], 0.872, 0.146),
        gripHand: extractRigPart(ss, [[0.884, 0.015], [0.995, 0.015], [0.995, 0.145], [0.890, 0.142]], [[0.896, 0.106, 0.023, 0.025]], 0.896, 0.106),
        backUpperArm: extractRigPart(ls, [[0.285, 0.26], [0.44, 0.22], [0.45, 0.315], [0.305, 0.355]], [[0.425, 0.255, 0.042, 0.044], [0.295, 0.315, 0.036, 0.040]], 0.425, 0.255),
        backForearm: extractRigPart(ls, [[0.06, 0.33], [0.31, 0.275], [0.32, 0.37], [0.23, 0.47], [0.06, 0.48]], [[0.295, 0.315, 0.036, 0.040]], 0.295, 0.315),
        frontThigh: extractRigPart(ls, [[0.525, 0.542], [0.655, 0.562], [0.658, 0.630], [0.530, 0.622]], [[0.54, 0.575, 0.043, 0.045], [0.682, 0.608, 0.040, 0.043]], 0.54, 0.575),
        frontShin: extractRigPart(ls, [[0.655, 0.572], [0.732, 0.580], [0.732, 0.665], [0.495, 0.88], [0.41, 0.87], [0.415, 0.72], [0.630, 0.640]], [[0.685, 0.608, 0.042, 0.045]], 0.685, 0.608),
        backThigh: extractRigPart(ls, [[0.38, 0.495], [0.475, 0.545], [0.315, 0.715], [0.245, 0.645]], [[0.42, 0.525, 0.048, 0.052], [0.275, 0.675, 0.042, 0.046]], 0.42, 0.525),
        backShin: extractRigPart(ls, [[0.235, 0.64], [0.325, 0.685], [0.10, 1.00], [0.00, 0.98], [0.00, 0.85]], [[0.275, 0.675, 0.040, 0.045]], 0.275, 0.675),
      },
    };

    const rs = sprites.rush;
    rigs.rush = {
      w: rs.w,
      h: rs.h,
      parts: {
        torso: extractRigPart(rs, [[0.24, 0.17], [0.55, 0.18], [0.59, 0.40], [0.56, 0.56], [0.49, 0.69], [0.38, 0.61], [0.23, 0.34]], [[0.43, 0.43, 0.13, 0.19]], 0.44, 0.44),
        head: extractRigPart(rs, [[0.31, 0.06], [0.49, 0.06], [0.49, 0.29], [0.42, 0.36], [0.33, 0.33]], [[0.40, 0.21, 0.085, 0.13]], 0.40, 0.31),
        leftUpper: extractRigPart(rs, [[0.14, 0.22], [0.30, 0.20], [0.30, 0.34], [0.15, 0.34]], [[0.28, 0.26, 0.048, 0.056], [0.16, 0.265, 0.04, 0.045]], 0.28, 0.26),
        leftFore: extractRigPart(rs, [[0.00, 0.23], [0.18, 0.23], [0.18, 0.36], [0.09, 0.40], [0.00, 0.39]], [[0.16, 0.265, 0.04, 0.045]], 0.16, 0.265),
        rightUpper: extractRigPart(rs, [[0.48, 0.17], [0.61, 0.15], [0.63, 0.29], [0.49, 0.34]], [[0.52, 0.23, 0.054, 0.058], [0.58, 0.21, 0.04, 0.045]], 0.52, 0.23),
        rightFore: extractRigPart(rs, [[0.54, 0.00], [0.76, 0.00], [0.75, 0.20], [0.62, 0.27], [0.54, 0.22]], [[0.58, 0.21, 0.04, 0.045]], 0.58, 0.21),
        kickLeg: extractRigPart(rs, [[0.51, 0.43], [0.70, 0.30], [0.99, 0.40], [0.99, 0.66], [0.85, 0.66], [0.69, 0.56], [0.54, 0.58]], [[0.57, 0.49, 0.068, 0.078]], 0.58, 0.47),
        backLeg: extractRigPart(rs, [[0.42, 0.57], [0.63, 0.62], [0.79, 0.92], [0.79, 0.99], [0.53, 0.99], [0.44, 0.78]], [[0.51, 0.65, 0.072, 0.078]], 0.52, 0.67),
      },
    };
  }

  function paintRigPart(part, wx, wy, ang, drawW, drawH, opts = {}) {
    const { alpha = 1, bloomMul = 0.72, ghost = false } = opts;
    if (!part || alpha <= 0.005) return;
    const px = part.pu * drawW;
    const py = part.pv * drawH;
    const drawTo = (g, a, comp = null) => {
      g.save();
      if (comp) g.globalCompositeOperation = comp;
      g.globalAlpha = a;
      g.translate(wx, wy);
      g.rotate(ang);
      g.drawImage(part.canvas, -px, -py, drawW, drawH);
      g.restore();
    };
    if (ghost) {
      drawTo(ctx, alpha * 0.38, 'lighter');
      drawTo(bctx, alpha * 0.65);
      return;
    }
    drawTo(ctx, alpha);
    if (bloomMul > 0.01) drawTo(bctx, alpha * bloomMul);
  }

  function rotLocal(dx, dy, ang) {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    return { x: dx * c - dy * s, y: dx * s + dy * c };
  }

  function evalCrouchRig(hx, hy, cw, bodyAng, headRel, bArmRel, bForeRel) {
    const rg = rigs.crouch;
    const ch = cw * (rg.h / rg.w);
    const pBody = rg.parts.body;
    const px = hx + pBody.pu * cw;
    const py = hy + pBody.pv * ch;
    const childPos = (parent, cu, cv, pAng) => {
      const r = rotLocal((cu - parent.pu) * cw, (cv - parent.pv) * ch, pAng);
      return { x: px + r.x, y: py + r.y };
    };
    const bSho = childPos(pBody, 0.51, 0.23, bodyAng);
    const bElbOff = rotLocal((0.30 - 0.51) * cw, (0.26 - 0.23) * ch, bodyAng + bArmRel);
    const bElb = { x: bSho.x + bElbOff.x, y: bSho.y + bElbOff.y };
    const neck = childPos(pBody, 0.83, 0.28, bodyAng);
    const eyeOff = rotLocal((sprites.crouch.eye.u - 0.83) * cw, (sprites.crouch.eye.v - 0.28) * ch, bodyAng + headRel);
    const fHandOff = rotLocal((sprites.crouch.frontHand.u - pBody.pu) * cw, (sprites.crouch.frontHand.v - pBody.pv) * ch, bodyAng);

    return {
      cw,
      ch,
      eyePt: { x: neck.x + eyeOff.x, y: neck.y + eyeOff.y },
      frontHandPt: { x: px + fHandOff.x, y: py + fHandOff.y },
      drawList: [
        { part: rg.parts.backForearm, wx: bElb.x, wy: bElb.y, ang: bodyAng + bArmRel + bForeRel, dw: cw, dh: ch },
        { part: rg.parts.backUpperArm, wx: bSho.x, wy: bSho.y, ang: bodyAng + bArmRel, dw: cw, dh: ch },
        { part: pBody, wx: px, wy: py, ang: bodyAng, dw: cw, dh: ch },
        { part: rg.parts.head, wx: neck.x, wy: neck.y, ang: bodyAng + headRel, dw: cw, dh: ch },
      ],
    };
  }

  // Rest-pose shoulder->wrist direction inside hero-leap.png (~ -22.2 deg)
  const LEAP_REST_ARM_ANG = Math.atan2((0.146 - 0.248) * 686, (0.872 - 0.665) * 827);

  function evalLeapRig(cx, cy, h, angles, handType = 'thwip', aimTargetPt = null, aimBlend = 0) {
    const rg = rigs.leap;
    const w = h * (rg.w / rg.h);
    const pTorso = rg.parts.torso;
    const tA = angles.torso || 0;

    const childOf = (px, py, pAng, parentPart, childPart) => {
      const r = rotLocal((childPart.pu - parentPart.pu) * w, (childPart.pv - parentPart.pv) * h, pAng);
      return { x: px + r.x, y: py + r.y };
    };

    const fSho = childOf(cx, cy, tA, pTorso, rg.parts.frontUpperArm);
    let fArmAng = angles.fArm || 0;
    let gripForeComp = 0;
    let gripWristComp = 0;
    if (aimTargetPt && aimBlend > 0.001) {
      const webAng = Math.atan2(aimTargetPt.y - fSho.y, aimTargetPt.x - fSho.x);
      const targetRel = clamp(normAngle(webAng - tA - LEAP_REST_ARM_ANG), -1.48, 0.64);
      fArmAng = lerp(fArmAng, targetRel, aimBlend);
      if (handType === 'grip') {
        const extraPitch = clamp((-1.42 - (tA + fArmAng + LEAP_REST_ARM_ANG)) * 0.42, 0, 0.32) * aimBlend;
        gripForeComp = extraPitch * 0.52;
        gripWristComp = extraPitch * 0.48;
      }
    }
    const fForeAng = (angles.fFore || 0) + gripForeComp;
    const fHandAng = (angles.fHand || 0) + gripWristComp;

    const fElb = childOf(fSho.x, fSho.y, tA + fArmAng, rg.parts.frontUpperArm, rg.parts.frontForearm);
    const fWri = childOf(fElb.x, fElb.y, tA + fArmAng + fForeAng, rg.parts.frontForearm, rg.parts.thwipHand);

    const bSho = childOf(cx, cy, tA, pTorso, rg.parts.backUpperArm);
    const bElb = childOf(bSho.x, bSho.y, tA + (angles.bArm || 0), rg.parts.backUpperArm, rg.parts.backForearm);
    const fHip = childOf(cx, cy, tA, pTorso, rg.parts.frontThigh);
    const fKne = childOf(fHip.x, fHip.y, tA + (angles.fThigh || 0), rg.parts.frontThigh, rg.parts.frontShin);
    const bHip = childOf(cx, cy, tA, pTorso, rg.parts.backThigh);
    const bKne = childOf(bHip.x, bHip.y, tA + (angles.bThigh || 0), rg.parts.backThigh, rg.parts.backShin);
    const neck = childOf(cx, cy, tA, pTorso, rg.parts.head);

    const isGrip = handType === 'grip';
    const handPart = isGrip ? rg.parts.gripHand : rg.parts.thwipHand;
    const handScale = isGrip ? 0.92 : 1.0;
    const handW = isGrip ? h * (rg.sw / rg.sh) * handScale : w;
    const handH = h * handScale;
    const handWorldAng = tA + fArmAng + fForeAng + fHandAng + (isGrip ? -0.087 : 0);

    const handPtFrom = (u, v) => {
      const r = rotLocal((u - handPart.pu) * handW, (v - handPart.pv) * handH, handWorldAng);
      return { x: fWri.x + r.x, y: fWri.y + r.y };
    };
    const limbPt = (baseX, baseY, part, u, v, ang) => {
      const r = rotLocal((u - part.pu) * w, (v - part.pv) * h, ang);
      return { x: baseX + r.x, y: baseY + r.y };
    };

    return {
      w,
      h,
      cx,
      cy,
      handType,
      wristPt: handPtFrom(sprites.leap.wristNozzle.u, sprites.leap.wristNozzle.v),
      palmPt: handPtFrom(sprites.leap.shootPalm.u, sprites.leap.shootPalm.v),
      gripPt: handPtFrom(sprites.swing.gripFist.u, sprites.swing.gripFist.v),
      pinchPt: handPtFrom(sprites.swing.gripTop.u, sprites.swing.gripTop.v),
      pinkyPt: handPtFrom(sprites.swing.gripBottom.u, sprites.swing.gripBottom.v),
      backHandPt: limbPt(bElb.x, bElb.y, rg.parts.backForearm, sprites.leap.backHand.u, sprites.leap.backHand.v, tA + (angles.bArm || 0) + (angles.bFore || 0)),
      backFootPt: limbPt(bKne.x, bKne.y, rg.parts.backShin, sprites.leap.backFoot.u, sprites.leap.backFoot.v, tA + (angles.bThigh || 0) + (angles.bShin || 0)),
      frontKneePt: fKne,
      drawList: [
        { part: rg.parts.backForearm, wx: bElb.x, wy: bElb.y, ang: tA + (angles.bArm || 0) + (angles.bFore || 0), dw: w, dh: h },
        { part: rg.parts.backUpperArm, wx: bSho.x, wy: bSho.y, ang: tA + (angles.bArm || 0), dw: w, dh: h },
        { part: rg.parts.backShin, wx: bKne.x, wy: bKne.y, ang: tA + (angles.bThigh || 0) + (angles.bShin || 0), dw: w, dh: h },
        { part: rg.parts.backThigh, wx: bHip.x, wy: bHip.y, ang: tA + (angles.bThigh || 0), dw: w, dh: h },
        { part: rg.parts.frontShin, wx: fKne.x, wy: fKne.y, ang: tA + (angles.fThigh || 0) + (angles.fShin || 0), dw: w, dh: h },
        { part: rg.parts.frontThigh, wx: fHip.x, wy: fHip.y, ang: tA + (angles.fThigh || 0), dw: w, dh: h },
        { part: pTorso, wx: cx, wy: cy, ang: tA, dw: w, dh: h },
        { part: rg.parts.head, wx: neck.x, wy: neck.y, ang: tA + (angles.head || 0), dw: w, dh: h },
        { part: handPart, wx: fWri.x, wy: fWri.y, ang: handWorldAng, dw: handW, dh: handH },
        { part: rg.parts.frontForearm, wx: fElb.x, wy: fElb.y, ang: tA + fArmAng + fForeAng, dw: w, dh: h },
        { part: rg.parts.frontUpperArm, wx: fSho.x, wy: fSho.y, ang: tA + fArmAng, dw: w, dh: h },
      ],
    };
  }

  function evalRushRig(cx, cy, h, angles) {
    const rg = rigs.rush;
    const w = h * (rg.w / rg.h);
    const pTorso = rg.parts.torso;
    const tA = angles.torso || 0;

    const childOf = (px, py, pAng, parentPart, childPart) => {
      const r = rotLocal((childPart.pu - parentPart.pu) * w, (childPart.pv - parentPart.pv) * h, pAng);
      return { x: px + r.x, y: py + r.y };
    };
    const limbPt = (bx, by, part, u, v, ang) => {
      const r = rotLocal((u - part.pu) * w, (v - part.pv) * h, ang);
      return { x: bx + r.x, y: by + r.y };
    };

    const lSho = childOf(cx, cy, tA, pTorso, rg.parts.leftUpper);
    const lElb = childOf(lSho.x, lSho.y, tA + (angles.lArm || 0), rg.parts.leftUpper, rg.parts.leftFore);
    const rSho = childOf(cx, cy, tA, pTorso, rg.parts.rightUpper);
    const rElb = childOf(rSho.x, rSho.y, tA + (angles.rArm || 0), rg.parts.rightUpper, rg.parts.rightFore);
    const kHip = childOf(cx, cy, tA, pTorso, rg.parts.kickLeg);
    const bHip = childOf(cx, cy, tA, pTorso, rg.parts.backLeg);
    const neck = childOf(cx, cy, tA, pTorso, rg.parts.head);

    const lForeAng = tA + (angles.lArm || 0) + (angles.lFore || 0);
    const rForeAng = tA + (angles.rArm || 0) + (angles.rFore || 0);
    const kAng = tA + (angles.kickLeg || 0);
    const bAng = tA + (angles.backLeg || 0);

    return {
      w,
      h,
      lPinch: limbPt(lElb.x, lElb.y, rg.parts.leftFore, sprites.rush.leftGripTop.u, sprites.rush.leftGripTop.v, lForeAng),
      lFist: limbPt(lElb.x, lElb.y, rg.parts.leftFore, sprites.rush.leftFist.u, sprites.rush.leftFist.v, lForeAng),
      lPinky: limbPt(lElb.x, lElb.y, rg.parts.leftFore, sprites.rush.leftPinky.u, sprites.rush.leftPinky.v, lForeAng),
      rWrist: limbPt(rElb.x, rElb.y, rg.parts.rightFore, sprites.rush.rightWristNozzle.u, sprites.rush.rightWristNozzle.v, rForeAng),
      rWeb: limbPt(rElb.x, rElb.y, rg.parts.rightFore, sprites.rush.rightWebHand.u, sprites.rush.rightWebHand.v, rForeAng),
      backFoot: limbPt(bHip.x, bHip.y, rg.parts.backLeg, sprites.rush.backFoot.u, sprites.rush.backFoot.v, bAng),
      kickFoot: limbPt(kHip.x, kHip.y, rg.parts.kickLeg, sprites.rush.kickFoot.u, sprites.rush.kickFoot.v, kAng),
      drawList: [
        { part: rg.parts.leftFore, wx: lElb.x, wy: lElb.y, ang: lForeAng, dw: w, dh: h },
        { part: rg.parts.leftUpper, wx: lSho.x, wy: lSho.y, ang: tA + (angles.lArm || 0), dw: w, dh: h },
        { part: rg.parts.rightFore, wx: rElb.x, wy: rElb.y, ang: rForeAng, dw: w, dh: h },
        { part: rg.parts.rightUpper, wx: rSho.x, wy: rSho.y, ang: tA + (angles.rArm || 0), dw: w, dh: h },
        { part: rg.parts.backLeg, wx: bHip.x, wy: bHip.y, ang: bAng, dw: w, dh: h },
        { part: rg.parts.kickLeg, wx: kHip.x, wy: kHip.y, ang: kAng, dw: w, dh: h },
        { part: pTorso, wx: cx, wy: cy, ang: tA, dw: w, dh: h },
        { part: rg.parts.head, wx: neck.x, wy: neck.y, ang: tA + (angles.head || 0), dw: w, dh: h },
      ],
    };
  }

  function renderRigDrawList(rigResult, opts = {}) {
    for (const item of rigResult.drawList) {
      paintRigPart(item.part, item.wx, item.wy, item.ang, item.dw, item.dh, opts);
    }
  }

  /* -------------------------------------------------------------------------
     Glowing Coral-Red Spider-Silk Web, Hand Emitter & Fist Grip Renderers
     ------------------------------------------------------------------------- */
  function evalWebPoint(from, to, p, nx, ny, u, whipAmp, sag, t) {
    const px = lerp(from.x, lerp(from.x, to.x, p), u);
    const py = lerp(from.y, lerp(from.y, to.y, p), u);
    const env = Math.sin(u * Math.PI);
    const whipEnv = env * Math.pow(1 - u * 0.38, 0.85);
    const whip = Math.sin(u * 10.5 - t * 38) * whipAmp * whipEnv;
    const hum = Math.sin(u * 22 - t * 48) * 0.55 * env;
    const catenary = sag * 4 * u * (1 - u);
    const d = whip + hum;
    return { x: px + nx * d, y: py + ny * d + catenary };
  }

  function strokeTaperedCurve(pts, color, startW, endW, alpha, bloomAlpha, bloomMul = 1.42) {
    if (pts.length < 2 || alpha <= 0.004) return;
    const n = pts.length - 1;
    const spans = 3;
    for (let s = 0; s < spans; s++) {
      const i0 = Math.max(0, Math.floor((s / spans) * n) - (s > 0 ? 1 : 0));
      const i1 = Math.min(n, Math.ceil(((s + 1) / spans) * n));
      const w = lerp(startW, endW, (s + 0.5) / spans);
      strokeBoth(
        (c) => {
          c.moveTo(pts[i0].x, pts[i0].y);
          for (let i = i0 + 1; i <= i1; i++) c.lineTo(pts[i].x, pts[i].y);
        },
        color, w, alpha, bloomAlpha, bloomMul
      );
    }
  }

  function drawWebLine(from, to, shootP, whipAmp, t, alpha = 1, anchorBurst = 0, opts = {}) {
    if (alpha <= 0.005 || shootP <= 0.001) return;
    const {
      sag = 0,
      startW = 3.1,
      endW = 1.7,
      braidAmp = 1.55,
      strandSeed = 0,
    } = opts;
    const p = clamp(shootP, 0, 1);
    const endX = lerp(from.x, to.x, p);
    const endY = lerp(from.y, to.y, p);
    const dx = endX - from.x;
    const dy = endY - from.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;

    const steps = 42;
    const spine = [];
    const braid = [];
    const twistFreq = clamp(len / 28, 12, 34);
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const pt = evalWebPoint(from, to, p, nx, ny, u, whipAmp, sag, t);
      spine.push(pt);
      const bEnv = Math.sin(u * Math.PI) * lerp(1.0, 0.42, u);
      const bOff = Math.sin(u * twistFreq - t * 14 + strandSeed) * braidAmp * bEnv;
      braid.push({ x: pt.x + nx * bOff, y: pt.y + ny * bOff });
    }

    // Main tapered coral-red silk strand + incandescent inner filament
    strokeTaperedCurve(spine, CONFIG.colors.red, startW, endW, alpha * 0.94, 0.84, 1.48);
    strokeTaperedCurve(spine, CONFIG.colors.redCore, startW * 0.44, endW * 0.48, alpha * 0.96, 0.62, 1.1);

    // Hot white-pink silk highlight near the launching hand
    const hotCount = Math.max(4, Math.floor(steps * 0.24));
    strokeBoth(
      (c) => {
        c.moveTo(spine[0].x, spine[0].y);
        for (let i = 1; i <= hotCount; i++) c.lineTo(spine[i].x, spine[i].y);
      },
      '#FFF0EC', Math.max(0.9, startW * 0.34), alpha * 0.72, 0.55, 1.1
    );

    // Tight helical secondary silk filament
    strokeTaperedCurve(braid, CONFIG.colors.red, Math.max(0.85, startW * 0.38), Math.max(0.65, endW * 0.38), alpha * 0.62, 0.45, 1.25);

    // Subtle silk micro-cross-fibers along the strand so it reads as woven webbing
    if (len > 95) {
      const nodeCount = Math.min(5, Math.floor(len / 110));
      strokeBoth(
        (c) => {
          for (let k = 1; k <= nodeCount; k++) {
            const idx = Math.floor((k / (nodeCount + 1)) * steps * 0.85);
            const pt = spine[idx];
            const bPt = braid[idx];
            if (!pt || !bPt) continue;
            const dir = k % 2 === 0 ? 1 : -1;
            const span = lerp(4.2, 2.2, idx / steps);
            c.moveTo(pt.x - nx * span * 0.6, pt.y - ny * span * 0.6);
            c.lineTo(bPt.x + ux * span * dir + nx * span * 0.7, bPt.y + uy * span * dir + ny * span * 0.7);
          }
        },
        CONFIG.colors.redCore, 0.95, alpha * 0.42, 0.35, 1.15
      );
    }

    // Organic glowing grappling silk-wad head while shooting
    if (p < 0.985) {
      const tip = spine[spine.length - 1];
      const ang = Math.atan2(uy, ux);
      ctx.save();
      ctx.translate(tip.x, tip.y);
      ctx.rotate(ang);
      ctx.globalAlpha = alpha * 0.95;
      ctx.fillStyle = CONFIG.colors.redCore;
      ctx.beginPath();
      ctx.ellipse(-2, 0, 7.5, 3.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF4F2';
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.2, 1.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      bctx.save();
      bctx.globalAlpha = alpha * 0.95;
      bctx.fillStyle = CONFIG.colors.redCore;
      bctx.beginPath();
      bctx.arc(tip.x, tip.y, 5.2, 0, Math.PI * 2);
      bctx.fill();
      bctx.restore();

      // Trailing silk wisps peeling off the flying web-wad
      for (const side of [-1, 1]) {
        const tailLen = 17 + Math.sin(t * 42 + side) * 4;
        strokeBoth(
          (c) => {
            c.moveTo(tip.x, tip.y);
            c.quadraticCurveTo(
              tip.x - ux * tailLen * 0.5 + nx * side * 5.5,
              tip.y - uy * tailLen * 0.5 + ny * side * 5.5,
              tip.x - ux * tailLen + nx * side * 8.5,
              tip.y - uy * tailLen + ny * side * 8.5
            );
          },
          CONFIG.colors.redCore, 1.15, alpha * 0.72, 0.75, 1.3
        );
      }
    }

    // Impact shockwave + anchored radial web-splat strands
    if (anchorBurst > 0.01) {
      const r = 8 + (1 - anchorBurst) * 38;
      strokeBoth((c) => c.arc(to.x, to.y, r, 0, Math.PI * 2), CONFIG.colors.cyan, 2.0, alpha * anchorBurst, 0.95, 1.5);
      drawSparkDot(to.x, to.y, 5.5 * anchorBurst + 2.2, '#FFF0EC', alpha * anchorBurst);
      for (let s = 0; s < 6; s++) {
        const ang = Math.atan2(-uy, -ux) + (s - 2.5) * 0.48;
        const d0 = 4 + (1 - anchorBurst) * 10;
        const d1 = d0 + (14 + (s % 2) * 8) * anchorBurst;
        strokeBoth(
          (c) => {
            c.moveTo(to.x + Math.cos(ang) * d0, to.y + Math.sin(ang) * d0);
            c.lineTo(to.x + Math.cos(ang) * d1, to.y + Math.sin(ang) * d1);
          },
          s % 2 === 0 ? CONFIG.colors.redCore : CONFIG.colors.cyan, 1.6, alpha * anchorBurst, 0.85, 1.3
        );
      }
    }
  }

  // Drawn OVER the thwipping hand so the web physically jets from the wrist nozzle across the palm
  function drawWebEmitter(wristPt, palmPt, targetPt, shootP, intensity, t, alpha = 1, scale = 1) {
    if (alpha <= 0.01) return;
    const sc = clamp(scale, 0.65, 1.8);
    const dx = targetPt.x - palmPt.x;
    const dy = targetPt.y - palmPt.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;

    const stemLen = Math.min(len * clamp(shootP, 0, 1), 34 * sc);
    const stemEnd = { x: palmPt.x + ux * stemLen, y: palmPt.y + uy * stemLen };
    const mx = lerp(wristPt.x, palmPt.x, 0.55) + nx * 1.5 * sc;
    const my = lerp(wristPt.y, palmPt.y, 0.55) + ny * 1.5 * sc;

    // Wrist-nozzle -> palm trigger -> initial outgoing stem seamlessly layered above the glove
    strokeBoth(
      (c) => {
        c.moveTo(wristPt.x, wristPt.y);
        c.quadraticCurveTo(mx, my, palmPt.x, palmPt.y);
        c.lineTo(stemEnd.x, stemEnd.y);
      },
      CONFIG.colors.red, 3.2 * sc, alpha * 0.96, 0.95, 1.5
    );
    strokeBoth(
      (c) => {
        c.moveTo(wristPt.x, wristPt.y);
        c.quadraticCurveTo(mx, my, palmPt.x, palmPt.y);
        c.lineTo(stemEnd.x, stemEnd.y);
      },
      '#FFF0EC', 1.35 * sc, alpha, 0.78, 1.15
    );

    // Wrist nozzle collar ring & palm trigger flare
    drawSparkDot(wristPt.x, wristPt.y, (2.2 + intensity * 1.5) * sc, CONFIG.colors.redCore, alpha * (0.55 + 0.45 * intensity));
    drawSparkDot(palmPt.x, palmPt.y, (3.0 + intensity * 3.0) * sc, '#FFF2EE', alpha * (0.65 + 0.35 * intensity));

    if (intensity > 0.04) {
      const flare = (7 + intensity * 11) * sc;
      strokeBoth(
        (c) => {
          c.moveTo(palmPt.x - nx * flare, palmPt.y - ny * flare);
          c.lineTo(palmPt.x + nx * flare, palmPt.y + ny * flare);
          c.moveTo(palmPt.x - ux * flare * 0.65, palmPt.y - uy * flare * 0.65);
          c.lineTo(palmPt.x + ux * flare * 1.35, palmPt.y + uy * flare * 1.35);
        },
        CONFIG.colors.redCore, 1.35 * sc, alpha * intensity * 0.85, 0.9, 1.35
      );

      // Fine silk spray strands fanning narrowly forward from the palm nozzle
      for (let i = -1; i <= 1; i++) {
        if (i === 0) continue;
        const spread = i * (0.20 + Math.sin(t * 28 + i) * 0.05);
        const ca = Math.cos(spread);
        const sa = Math.sin(spread);
        const sx = ux * ca - uy * sa;
        const sy = ux * sa + uy * ca;
        const rayLen = (18 + intensity * 22) * sc * clamp(shootP * 2.2, 0.25, 1);
        strokeBoth(
          (c) => {
            c.moveTo(palmPt.x, palmPt.y);
            c.quadraticCurveTo(
              palmPt.x + sx * rayLen * 0.55 + nx * i * 2.5 * sc,
              palmPt.y + sy * rayLen * 0.55 + ny * i * 2.5 * sc,
              palmPt.x + sx * rayLen,
              palmPt.y + sy * rayLen
            );
          },
          CONFIG.colors.redCore, 1.05 * sc, alpha * intensity * 0.72, 0.72, 1.25
        );
      }
    }
  }

  // Drawn OVER the gripping fist so the web visually pinches inside the curled fingers with a trailing silk tail
  function drawFistGripDetail(pinchPt, gripPt, pinkyPt, targetPt, scale, t, alpha = 1, velDir = { x: -1, y: 0.25 }) {
    if (alpha <= 0.01) return;
    const dx = targetPt.x - gripPt.x;
    const dy = targetPt.y - gripPt.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;

    // Bright pinch crease right where the web enters between thumb and index knuckle
    const enterPt = { x: pinchPt.x + ux * 9 * scale, y: pinchPt.y + uy * 9 * scale };
    const tuckedPt = { x: lerp(pinchPt.x, gripPt.x, 0.55), y: lerp(pinchPt.y, gripPt.y, 0.55) };
    strokeBoth(
      (c) => {
        c.moveTo(enterPt.x, enterPt.y);
        c.lineTo(tuckedPt.x, tuckedPt.y);
      },
      CONFIG.colors.red, 3.0 * clamp(scale, 0.7, 1.35), alpha * 0.92, 0.85, 1.4
    );
    strokeBoth(
      (c) => {
        c.moveTo(enterPt.x, enterPt.y);
        c.lineTo(tuckedPt.x, tuckedPt.y);
      },
      '#FFF0EC', 1.2 * clamp(scale, 0.7, 1.35), alpha * 0.95, 0.65, 1.15
    );
    drawSparkDot(pinchPt.x, pinchPt.y, 2.3 * clamp(scale, 0.7, 1.35), CONFIG.colors.redCore, alpha * 0.78);

    // Dynamic wind-whipped trailing web tail exiting the pinky edge of the clenched fist
    const vLen = Math.hypot(velDir.x, velDir.y) || 1;
    const tx = velDir.x / vLen;
    const ty = velDir.y / vLen;
    const nx = -ty;
    const ny = tx;
    const tailLen = 38 * scale;
    const tailPts = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      const flutter = Math.sin(u * 6.5 - t * 26) * (3.5 + u * 5.5) * scale * u;
      const sag = u * u * 10 * scale;
      tailPts.push({
        x: pinkyPt.x + tx * tailLen * u + nx * flutter,
        y: pinkyPt.y + ty * tailLen * u + ny * flutter + sag,
      });
    }
    strokeTaperedCurve(tailPts, CONFIG.colors.red, 2.1 * clamp(scale, 0.75, 1.3), 0.7, alpha * 0.86, 0.75, 1.35);
    strokeTaperedCurve(tailPts, CONFIG.colors.redCore, 0.95 * clamp(scale, 0.75, 1.3), 0.4, alpha * 0.78, 0.5, 1.1);
  }

  // Released web snapping/retracting upward toward its skyscraper anchor (never jumps to another pose's hand)
  function drawReleasedWeb(releaseHandPt, anchorPt, releaseNorm, t, alpha = 1) {
    const r = clamp(releaseNorm, 0, 1);
    const fade = (1 - smoothstep(0.06, 1.0, r)) * alpha;
    if (fade <= 0.005) return;
    const retract = easeInCubic(r) * 0.58;
    const liftY = -88 * Math.sin(r * Math.PI * 0.5);
    const looseEnd = {
      x: lerp(releaseHandPt.x, anchorPt.x, retract) - Math.sin(r * Math.PI) * 34,
      y: lerp(releaseHandPt.y, anchorPt.y, retract) + liftY,
    };
    const whip = 16 * Math.sin(r * Math.PI);
    drawWebLine(looseEnd, anchorPt, 1.0, whip, t, fade, 0, {
      sag: 10 * Math.sin(r * Math.PI * 0.85),
      startW: 2.5,
      endW: 1.6,
      braidAmp: 1.7,
      strandSeed: 1.7,
    });
  }

  /* -------------------------------------------------------------------------
     Shot 2 — Eye Scanning Beam & Circular Cyan HUD Reticle (1.40 – 2.80s)
     ------------------------------------------------------------------------- */
  function drawVisorScanAndReticle(eyePos, targetPos, t) {
    if (t < 1.40 || t > 2.95) return;
    const fadeOut = 1 - smoothstep(2.70, 2.92, t);
    const beamIn = smoothstep(1.40, 1.58, t);
    const sweepT = easeInOutCubic(invLerp(1.42, 2.15, t));
    const lockT = easeOutExpo(invLerp(2.15, 2.32, t));
    const pulseT = invLerp(2.26, 2.74, t);

    const curX = lerp(960, targetPos.x, sweepT);
    const curY = lerp(500, targetPos.y, sweepT) - Math.sin(sweepT * Math.PI) * 50;
    const coneSpread = lerp(175, 108, lockT);
    const ang = Math.atan2(curY - eyePos.y, curX - eyePos.x);
    const nx = -Math.sin(ang);
    const ny = Math.cos(ang);
    const endTop = { x: curX + nx * coneSpread, y: curY + ny * coneSpread };
    const endBot = { x: curX - nx * coneSpread, y: curY - ny * coneSpread };
    const bAlpha = beamIn * fadeOut;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const grad = ctx.createLinearGradient(eyePos.x, eyePos.y, curX, curY);
    grad.addColorStop(0, hexAlpha(CONFIG.colors.cyan, 0.36 * bAlpha));
    grad.addColorStop(0.55, hexAlpha(CONFIG.colors.cyan, 0.12 * bAlpha));
    grad.addColorStop(1, hexAlpha(CONFIG.colors.cyan, 0.02 * bAlpha));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(eyePos.x, eyePos.y);
    ctx.lineTo(endTop.x, endTop.y);
    ctx.lineTo(endBot.x, endBot.y);
    ctx.closePath();
    ctx.fill();

    for (let i = 1; i <= 8; i++) {
      const u = ((i / 8) + t * 0.72) % 1;
      const sx = lerp(eyePos.x, curX, u);
      const sy = lerp(eyePos.y, curY, u);
      const hw = coneSpread * u * 0.92;
      ctx.strokeStyle = hexAlpha(CONFIG.colors.cityCyanBright, (1 - u * 0.6) * 0.24 * bAlpha);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sx + nx * hw, sy + ny * hw);
      ctx.lineTo(sx - nx * hw, sy - ny * hw);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.setLineDash([7, 7]);
    strokeBoth(
      (c) => {
        c.moveTo(eyePos.x, eyePos.y); c.lineTo(endTop.x, endTop.y);
        c.moveTo(eyePos.x, eyePos.y); c.lineTo(endBot.x, endBot.y);
      },
      CONFIG.colors.cityCyanBright, 1.7, bAlpha * 0.78, 0.85, 1.4
    );
    ctx.restore();

    strokeBoth(
      (c) => {
        c.moveTo(eyePos.x, eyePos.y);
        c.lineTo(lerp(eyePos.x, curX, clamp(beamIn * 1.1, 0, 1)), lerp(eyePos.y, curY, clamp(beamIn * 1.1, 0, 1)));
      },
      CONFIG.colors.cyanCore, lerp(1.4, 2.3, lockT), bAlpha * 0.92, 1.05, 1.75
    );
    drawSparkDot(eyePos.x, eyePos.y, 4.0 + lockT * 2.5, CONFIG.colors.cyanCore, bAlpha);

    const retIn = smoothstep(1.62, 1.84, t);
    if (retIn <= 0.01) return;
    const rAlpha = retIn * fadeOut;
    const baseScale = lerp(1.55, 1.0, easeOutCubic(invLerp(1.62, 2.25, t)));
    const snapScale = lockT > 0.05 ? lerp(1.0, 0.84, lockT) : 1.0;
    const R = 86 * baseScale * snapScale;
    const rot = lerp(Math.PI * 0.85, 0, easeOutCubic(invLerp(1.62, 2.25, t)));

    if (pulseT > 0.01 && pulseT < 1.0) {
      strokeBoth((c) => c.arc(curX, curY, lerp(R * 0.95, R * 2.55, easeOutCubic(pulseT)), 0, Math.PI * 2),
        CONFIG.colors.cyan, lerp(3.4, 1.0, pulseT), (1 - pulseT) * 0.85 * fadeOut, 1.1);
    }

    ctx.save(); bctx.save();
    ctx.translate(curX, curY); bctx.translate(curX, curY);

    ctx.save(); bctx.save();
    ctx.rotate(rot); bctx.rotate(rot);
    for (let i = 0; i < 4; i++) {
      strokeBoth((c) => c.arc(0, 0, R, i * (Math.PI / 2) + 0.22, (i + 1) * (Math.PI / 2) - 0.22),
        CONFIG.colors.cityCyanBright, 2.7, rAlpha * 0.94, 0.95, 1.45);
    }
    ctx.restore(); bctx.restore();

    ctx.save(); bctx.save();
    ctx.rotate(-rot * 1.4); bctx.rotate(-rot * 1.4);
    strokeBoth((c) => c.arc(0, 0, R * 0.66, 0, Math.PI * 2), CONFIG.colors.cyan, 1.6, rAlpha * 0.78, 0.75, 1.25);
    for (let i = 0; i < 8; i++) {
      const a = i * (Math.PI / 4);
      strokeBoth((c) => {
        c.moveTo(Math.cos(a) * R * 0.56, Math.sin(a) * R * 0.56);
        c.lineTo(Math.cos(a) * R * 0.74, Math.sin(a) * R * 0.74);
      }, CONFIG.colors.cyanCore, 1.5, rAlpha * 0.85, 0.7);
    }
    ctx.restore(); bctx.restore();

    const brOff = lerp(R * 1.48, R * 1.06, lockT);
    const brLen = 28 * snapScale;
    strokeBoth(
      (c) => {
        c.moveTo(-brOff, -brOff + brLen); c.lineTo(-brOff, -brOff); c.lineTo(-brOff + brLen, -brOff);
        c.moveTo(brOff - brLen, -brOff); c.lineTo(brOff, -brOff); c.lineTo(brOff, -brOff + brLen);
        c.moveTo(brOff, brOff - brLen); c.lineTo(brOff, brOff); c.lineTo(brOff - brLen, brOff);
        c.moveTo(-brOff + brLen, brOff); c.lineTo(-brOff, brOff); c.lineTo(-brOff, brOff - brLen);
      },
      lockT > 0.7 ? CONFIG.colors.cyanCore : CONFIG.colors.cityCyanBright, 3.0, rAlpha, 1.0, 1.5
    );
    strokeBoth(
      (c) => {
        c.moveTo(-R * 1.38, 0); c.lineTo(-R * 0.34, 0);
        c.moveTo(R * 0.34, 0); c.lineTo(R * 1.38, 0);
        c.moveTo(0, -R * 1.38); c.lineTo(0, -R * 0.34);
        c.moveTo(0, R * 0.34); c.lineTo(0, R * 1.38);
      },
      CONFIG.colors.cityCyanBright, 1.5, rAlpha * 0.8, 0.75
    );
    strokeBoth(
      (c) => { c.moveTo(0, -6); c.lineTo(6, 0); c.lineTo(0, 6); c.lineTo(-6, 0); c.closePath(); },
      lockT > 0.65 ? CONFIG.colors.red : CONFIG.colors.cyanCore, 2.0, rAlpha, 1.0
    );
    ctx.restore(); bctx.restore();
  }

  /* -------------------------------------------------------------------------
     Shot 4 — 4-Layer Parallax Colossal Cyan Skyscraper Canyon
     ------------------------------------------------------------------------- */
  function drawParallaxBuildingLayer(layerData, scrollX, col, lineW, alpha, bloomA, fillCol, t = 0) {
    const { list, period } = layerData;
    const baseScroll = ((scrollX % period) + period) % period;
    const minVisX = visX0 - 320;
    const maxVisX = visX1 + 320;
    const minRep = Math.floor((minVisX - period) / period);
    const maxRep = Math.ceil((maxVisX + period) / period);
    for (let rep = minRep; rep <= maxRep; rep++) {
      for (let bi = 0; bi < list.length; bi++) {
        const b = list[bi];
        const sx = b.x - baseScroll + rep * period;
        if (sx + b.w < minVisX || sx - b.sideW > maxVisX) continue;
        const extBot = Math.max(b.bottom, visY1 + 520);

        ctx.save();
        ctx.globalAlpha = alpha;
        const bGrad = ctx.createLinearGradient(sx, b.top, sx, extBot);
        bGrad.addColorStop(0, fillCol);
        bGrad.addColorStop(0.45, '#0D1438');
        bGrad.addColorStop(0.78, '#19123B');
        bGrad.addColorStop(1, '#06091A');
        ctx.fillStyle = bGrad;
        ctx.fillRect(sx, b.top, b.w, extBot - b.top);
        ctx.fillStyle = '#05091B';
        ctx.beginPath();
        ctx.moveTo(sx - b.sideW, extBot);
        ctx.lineTo(sx - b.sideW, b.top + 22);
        ctx.lineTo(sx, b.top);
        ctx.lineTo(sx, extBot);
        ctx.closePath();
        ctx.fill();
        if (b.stepped) {
          const cw = b.w * 0.62;
          const cl = sx + (b.w - cw) * 0.5;
          ctx.fillStyle = '#0C153B';
          ctx.fillRect(cl, b.top - 58, cw, 58);
          if (b.theme === 'redDeco' || bi % 3 === 0) {
            ctx.fillStyle = '#FF2C48';
            ctx.fillRect(cl + cw * 0.16, b.top - 48, cw * 0.68, 7);
            ctx.fillRect(cl + cw * 0.16, b.top - 32, cw * 0.68, 7);
          }
        }
        ctx.restore();

        const fStep = (b.bottom - b.top) / b.floors;
        const cStep = b.w / b.cols;
        const totalFloors = Math.ceil((extBot - b.top) / fStep);

        // Architectural curtain-wall mullions & floor spandrel grid grounded cleanly past viewport bottom
        ctx.save();
        ctx.strokeStyle = hexAlpha(col, alpha * 0.38);
        ctx.lineWidth = Math.max(0.7, lineW * 0.62);
        ctx.beginPath();
        for (let cc = 1; cc < b.cols; cc++) {
          ctx.moveTo(sx + cc * cStep, b.top);
          ctx.lineTo(sx + cc * cStep, extBot);
        }
        for (let ff = 1; ff < totalFloors; ff++) {
          const fy = b.top + ff * fStep;
          if (fy > extBot) break;
          if (fy < visY0 - 160) continue;
          ctx.moveTo(sx, fy); ctx.lineTo(sx + b.w, fy);
          ctx.moveTo(sx - b.sideW, fy + 22); ctx.lineTo(sx, fy);
        }
        if (b.xBraceBand > 0) {
          const y0 = b.top + b.xBraceBand * fStep;
          const y1 = y0 + fStep * 2;
          ctx.moveTo(sx, y0); ctx.lineTo(sx + b.w, y1);
          ctx.moveTo(sx + b.w, y0); ctx.lineTo(sx, y1);
        }
        ctx.stroke();
        ctx.restore();

        if ((b.theme === 'blueGlass' || bi % 4 === 1) && alpha > 0.65) {
          const bh = Math.min(340, (b.bottom - b.top) * 0.45);
          const bg = ctx.createLinearGradient(sx, b.top, sx, b.top + bh);
          bg.addColorStop(0, hexAlpha('#5AB6FF', 0.48 * alpha));
          bg.addColorStop(0.55, hexAlpha('#2B72E8', 0.24 * alpha));
          bg.addColorStop(1, 'rgba(10, 18, 48, 0)');
          ctx.fillStyle = bg;
          ctx.fillRect(sx, b.top, b.w, bh);
        }
        if (b.lit && b.lit.length && alpha > 0.45) {
          const ww = Math.max(3, cStep - 5);
          const wh = Math.max(3, Math.min(6, fStep - 5));
          ctx.save();
          for (const w of b.lit) {
            const wy = b.top + w.r * fStep + 2.5;
            if (wy > extBot - 10 || wy < visY0 - 120) continue;
            const wx = sx + w.c * cStep + 2.5;
            ctx.globalAlpha = alpha * (w.warm ? 0.85 : 0.72);
            ctx.fillStyle = w.warm ? ((w.r + w.c) % 4 === 0 ? '#FF6A4A' : '#FF2E42') : w.purple ? '#945CFF' : '#52A8FF';
            ctx.fillRect(wx, wy, ww, wh);
          }
          ctx.restore();
        }

        strokeBoth(
          (c) => {
            c.moveTo(sx, extBot); c.lineTo(sx, b.top); c.lineTo(sx + b.w, b.top); c.lineTo(sx + b.w, extBot);
            c.moveTo(sx - b.sideW, extBot); c.lineTo(sx - b.sideW, b.top + 22); c.lineTo(sx, b.top);
            if (b.stepped) {
              const cw = b.w * 0.62;
              const cl = sx + (b.w - cw) * 0.5;
              c.moveTo(cl, b.top); c.lineTo(cl, b.top - 58); c.lineTo(cl + cw, b.top - 58); c.lineTo(cl + cw, b.top);
            }
            if (b.antenna) {
              const ax = sx + b.w * 0.5;
              const topY = b.top - (b.stepped ? 58 : 0);
              c.moveTo(ax - 4, topY); c.lineTo(ax, topY - b.antenna);
              c.moveTo(ax + 4, topY); c.lineTo(ax, topY - b.antenna);
              c.moveTo(ax - 9, topY - b.antenna * 0.45); c.lineTo(ax + 9, topY - b.antenna * 0.45);
            }
            if (b.waterTower && !b.stepped) {
              const wx = sx + b.w * 0.28;
              c.moveTo(wx - 10, b.top); c.lineTo(wx - 8, b.top - 18);
              c.moveTo(wx + 10, b.top); c.lineTo(wx + 8, b.top - 18);
              c.moveTo(wx - 11, b.top - 18); c.lineTo(wx + 11, b.top - 18);
              c.moveTo(wx - 11, b.top - 18); c.lineTo(wx - 11, b.top - 34);
              c.moveTo(wx + 11, b.top - 18); c.lineTo(wx + 11, b.top - 34);
              c.moveTo(wx - 12, b.top - 34); c.lineTo(wx, b.top - 44);
              c.moveTo(wx + 12, b.top - 34); c.lineTo(wx, b.top - 44);
            }
          },
          col, lineW, alpha * 0.80, bloomA * 0.45, 1.15
        );

        if (b.antenna) {
          const topY = b.top - (b.stepped ? 58 : 0) - b.antenna;
          if (topY > -20 && topY < H) {
            const pulse = 0.45 + 0.55 * Math.max(0, Math.sin(t * 4.5 + b.beaconPhase));
            drawSparkDot(sx + b.w * 0.5, topY, 2.2, CONFIG.colors.cityCrimson, alpha * pulse);
          }
        }
      }
    }
  }

  function drawNearCanyon(scrollX, alpha = 1, t = 0) {
    const anchorScreenPts = [];
    const minVisX = visX0 - 380;
    const maxVisX = visX1 + 380;
    for (let bi = 0; bi < canyon.near.length; bi++) {
      const b = canyon.near[bi];
      const sx = b.x - scrollX;
      if (b.anchorIdx !== undefined) anchorScreenPts[b.anchorIdx] = { x: sx + 10, y: b.top + 8 };
      if (sx + b.w < minVisX || sx - b.sideW > maxVisX) continue;
      const extBot = Math.max(b.bottom, visY1 + 520);

      ctx.save();
      ctx.globalAlpha = alpha * 0.97;
      const ng = ctx.createLinearGradient(sx, b.top, sx, extBot);
      ng.addColorStop(0, '#09112F');
      ng.addColorStop(0.45, '#0D1333');
      ng.addColorStop(0.78, '#1B1136');
      ng.addColorStop(1, '#06091A');
      ctx.fillStyle = ng;
      ctx.fillRect(sx, b.top, b.w, extBot - b.top);
      ctx.fillStyle = '#050819';
      ctx.beginPath();
      ctx.moveTo(sx - b.sideW, extBot); ctx.lineTo(sx - b.sideW, b.top + 28); ctx.lineTo(sx, b.top); ctx.lineTo(sx, extBot);
      ctx.closePath();
      ctx.fill();
      if (b.stepped) {
        const cw = b.w * 0.64;
        const cl = sx + (b.w - cw) * 0.5;
        ctx.fillStyle = '#0B1438';
        ctx.fillRect(cl, b.top - 64, cw, 64);
        if (b.theme === 'redDeco' || bi % 2 === 1) {
          ctx.fillStyle = '#DE2242';
          ctx.fillRect(cl + cw * 0.18, b.top - 52, cw * 0.64, 8);
          ctx.fillRect(cl + cw * 0.18, b.top - 36, cw * 0.64, 8);
        }
      }
      ctx.restore();

      const fStep = (b.bottom - b.top) / b.floors;
      const cStep = b.w / b.cols;
      const totalFloors = Math.ceil((extBot - b.top) / fStep);

      // Full architectural curtain-wall mullions, floor slabs, & X-bracing grounded cleanly past viewport bottom
      ctx.save();
      ctx.strokeStyle = hexAlpha('#2B4CA8', alpha * 0.44);
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      for (let cc = 1; cc < b.cols; cc++) {
        const mx = sx + cc * cStep;
        ctx.moveTo(mx, b.top); ctx.lineTo(mx, extBot);
      }
      for (let ff = 1; ff < totalFloors; ff++) {
        const fy = b.top + ff * fStep;
        if (fy > extBot) break;
        if (fy < visY0 - 160) continue;
        ctx.moveTo(sx, fy); ctx.lineTo(sx + b.w, fy);
        ctx.moveTo(sx - b.sideW, fy + 28); ctx.lineTo(sx, fy);
      }
      if (b.xBraceBand > 0) {
        const y0 = b.top + b.xBraceBand * fStep;
        const y1 = y0 + fStep * 2;
        ctx.moveTo(sx, y0); ctx.lineTo(sx + b.w, y1);
        ctx.moveTo(sx + b.w, y0); ctx.lineTo(sx, y1);
      }
      ctx.stroke();
      ctx.restore();

      if (b.theme === 'blueGlass') {
        const bh = Math.min(360, (b.bottom - b.top) * 0.38);
        const bg = ctx.createLinearGradient(sx, b.top, sx, b.top + bh);
        bg.addColorStop(0, hexAlpha('#52AEFF', 0.42 * alpha));
        bg.addColorStop(1, 'rgba(10, 18, 48, 0)');
        ctx.fillStyle = bg;
        ctx.fillRect(sx, b.top, b.w, bh);
      }

      if (b.lit && b.lit.length) {
        const ww = Math.max(3, cStep - 6);
        const wh = Math.max(3, Math.min(6, fStep - 6));
        ctx.save();
        bctx.save();
        bctx.globalAlpha = alpha * 0.34;
        for (const w of b.lit) {
          const wy = b.top + w.r * fStep + 3;
          if (wy > extBot - 10 || wy < visY0 - 120) continue;
          const wx = sx + w.c * cStep + 3;
          const winCol = w.warm ? ((w.r + w.c) % 4 === 0 ? '#FF6A4A' : '#FF2E42') : w.purple ? '#945CFF' : '#4EA5FF';
          ctx.globalAlpha = alpha * (w.warm ? 0.88 : 0.74);
          ctx.fillStyle = winCol;
          ctx.fillRect(wx, wy, ww, wh);
          if (w.warm) {
            bctx.fillStyle = winCol;
            bctx.fillRect(wx, wy, ww, wh);
          }
        }
        ctx.restore();
        bctx.restore();
      }

      strokeBoth(
        (c) => {
          c.moveTo(sx, extBot); c.lineTo(sx, b.top); c.lineTo(sx + b.w, b.top); c.lineTo(sx + b.w, extBot);
          c.moveTo(sx - b.sideW, extBot); c.lineTo(sx - b.sideW, b.top + 28); c.lineTo(sx, b.top);
          if (b.stepped) {
            const cw = b.w * 0.64;
            const cl = sx + (b.w - cw) * 0.5;
            c.moveTo(cl, b.top); c.lineTo(cl, b.top - 64); c.lineTo(cl + cw, b.top - 64); c.lineTo(cl + cw, b.top);
          }
          if (b.hvac) {
            const hx = sx + b.w * 0.58;
            c.moveTo(hx, b.top); c.lineTo(hx, b.top - 22); c.lineTo(hx + 48, b.top - 22); c.lineTo(hx + 48, b.top);
          }
          if (b.antenna) {
            const ax = sx + b.w * 0.5;
            const ty = b.top - (b.stepped ? 64 : 0);
            c.moveTo(ax - 5, ty); c.lineTo(ax, ty - b.antenna);
            c.moveTo(ax + 5, ty); c.lineTo(ax, ty - b.antenna);
            c.moveTo(ax - 11, ty - b.antenna * 0.5); c.lineTo(ax + 11, ty - b.antenna * 0.5);
          }
          if (b.waterTower) {
            const wx = sx + b.w * 0.28;
            c.moveTo(wx - 12, b.top); c.lineTo(wx - 9, b.top - 22);
            c.moveTo(wx + 12, b.top); c.lineTo(wx + 9, b.top - 22);
            c.moveTo(wx - 13, b.top - 22); c.lineTo(wx + 13, b.top - 22);
            c.moveTo(wx - 13, b.top - 22); c.lineTo(wx - 13, b.top - 42);
            c.moveTo(wx + 13, b.top - 22); c.lineTo(wx + 13, b.top - 42);
            c.moveTo(wx - 14, b.top - 42); c.lineTo(wx, b.top - 54);
            c.moveTo(wx + 14, b.top - 42); c.lineTo(wx, b.top - 54);
          }
        },
        '#3864CC', 1.9, alpha * 0.85, 0.38, 1.2
      );

      if (b.antenna) {
        const topY = b.top - (b.stepped ? 64 : 0) - b.antenna;
        drawSparkDot(sx + b.w * 0.5, topY, 2.4, CONFIG.colors.cityCrimson, alpha * (0.45 + 0.55 * Math.sin(t * 4.5)));
      }
      if (b.anchorIdx !== undefined) drawSparkDot(sx + 10, b.top + 8, 2.8, CONFIG.colors.cityCyanBright, alpha * 0.55);
    }
    return anchorScreenPts;
  }

  /* -------------------------------------------------------------------------
     Shot 5 — Monumental 3D Perspective Midtown Metropolis Canyon
     ------------------------------------------------------------------------- */
  const TUNNEL_VARIANTS = [
    { hMul: 1.18, wMul: 1.12, cols: 10, floors: 28, stepped: false, spire: 0, xBrace: true, theme: 'redDeco' },
    { hMul: 0.90, wMul: 0.96, cols: 8, floors: 24, stepped: true, spire: 55, xBrace: false, theme: 'blueGlass' },
    { hMul: 1.24, wMul: 1.18, cols: 11, floors: 32, stepped: false, spire: 0, xBrace: true, theme: 'mixed' },
    { hMul: 0.96, wMul: 1.00, cols: 9, floors: 26, stepped: true, spire: 70, xBrace: false, theme: 'redDeco' },
    { hMul: 1.10, wMul: 1.05, cols: 10, floors: 29, stepped: false, spire: 40, xBrace: true, theme: 'blueGlass' },
  ];

  function drawRadialTunnel(localT, t = 0) {
    const vpX = 960;
    const vpY = 495;
    drawNightSkyAtmosphere(t, vpX, vpY, 1.0, 'tunnel');

    // Distant flanking skyline spires rising cleanly on both sides of the central moonlit avenue
    ctx.save();
    ctx.strokeStyle = hexAlpha('#345DC4', 0.65);
    ctx.lineWidth = 1.0;
    const distantSpires = [
      { x: 838, w: 34, top: 375 }, { x: 878, w: 36, top: 342, redCrown: true },
      { x: 1006, w: 36, top: 348 }, { x: 1048, w: 32, top: 386 },
    ];
    for (const ds of distantSpires) {
      ctx.fillStyle = '#0B1336';
      ctx.fillRect(ds.x, ds.top, ds.w, 550 - ds.top);
      if (ds.redCrown) {
        ctx.fillStyle = '#D92242';
        ctx.fillRect(ds.x + 5, ds.top + 6, ds.w - 10, 8);
      }
      ctx.strokeRect(ds.x, ds.top, ds.w, 550 - ds.top);
    }
    ctx.restore();

    // Continuous wet-asphalt avenue ground plane (prevents distant spires or streaks from floating on tall screens)
    const floorBot = Math.max(H, visY1 + 240);
    ctx.save();
    const roadGrad = ctx.createLinearGradient(0, vpY, 0, floorBot);
    roadGrad.addColorStop(0, '#09102A');
    roadGrad.addColorStop(0.28, '#0C1230');
    roadGrad.addColorStop(1, '#040716');
    ctx.fillStyle = roadGrad;
    ctx.fillRect(visX0 - 180, vpY, visW + 360, floorBot - vpY);
    ctx.restore();

    // Avenue wet-asphalt reflection streaks & traffic lights racing along the floor
    for (let k = 0; k < 16; k++) {
      const z = ((k / 16 - localT * 3.1) % 1 + 1) % 1;
      const zp = Math.pow(z, 2.0);
      const laneX = vpX + ((k % 4) - 1.5) * lerp(26, 280, zp);
      const y0 = lerp(520, floorBot, zp);
      const y1 = lerp(520, floorBot, Math.min(1, zp + 0.09));
      const x1 = vpX + ((k % 4) - 1.5) * lerp(26, 280, Math.min(1, zp + 0.09));
      strokeBoth(
        (c) => { c.moveTo(laneX, y0); c.lineTo(x1, y1); },
        k % 2 === 0 ? CONFIG.colors.cityCrimson : CONFIG.colors.cityElectricBlue,
        lerp(0.9, 2.4, zp), Math.sin(z * Math.PI) * 0.68, 0.72
      );
    }

    // Persistent slot indices & far-to-near Z sorting eliminate popping & flickering completely
    const towerPairs = 10;
    const slots = [];
    for (let i = 0; i < towerPairs; i++) {
      const phase = i / towerPairs - localT * 2.15;
      const lap = Math.floor(phase);
      const z = phase - lap;
      const slotId = ((i - lap * towerPairs) % 1000 + 1000) % 1000;
      slots.push({ i, z, slotId });
    }
    slots.sort((a, b) => a.z - b.z);

    for (const item of slots) {
      const z = item.z;
      const zPow = Math.pow(z, 2.15);
      const spreadX = lerp(92, 1220, zPow);
      const baseTopY = lerp(420, -390, zPow);
      const botY = lerp(585, Math.max(1380, visY1 + 280), zPow);
      const a = smoothstep(0.03, 0.24, z) * (1 - smoothstep(0.86, 1.0, z)) * 0.94;
      if (a <= 0.02) continue;

      for (const side of [-1, 1]) {
        const vIdx = ((item.slotId * 3 + (side > 0 ? 2 : 0)) % TUNNEL_VARIANTS.length + TUNNEL_VARIANTS.length) % TUNNEL_VARIANTS.length;
        const v = TUNNEL_VARIANTS[vIdx];
        const width = lerp(48, 445, zPow) * v.wMul;
        const depth = lerp(22, 205, zPow);
        const topY = lerp(vpY, baseTopY, v.hMul);
        const innerX = vpX + side * spreadX;
        const outerX = innerX + side * width;
        const backX = innerX - side * depth;

        ctx.save();
        ctx.globalAlpha = a * 0.95;
        const tg = ctx.createLinearGradient(innerX, topY, innerX, botY);
        tg.addColorStop(0, '#09112F');
        tg.addColorStop(0.75, '#0F153B');
        tg.addColorStop(1, '#2B1547');
        ctx.fillStyle = tg;
        ctx.fillRect(Math.min(innerX, outerX), topY, Math.abs(outerX - innerX), botY - topY);
        ctx.fillStyle = '#050819';
        ctx.beginPath();
        ctx.moveTo(innerX, topY);
        ctx.lineTo(backX, lerp(topY, vpY, 0.22));
        ctx.lineTo(backX, lerp(botY, vpY, 0.22));
        ctx.lineTo(innerX, botY);
        ctx.closePath();
        ctx.fill();
        if (v.stepped) {
          const sTop = topY - lerp(12, 72, zPow);
          const sL = lerp(innerX, outerX, 0.22);
          const sR = lerp(innerX, outerX, 0.78);
          ctx.fillStyle = '#0B1336';
          ctx.fillRect(Math.min(sL, sR), sTop, Math.abs(sR - sL), topY - sTop);
          if (v.theme === 'redDeco') {
            ctx.fillStyle = '#E02242';
            ctx.fillRect(Math.min(sL, sR) + Math.abs(sR - sL) * 0.16, lerp(sTop, topY, 0.25), Math.abs(sR - sL) * 0.68, Math.max(2, (topY - sTop) * 0.22));
          }
        }
        ctx.restore();

        // Architectural curtain-wall mullions, floor slabs & X-bracing scaled cleanly with depth
        if (zPow > 0.04) {
          ctx.save();
          ctx.strokeStyle = hexAlpha('#2C4EB2', a * 0.44);
          ctx.lineWidth = lerp(0.55, 1.3, zPow);
          ctx.beginPath();
          for (let m = 1; m < v.cols; m++) {
            const mx = lerp(innerX, outerX, m / v.cols);
            ctx.moveTo(mx, topY); ctx.lineTo(mx, botY);
          }
          for (let b = 1; b < v.floors; b++) {
            const by = lerp(topY, botY, b / v.floors);
            if (by < visY0 - 60 || by > visY1 + 60) continue;
            const bby = lerp(by, vpY, 0.22);
            ctx.moveTo(innerX, by); ctx.lineTo(outerX, by);
            ctx.moveTo(backX, bby); ctx.lineTo(innerX, by);
          }
          if (v.xBrace) {
            const y0 = lerp(topY, botY, 0.36);
            const y1 = lerp(topY, botY, 0.42);
            ctx.moveTo(innerX, y0); ctx.lineTo(outerX, y1);
            ctx.moveTo(outerX, y0); ctx.lineTo(innerX, y1);
          }
          ctx.stroke();
          ctx.restore();
        }

        // Rich multi-pane crimson/electric-blue office windows matching Shots 1-3 cityscape
        if (zPow > 0.05) {
          ctx.save();
          const cStep = (outerX - innerX) / v.cols;
          const fStep = (botY - topY) / v.floors;
          for (let wf = 1; wf < v.floors - 1; wf++) {
            if (((wf * 7 + item.slotId * 5 + (side > 0 ? 3 : 1)) % 5) > 2) continue;
            const wy = topY + wf * fStep;
            if (wy < -20 || wy > H + 20) continue;
            for (let span = 0; span < 3; span++) {
              const cIdx = (wf * 3 + span * 4 + item.slotId + (side > 0 ? 2 : 0)) % Math.max(2, v.cols - 1);
              const wx = innerX + cIdx * cStep;
              const isWarm = (wf + span + item.slotId) % 3 !== 0;
              ctx.globalAlpha = a * (isWarm ? 0.80 : 0.68);
              ctx.fillStyle = isWarm ? '#FF3242' : '#4BA4FF';
              ctx.fillRect(Math.min(wx, wx + cStep * 0.72), wy + 1, Math.max(1.5, Math.abs(cStep * 0.72)), Math.max(1.8, fStep * 0.56));
            }
          }
          ctx.restore();
        }

        // Cool cobalt silhouette frame + setbacks/spires
        strokeBoth(
          (c) => {
            c.moveTo(innerX, botY); c.lineTo(innerX, topY); c.lineTo(outerX, topY); c.lineTo(outerX, botY);
            c.moveTo(backX, lerp(topY, vpY, 0.22)); c.lineTo(innerX, topY);
            c.moveTo(backX, lerp(botY, vpY, 0.22)); c.lineTo(innerX, botY);
            if (v.stepped) {
              const sTop = topY - lerp(12, 72, zPow);
              const sL = lerp(innerX, outerX, 0.22);
              const sR = lerp(innerX, outerX, 0.78);
              c.moveTo(sL, topY); c.lineTo(sL, sTop); c.lineTo(sR, sTop); c.lineTo(sR, topY);
            }
            if (v.spire > 0) {
              const sx = lerp(innerX, outerX, 0.5);
              const baseY = v.stepped ? topY - lerp(12, 72, zPow) : topY;
              c.moveTo(sx, baseY); c.lineTo(sx, baseY - v.spire * lerp(0.25, 1.35, zPow));
            }
          },
          '#2E56BA', lerp(1.0, 2.2, zPow), a * 0.85, 0.42, 1.2
        );
      }
    }

    const rng = mulberry32(5511);
    for (let i = 0; i < 32; i++) {
      const ang = (i / 32) * Math.PI * 2 + (rng() - 0.5) * 0.14;
      const cycle = (rng() + localT * (2.6 + rng() * 1.4)) % 1;
      const r0 = lerp(120, 880, Math.pow(cycle, 1.8));
      const r1 = r0 + lerp(40, 300, cycle);
      const col = i % 4 === 0 ? CONFIG.colors.cityCrimson : CONFIG.colors.cityCyanBright;
      strokeBoth(
        (c) => {
          c.moveTo(vpX + Math.cos(ang) * r0, vpY + Math.sin(ang) * r0);
          c.lineTo(vpX + Math.cos(ang) * r1, vpY + Math.sin(ang) * r1);
        },
        col, lerp(1.0, 2.6, cycle), Math.sin(cycle * Math.PI) * (0.35 + localT * 0.8), 0.78
      );
    }
  }

  /* -------------------------------------------------------------------------
     Final Hero Handoff Scene — Animated Spider-Man Theme "[WEBSLING]"
     ------------------------------------------------------------------------- */
  function neonFlickerEnvelope(t) {
    if (t < 6.46) return 0;
    if (t < 6.50) return 0.52;
    if (t < 6.53) return 0.08;
    if (t < 6.58) return 0.94;
    if (t < 6.61) return 0.26;
    if (t < 6.66) return 1.0;
    if (t < 6.69) return 0.68;
    return 1.0;
  }

  function drawFinaleCobweb(cx, cy, maxR, spokes, rings, startAng, endAng, buildP, liveT, alpha, strokeCol, pulseCol) {
    if (alpha <= 0.005 || buildP <= 0.005) return;
    const radialP = easeOutCubic(invLerp(0.0, 0.55, buildP));
    const spiralP = easeOutCubic(invLerp(0.32, 1.0, buildP));
    const fullCircle = Math.abs(endAng - startAng) >= Math.PI * 1.99;

    ctx.save();
    // Radial web anchor spokes shooting outward
    strokeBoth(
      (c) => {
        for (let i = 0; i < spokes; i++) {
          const u = spokes > 1 ? (fullCircle ? i / spokes : i / (spokes - 1)) : 0;
          const a = lerp(startAng, endAng, u);
          const rLen = maxR * radialP * (0.94 + 0.06 * Math.sin(i * 1.7));
          c.moveTo(cx, cy);
          c.lineTo(cx + Math.cos(a) * rLen, cy + Math.sin(a) * rLen);
        }
      },
      strokeCol, 1.35, alpha * 0.58, alpha * 0.42
    );

    // Concave scalloped catenary silk rings spinning across spokes
    if (spiralP > 0.02) {
      const activeRings = spiralP * rings;
      strokeBoth(
        (c) => {
          for (let rIdx = 1; rIdx <= rings; rIdx++) {
            const rp = clamp(activeRings - (rIdx - 1) * 0.68, 0, 1);
            if (rp <= 0.01) continue;
            const rRad = maxR * (rIdx / (rings + 0.35));
            const maxSpan = fullCircle ? spokes : spokes - 1;
            for (let s = 0; s < maxSpan * rp; s++) {
              const u0 = s / (fullCircle ? spokes : spokes - 1);
              const u1 = (s + 1) / (fullCircle ? spokes : spokes - 1);
              const a0 = lerp(startAng, endAng, u0);
              const a1 = lerp(startAng, endAng, u1);
              const midA = (a0 + a1) * 0.5;
              const segEnd = Math.min(1, maxSpan * rp - s);
              const x0 = cx + Math.cos(a0) * rRad;
              const y0 = cy + Math.sin(a0) * rRad;
              const x1 = cx + Math.cos(lerp(a0, a1, segEnd)) * rRad;
              const y1 = cy + Math.sin(lerp(a0, a1, segEnd)) * rRad;
              const sagR = rRad * 0.87;
              c.moveTo(x0, y0);
              c.quadraticCurveTo(cx + Math.cos(midA) * sagR, cy + Math.sin(midA) * sagR, x1, y1);
            }
          }
        },
        strokeCol, 1.2, alpha * 0.62, alpha * 0.48
      );
    }

    // Travelling bright silk energy pulse rippling outward through the web
    const waveR = ((liveT * 0.52) % 1) * maxR;
    if (radialP > 0.7 && waveR > 24 && waveR < maxR * 0.96) {
      const waveA = Math.sin((waveR / maxR) * Math.PI) * alpha * 0.72;
      strokeBoth(
        (c) => {
          const maxSpan = fullCircle ? spokes : spokes - 1;
          for (let s = 0; s < maxSpan; s++) {
            const a0 = lerp(startAng, endAng, s / (fullCircle ? spokes : spokes - 1));
            const a1 = lerp(startAng, endAng, (s + 1) / (fullCircle ? spokes : spokes - 1));
            const midA = (a0 + a1) * 0.5;
            c.moveTo(cx + Math.cos(a0) * waveR, cy + Math.sin(a0) * waveR);
            c.quadraticCurveTo(cx + Math.cos(midA) * waveR * 0.87, cy + Math.sin(midA) * waveR * 0.87, cx + Math.cos(a1) * waveR, cy + Math.sin(a1) * waveR);
          }
        },
        pulseCol, 2.0, waveA, waveA * 1.15
      );
    }
    ctx.restore();
  }

  function drawHeroSpiderCrest(cx, cy, sc, buildP, liveT, alpha) {
    if (alpha <= 0.005 || buildP <= 0.005) return;
    const pop = easeOutCubic(invLerp(0.0, 0.55, buildP));
    const crestScale = sc * lerp(0.55, 1.0, pop);
    const breath = 1 + Math.sin(liveT * 3.1) * 0.028;

    // Animated Spider-Sense zigzag rings firing outward around crest
    for (let k = 0; k < 2; k++) {
      const pulsePhase = (liveT * 0.65 + k * 0.5) % 1;
      const rr = (62 + pulsePhase * 86) * sc;
      const zA = Math.sin(pulsePhase * Math.PI) * alpha * 0.68 * pop;
      if (zA > 0.02) {
        strokeBoth(
          (c) => {
            const steps = 28;
            for (let i = 0; i <= steps; i++) {
              const a = (i / steps) * Math.PI * 2 + liveT * (k === 0 ? 0.4 : -0.3);
              const zig = i % 2 === 0 ? rr * 0.90 : rr * 1.10;
              const px = cx + Math.cos(a) * zig;
              const py = cy + Math.sin(a) * zig;
              if (i === 0) c.moveTo(px, py);
              else c.lineTo(px, py);
            }
          },
          k === 0 ? CONFIG.colors.cyan : CONFIG.colors.red, 1.7, zA, zA * 0.9
        );
      }
    }

    // Outer hexagonal Spider-Tech medallion ring
    const ringR = 66 * crestScale * breath;
    strokeBoth(
      (c) => {
        for (let i = 0; i < 6; i++) {
          const a = i * (Math.PI / 3) - Math.PI / 6;
          const px = cx + Math.cos(a) * ringR;
          const py = cy + Math.sin(a) * ringR;
          if (i === 0) c.moveTo(px, py);
          else c.lineTo(px, py);
        }
        c.closePath();
      },
      CONFIG.colors.cityCyanBright, 2.0, alpha * 0.78 * pop, 0.85
    );

    // Sharp armored crimson Spider Emblem in center
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(crestScale * breath, crestScale * breath);
    ctx.globalAlpha = alpha * pop;

    const drawBodyAndLegs = (g, fillCol, strokeCol, lw) => {
      g.beginPath();
      g.moveTo(0, -26); g.lineTo(7, -14); g.lineTo(5, -6);
      g.lineTo(11, 8); g.lineTo(7, 24); g.lineTo(0, 34);
      g.lineTo(-7, 24); g.lineTo(-11, 8); g.lineTo(-5, -6); g.lineTo(-7, -14);
      g.closePath();
      if (fillCol) { g.fillStyle = fillCol; g.fill(); }
      if (strokeCol) { g.strokeStyle = strokeCol; g.lineWidth = lw; g.stroke(); }

      const legPaths = [
        [[6, -11], [24, -26], [34, -50], [28, -22], [11, -5]],
        [[8, -4], [32, -14], [48, -34], [36, -6], [10, 2]],
        [[10, 4], [34, 8], [44, 34], [28, 15], [9, 10]],
        [[8, 13], [26, 28], [26, 52], [18, 32], [6, 19]],
      ];
      for (const side of [-1, 1]) {
        for (const poly of legPaths) {
          g.beginPath();
          for (let i = 0; i < poly.length; i++) {
            const lx = poly[i][0] * side;
            const ly = poly[i][1];
            if (i === 0) g.moveTo(lx, ly);
            else g.lineTo(lx, ly);
          }
          g.closePath();
          if (fillCol) { g.fillStyle = fillCol; g.fill(); }
          if (strokeCol) { g.strokeStyle = strokeCol; g.lineWidth = lw; g.stroke(); }
        }
      }
    };

    const bodyGrad = ctx.createLinearGradient(0, -45, 0, 45);
    bodyGrad.addColorStop(0, '#FF4757');
    bodyGrad.addColorStop(0.5, '#E81733');
    bodyGrad.addColorStop(1, '#8F0922');
    drawBodyAndLegs(ctx, bodyGrad, '#9CE8FF', 1.8);
    ctx.restore();

    bctx.save();
    bctx.translate(cx, cy);
    bctx.scale(crestScale * breath, crestScale * breath);
    bctx.globalAlpha = alpha * pop * 0.85;
    drawBodyAndLegs(bctx, '#FF2C45', '#80E3FF', 2.4);
    bctx.restore();
  }

  function drawFinalHeroFrame(t, rawT = t) {
    const liveT = Math.max(t, rawT);
    const introP = smoothstep(6.38, 6.96, t);

    // 1. Live Midnight Pixel-Art Manhattan Skyline & Harbor Backdrop (never blank!)
    const bgAlpha = smoothstep(6.36, 6.72, t) * 0.72;
    if (bgAlpha > 0.01) {
      const swayPan = Math.sin(liveT * 0.35) * 22;
      drawNightSkyAtmosphere(liveT, 960, 520, bgAlpha, 'skyline', swayPan, 0, 1.0);
      drawSkyline(1.0, bgAlpha * 0.72, swayPan * 0.45, 0, null, 0, 0, liveT);

      // Smooth wide indigo/crimson spotlight vignette extending past all 4 actual viewport corners
      const fCx = (visX0 + visX1) * 0.5;
      ctx.save();
      const spotR = Math.max(920, Math.hypot(visW, visH) * 0.58);
      const spot = ctx.createRadialGradient(fCx, 520, 110, fCx, 520, spotR);
      spot.addColorStop(0, 'rgba(6, 10, 28, 0.72)');
      spot.addColorStop(0.50, 'rgba(6, 10, 26, 0.44)');
      spot.addColorStop(1, 'rgba(4, 7, 20, 0.62)');
      ctx.fillStyle = spot;
      ctx.fillRect(visX0 - 40, visY0 - 40, visW + 80, visH + 80);
      ctx.restore();
    }

    // 2. Animated Radial & Corner Spider-Silk Cobwebs anchored to actual viewport corners
    const fCx = (visX0 + visX1) * 0.5;
    const webAlpha = smoothstep(6.40, 6.75, t);
    const webBuildP = invLerp(6.40, 6.92, t);
    const narrow = visW < 1100;
    const cornerR = narrow ? Math.max(190, visW * 0.42) : 440;
    const botCornerR = narrow ? Math.max(150, visW * 0.32) : 320;
    drawFinaleCobweb(fCx, 520, narrow ? Math.max(360, visW * 0.72) : 760, 16, 7, 0, Math.PI * 2, webBuildP, liveT, webAlpha * 0.48, '#2C5CE0', '#80E3FF');
    drawFinaleCobweb(visX0, visY0, cornerR, 7, 5, 0.04, Math.PI * 0.46, webBuildP, liveT + 0.4, webAlpha * 0.85, '#FF424E', '#FFABA0');
    drawFinaleCobweb(visX1, visY0, cornerR, 7, 5, Math.PI * 0.54, Math.PI * 0.96, webBuildP, liveT + 0.9, webAlpha * 0.85, '#2EC5FF', '#9EEBFF');
    drawFinaleCobweb(visX0, visY1, botCornerR, 6, 4, -Math.PI * 0.46, -0.04, webBuildP, liveT + 1.3, webAlpha * 0.55, '#2B56BA', '#80E3FF');
    drawFinaleCobweb(visX1, visY1, botCornerR, 6, 4, -Math.PI * 0.96, -Math.PI * 0.54, webBuildP, liveT + 1.8, webAlpha * 0.55, '#C93B48', '#FF9CA6');

    // 3. Live Articulated Spider-Man Pendulum-Swinging on Silk Line
    // Portrait/narrow screens stack Spider-Man cleanly above the crest; widescreens keep the classic left-side pendulum swing.
    const heroIn = smoothstep(6.44, 6.78, t);
    if (heroIn > 0.01 && rigs.leap) {
      const pend = Math.sin(liveT * 1.42);
      const pendVel = Math.cos(liveT * 1.42);
      const baseHCx = narrow ? fCx : Math.max(visX0 + 260, 308);
      const baseHCy = narrow ? 255 : 528;
      const hAmpX = narrow ? Math.min(48, visW * 0.09) : 38;
      const hCx = baseHCx + pend * hAmpX;
      const hCy = baseHCy + Math.cos(liveT * 2.84) * (narrow ? 12 : 16);
      const hSize = narrow ? Math.min(220, visW * 0.42) : 288;
      const overheadAnchor = { x: narrow ? fCx : baseHCx + 162, y: visY0 - 36 };

      const swingAngles = {
        torso: -0.22 + pend * 0.09,
        head: 0.14 - pend * 0.07 + Math.sin(liveT * 2.1) * 0.04,
        fArm: 0,
        fFore: -0.04 + Math.sin(liveT * 1.42 + 0.5) * 0.05,
        fHand: 0,
        bArm: 0.34 + pend * 0.12 + Math.sin(liveT * 2.3) * 0.05,
        bFore: 0.24 + Math.sin(liveT * 2.3 - 0.6) * 0.08,
        fThigh: -0.52 + pend * 0.14,
        fShin: -0.34 + pendVel * 0.10,
        bThigh: -0.36 - pend * 0.12,
        bShin: -0.24 + Math.sin(liveT * 1.42 - 0.7) * 0.10,
      };
      const heroRig = evalLeapRig(hCx, hCy, hSize, swingAngles, 'grip', overheadAnchor, 1.0);

      // Motion afterimage trail + airflow slipstream synced to pendulum swing velocity
      for (let g = 1; g <= 2; g++) {
        const gt = liveT - g * 0.045;
        const gPend = Math.sin(gt * 1.42);
        const gAngles = { ...swingAngles, torso: -0.22 + gPend * 0.09, fThigh: -0.52 + gPend * 0.14, bThigh: -0.36 - gPend * 0.12 };
        const gRig = evalLeapRig(baseHCx + gPend * hAmpX, baseHCy + Math.cos(gt * 2.84) * (narrow ? 12 : 16), hSize, gAngles, 'grip', overheadAnchor, 1.0);
        renderRigDrawList(gRig, { ghost: true, alpha: heroIn * (0.20 - g * 0.07) });
      }
      drawHeroSlipstream(
        [
          { pt: heroRig.backFootPt, len: narrow ? 78 : 110, width: 1.5, bend: 4, color: CONFIG.colors.cityCyanBright, alphaMul: 0.62 },
          { pt: heroRig.backHandPt, len: narrow ? 62 : 88, width: 1.35, bend: -3, color: CONFIG.colors.cyan, alphaMul: 0.55 },
        ],
        { x: pendVel * 45 + 12, y: Math.sin(liveT * 2.84) * 10 }, 0.45 + Math.abs(pendVel) * 0.25, liveT, heroIn * 0.78
      );

      // Taut overhead coral-red silk tether + grip + articulated Spider-Man
      drawWebLine(heroRig.gripPt, overheadAnchor, 1.0, 2.2, liveT, heroIn, 0, {
        startW: narrow ? 2.6 : 3.1, endW: 1.6, braidAmp: 1.25, strandSeed: 1.4,
      });
      renderRigDrawList(heroRig, { alpha: heroIn, bloomMul: 0.72 });
      drawFistGripDetail(heroRig.pinchPt, heroRig.gripPt, heroRig.pinkyPt, overheadAnchor, hSize / 465, liveT, heroIn, { x: pendVel, y: 0.4 });
    }

    const flicker = neonFlickerEnvelope(t);
    const haloA = smoothstep(6.44, 6.86, t) * flicker;
    if (haloA > 0.01) {
      const rg = ctx.createRadialGradient(fCx, narrow ? 560 : 528, 30, fCx, narrow ? 560 : 528, narrow ? visW * 0.95 : 640);
      rg.addColorStop(0, hexAlpha(CONFIG.colors.red, 0.20 * haloA));
      rg.addColorStop(0.45, hexAlpha(CONFIG.colors.cyan, 0.16 * haloA));
      rg.addColorStop(1, 'rgba(4, 8, 17, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(visX0 - 40, visY0 - 40, visW + 80, visH + 80);
    }
    if (flicker <= 0.005) return;

    // 4. Stylized Armor Spider-Man Chest Emblem & Spider-Sense Rings above "[WEBSLING]"
    drawHeroSpiderCrest(fCx, narrow ? 500 : 358, narrow ? Math.min(1.05, visW / 540) : 1.15, invLerp(6.45, 6.82, t), liveT, flicker);

    // 5. Bold Cyber/Comic "[WEBSLING]" Title + Crimson Brackets Anchored by Live Web-Lines
    const title = CONFIG.siteTitle;
    const baseSize = narrow ? Math.min(92, Math.max(46, Math.round(visW * 0.135))) : 104;
    const fontFamily = "'Bahnschrift', 'Segoe UI', 'Avenir Next', 'Montserrat', system-ui, sans-serif";
    const measureSpaced = (text, sz, gap) => {
      ctx.font = `700 ${sz}px ${fontFamily}`;
      let total = 0;
      for (let i = 0; i < text.length; i++) total += ctx.measureText(text[i]).width + (i < text.length - 1 ? gap : 0);
      return total;
    };

    let fontSize = baseSize;
    let gap = narrow ? 5 : 10;
    let totalW = measureSpaced(title, fontSize, gap);
    const maxW = narrow ? visW * 0.80 : Math.min(W * 0.60, visW * 0.68);
    if (totalW > maxW) {
      const ratio = maxW / totalW;
      fontSize = Math.max(32, Math.round(baseSize * ratio));
      gap = Math.max(2, gap * ratio);
      totalW = measureSpaced(title, fontSize, gap);
    }
    const startX = fCx - totalW * 0.5;
    const swayY = Math.sin(liveT * 1.9) * 3.5 * introP;
    const y = (narrow ? 660 : 556) + swayY;

    // Four dramatic diagonal coral-red web filaments anchoring the HUD frame to actual top/bottom screen edges
    const brPadY = narrow ? Math.round(fontSize * 0.58) : 54;
    const brLeftX = startX - (narrow ? 20 : 34);
    const brRightX = startX + totalW + (narrow ? 20 : 34);
    const cradleP = easeOutCubic(invLerp(6.48, 6.74, t));
    const cradleBurst = t < 6.74 ? Math.max(0, 1 - Math.abs(t - 6.73) / 0.14) : 0.18 + 0.14 * Math.sin(liveT * 4.0);
    const brAnchors = [
      { from: { x: narrow ? visX0 + 28 : Math.max(visX0 + 180, 260), y: visY0 - 24 }, to: { x: brLeftX, y: y - brPadY }, seed: 0.7 },
      { from: { x: narrow ? visX1 - 28 : Math.min(visX1 - 180, 1660), y: visY0 - 24 }, to: { x: brRightX, y: y - brPadY }, seed: 1.9 },
      { from: { x: narrow ? visX0 + 44 : Math.max(visX0 + 240, 340), y: visY1 + 24 }, to: { x: brLeftX, y: y + brPadY }, seed: 2.5 },
      { from: { x: narrow ? visX1 - 44 : Math.min(visX1 - 240, 1580), y: visY1 + 24 }, to: { x: brRightX, y: y + brPadY }, seed: 3.1 },
    ];
    for (const ba of brAnchors) {
      drawWebLine(ba.from, ba.to, cradleP, lerp(7.0, 2.0, cradleP), liveT, flicker * 0.88, cradleBurst * 0.65, {
        startW: narrow ? 2.1 : 2.4, endW: 1.4, braidAmp: 1.25, strandSeed: ba.seed, sag: 7,
      });
    }

    // Crisp Spider-Tech L-Corner HUD Calipers around [WEBSLING]
    const brDraw = easeOutCubic(invLerp(6.48, 6.78, t));
    if (brDraw > 0.02) {
      const cY = brPadY * brDraw;
      const armW = (narrow ? 16 : 24) * brDraw;
      const armH = (narrow ? 14 : 22) * brDraw;
      strokeBoth(
        (c) => {
          c.moveTo(brLeftX, y - cY + armH); c.lineTo(brLeftX, y - cY); c.lineTo(brLeftX + armW, y - cY);
          c.moveTo(brLeftX, y + cY - armH); c.lineTo(brLeftX, y + cY); c.lineTo(brLeftX + armW, y + cY);
          c.moveTo(brRightX - armW, y - cY); c.lineTo(brRightX, y - cY); c.lineTo(brRightX, y - cY + armH);
          c.moveTo(brRightX - armW, y + cY); c.lineTo(brRightX, y + cY); c.lineTo(brRightX, y + cY - armH);
        },
        CONFIG.colors.cityCrimson, narrow ? 2.6 : 3.2, flicker * 0.96, 1.0, 1.5
      );
      drawSparkDot(brLeftX, y - cY, narrow ? 2.8 : 3.6, '#FFABA0', flicker);
      drawSparkDot(brLeftX, y + cY, narrow ? 2.8 : 3.6, '#FFABA0', flicker);
      drawSparkDot(brRightX, y - cY, narrow ? 2.8 : 3.6, '#FFABA0', flicker);
      drawSparkDot(brRightX, y + cY, narrow ? 2.8 : 3.6, '#FFABA0', flicker);
    }

    const renderTitlePass = (g, fillStyle, strokeStyle, lineWidth, alphaMul, ox = 0, oy = 0, customY = y) => {
      g.save();
      g.font = `700 ${fontSize}px ${fontFamily}`;
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      g.globalAlpha = flicker * alphaMul;
      let cx = startX + ox;
      for (let i = 0; i < title.length; i++) {
        const ch = title[i];
        if (strokeStyle) {
          g.strokeStyle = strokeStyle;
          g.lineWidth = lineWidth;
          g.lineJoin = 'round';
          g.strokeText(ch, cx, customY + oy);
        }
        if (fillStyle) {
          g.fillStyle = fillStyle;
          g.fillText(ch, cx, customY + oy);
        }
        cx += g.measureText(ch).width + gap;
      }
      g.restore();
    };

    // Spider-Verse Comic Chromatic Split (live breathing + occasional glitch snap)
    const glitchWindow = Math.pow(Math.max(0, Math.sin(liveT * 2.2)), 14);
    const chrShift = 2.6 + Math.sin(liveT * 4.4) * 1.1 + glitchWindow * 6.5;

    renderTitlePass(bctx, CONFIG.colors.cityCrimson, CONFIG.colors.red, 6.0, 0.55, -chrShift, -0.8);
    renderTitlePass(bctx, CONFIG.colors.cyan, CONFIG.colors.cyan, 6.5, 0.85, chrShift * 0.7, 0.6);
    renderTitlePass(ctx, null, hexAlpha(CONFIG.colors.cityCrimson, 0.82), 2.8, 0.88, -chrShift, -0.8);
    renderTitlePass(ctx, null, hexAlpha(CONFIG.colors.cyan, 0.82), 2.8, 0.88, chrShift, 0.8);
    renderTitlePass(ctx, '#F6FDFF', CONFIG.colors.cityCyanBright, 2.4, 0.98);

    // Continuous Sweeping Metallic Sheen across [WEBSLING] (runs at 6.70->6.94s then every 3.0s idle!)
    const idleCycle = liveT >= 6.95 ? ((liveT - 6.95) % 3.0) / 0.55 : -1;
    const sweepP = idleCycle >= 0 && idleCycle <= 1 ? idleCycle : invLerp(6.70, 6.94, t);
    if (sweepP > 0 && sweepP < 1) {
      tmCtx.clearRect(0, 0, W, 280);
      tmCtx.globalCompositeOperation = 'source-over';
      renderTitlePass(tmCtx, '#FFFFFF', null, 0, 1.0, 0, 0, 140);
      tmCtx.globalCompositeOperation = 'source-in';
      const gx = lerp(startX - 90, startX + totalW + 90, easeInOutSine(sweepP));
      const sg = tmCtx.createLinearGradient(gx - 95, 0, gx + 95, 0);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,255,255,0.96)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      tmCtx.fillStyle = sg;
      tmCtx.fillRect(gx - 95, 0, 190, 280);
      tmCtx.globalCompositeOperation = 'source-over';

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.82 * flicker;
      ctx.drawImage(titleMask, 0, y - 140);
      ctx.restore();
    }

    // Dual-Strand Crimson/Cyan Silk Wave Divider
    const ruleP = easeOutCubic(invLerp(6.58, 6.92, t));
    if (ruleP > 0.01) {
      const half = Math.min(totalW * 0.48, 340) * ruleP;
      const ry = y + fontSize * 0.72;
      strokeBoth(
        (c) => {
          for (let i = 0; i <= 32; i++) {
            const u = i / 32;
            const px = lerp(fCx - half, fCx + half, u);
            const py = ry + Math.sin(u * Math.PI * 4 - liveT * 7.5) * 3.0 * Math.sin(u * Math.PI);
            if (i === 0) c.moveTo(px, py);
            else c.lineTo(px, py);
          }
        },
        CONFIG.colors.cityCrimson, 2.2, flicker * 0.90, 0.95
      );
      strokeBoth(
        (c) => {
          for (let i = 0; i <= 32; i++) {
            const u = i / 32;
            const px = lerp(fCx - half, fCx + half, u);
            const py = ry + Math.sin(u * Math.PI * 4 - liveT * 7.5 + Math.PI) * 2.5 * Math.sin(u * Math.PI);
            if (i === 0) c.moveTo(px, py);
            else c.lineTo(px, py);
          }
        },
        CONFIG.colors.cityCyanBright, 1.5, flicker * 0.82, 0.85
      );
    }
  }

  /* -------------------------------------------------------------------------
     Atmosphere, Optical Bloom & Film Post-FX
     ------------------------------------------------------------------------- */
  function drawDustMotes(t, alpha = 1) {
    ctx.save();
    for (const p of dustParticles) {
      const px = visX0 + ((((p.x / W) * visW) + p.vx * t) % visW + visW) % visW;
      const py = visY0 + ((((p.y / H) * visH) + p.vy * t + Math.sin(t * 1.6 + p.phase) * 10) % visH + visH) % visH;
      ctx.globalAlpha = p.alpha * alpha * (0.65 + 0.35 * Math.sin(t * 3.1 + p.phase));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(px, py, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function applyOpticalBloom() {
    // 2-stage downsampled Gaussian pyramid (~4x faster for 120fps headroom)
    btCtx.clearRect(0, 0, tightW, tightH);
    if (supportsFilter) {
      btCtx.filter = 'blur(3px)';
      btCtx.drawImage(bloomSrc, 0, 0, tightW, tightH);
      btCtx.filter = 'none';
    } else btCtx.drawImage(bloomSrc, 0, 0, tightW, tightH);

    bwCtx.clearRect(0, 0, wideW, wideH);
    if (supportsFilter) {
      bwCtx.filter = 'blur(5px)';
      bwCtx.drawImage(bloomTight, 0, 0, wideW, wideH);
      bwCtx.filter = 'none';
    } else bwCtx.drawImage(bloomTight, 0, 0, wideW, wideH);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.68;
    ctx.drawImage(bloomTight, visX0, visY0, visW, visH);
    ctx.globalAlpha = 0.45;
    ctx.drawImage(bloomWide, visX0, visY0, visW, visH);
    ctx.restore();
  }

  function applyFilmPostFX(t, flashIntensity = 0) {
    const fxScale = 1 - flashIntensity * 0.85;
    ctx.save();
    const sy = Math.floor((t * 14) % 4);
    ctx.translate(0, sy);
    ctx.fillStyle = scanlinePattern;
    ctx.globalAlpha = 0.42 * fxScale;
    ctx.fillRect(visX0 - 4, visY0 - 4, visW + 8, visH + 8);
    ctx.restore();

    const grng = mulberry32(Math.floor(t * CONFIG.targetFps) * 7919 + 313);
    const gx = -Math.floor(grng() * 256);
    const gy = -Math.floor(grng() * 256);
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = 0.08 * fxScale;
    ctx.translate(gx, gy);
    ctx.fillStyle = grainPattern;
    ctx.fillRect(visX0 - gx, visY0 - gy, visW, visH);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 1 - flashIntensity * 0.8;
    ctx.fillStyle = vignetteGrad;
    ctx.fillRect(visX0, visY0, visW, visH);
    ctx.restore();
  }

  /* -------------------------------------------------------------------------
     Shot Pose Evaluators (Rigid Anatomy + Realistic Swing Kinematics)
     ------------------------------------------------------------------------- */
  function evalShot3State(uNorm, anchorPt = null) {
    const u = clamp(uNorm, 0, 1);
    const cx = lerp(420, 985, easeOutCubic(u * 0.94));
    const climb = Math.sin(u * Math.PI * 0.65);
    const dive = easeInCubic(invLerp(0.46, 1.0, u)) * 188;
    const cy = lerp(475, 298, climb) + dive;
    const h = lerp(350, 250, easeInOutSine(u));

    // Real pose choreography: launch extension -> cock/whip thwip -> clench & pendulum leg kick
    const torso = lerp(0.16, -0.10, smoothstep(0.0, 0.25, u)) - smoothstep(0.36, 0.95, u) * 0.30;
    const head = lerp(-0.14, 0.14, smoothstep(0.20, 0.85, u));
    const aimBlend = smoothstep(0.12, 0.22, u);
    const cockArm = (1 - smoothstep(0.10, 0.22, u)) * 0.28;
    const catchFlex = Math.sin(clamp((u - 0.36) / 0.12, 0, 1) * Math.PI) * 0.24;
    const fFore = lerp(0.42, -0.06, smoothstep(0.08, 0.22, u)) + catchFlex;
    const handType = u >= 0.39 ? 'grip' : 'thwip';

    // Legs transition from vault trail -> mid-air knee drive -> pendulum swing kick
    const fThigh = lerp(0.30, -0.18, smoothstep(0.06, 0.34, u)) - smoothstep(0.38, 0.96, u) * 0.42;
    const fShin = lerp(0.34, 0.08, smoothstep(0.06, 0.34, u)) - smoothstep(0.40, 0.96, u) * 0.44;
    const bThigh = lerp(0.26, 0.06, smoothstep(0.06, 0.36, u)) - smoothstep(0.42, 0.96, u) * 0.46;
    const bShin = lerp(0.30, 0.12, smoothstep(0.06, 0.36, u)) - smoothstep(0.44, 0.96, u) * 0.42;
    const bArm = lerp(0.14, 0.42, smoothstep(0.15, 0.95, u));
    const bFore = lerp(0.12, 0.32, smoothstep(0.15, 0.95, u));

    const angles = { torso, head, fArm: cockArm, fFore, fHand: 0, bArm, bFore, fThigh, fShin, bThigh, bShin };
    const rig = evalLeapRig(cx, cy, h, angles, handType, anchorPt, aimBlend);
    const speed = clamp(0.45 + (1 - smoothstep(0.0, 0.28, u)) * 0.55 + smoothstep(0.36, 0.95, u) * 0.72, 0.3, 1.35);
    return { ...rig, speed, u };
  }

  function evalShot4State(uNorm, anchors = null) {
    const u = clamp(uNorm, 0, 1);
    const split = 0.46;
    const pendulum = (s) => s - 0.085 * Math.sin(2 * Math.PI * s);

    let cx, cy, h, speed;
    if (u < split) {
      const s = pendulum(u / split);
      cx = lerp(635, 965, easeInOutSine(s));
      cy = lerp(365, 398, easeInOutSine(s)) + Math.sin(s * Math.PI) * 238;
      h = 255 + Math.sin(s * Math.PI) * 58 - smoothstep(0.68, 1.0, s) * 22;
      speed = 0.55 + Math.sin(s * Math.PI) * 0.75;
    } else {
      const s = pendulum((u - split) / (1 - split));
      cx = lerp(965, 1085, easeInOutSine(s));
      cy = lerp(398, 375, easeInOutSine(s)) + Math.sin(s * Math.PI) * 228;
      h = 238 + Math.sin(s * Math.PI) * 78 + smoothstep(0.7, 1.0, s) * 26;
      speed = 0.45 + Math.sin(s * Math.PI) * 0.85;
    }

    // Continuous skeletal choreography:
    // Swing 1 (0..0.40) -> 360deg tucked aerial flip (0.40..0.50) -> Aim & Shoot Web 1 (0.49..0.59) -> Swing 2 (0.59..1.00)
    const flipP = invLerp(0.40, 0.50, u);
    const flipTuck = Math.sin(flipP * Math.PI);
    const flipSpin = (u > 0.40 && u < 0.50) ? easeInOutCubic(flipP) * Math.PI * 2 : 0;

    let baseTorso;
    if (u < 0.40) {
      baseTorso = lerp(0.20, -0.44, easeInOutSine(u / 0.40));
    } else if (u < 0.52) {
      baseTorso = lerp(-0.44, 0.16, easeInOutSine((u - 0.40) / 0.12));
    } else {
      baseTorso = lerp(0.16, -0.44, easeInOutSine((u - 0.52) / 0.48));
    }
    const torso = baseTorso + flipSpin;

    // Pendulum leg kicks + tight somersault knee-tuck
    let fThigh, fShin, bThigh, bShin, bArm, bFore, fArm, fFore, head;
    if (u < 0.42) {
      const p1 = easeInOutSine(u / 0.40);
      fThigh = lerp(0.16, -0.68, p1) - flipTuck * 0.15;
      fShin = lerp(0.22, -0.40, smoothstep(0.05, 0.32, u)) + flipTuck * 0.85;
      bThigh = lerp(0.24, -0.48, p1) - flipTuck * 0.22;
      bShin = lerp(0.26, -0.32, smoothstep(0.08, 0.34, u)) + flipTuck * 0.88;
      bArm = lerp(0.10, 0.44, p1) - flipTuck * 0.65;
      bFore = lerp(0.12, 0.34, p1) - flipTuck * 0.45;
      fArm = 0;
      fFore = 0;
      head = lerp(-0.08, 0.20, p1) + flipTuck * 0.15;
    } else if (u < 0.59) {
      const unTuck = smoothstep(0.47, 0.56, u);
      fThigh = lerp(-0.82, 0.16, unTuck);
      fShin = lerp(0.48, 0.22, unTuck);
      bThigh = lerp(-0.70, 0.26, unTuck);
      bShin = lerp(0.56, 0.28, unTuck);
      bArm = lerp(-0.35, -0.10, unTuck);
      bFore = lerp(-0.30, 0.06, unTuck);
      fArm = lerp(0.45, 0.0, smoothstep(0.46, 0.53, u));
      fFore = lerp(0.68, -0.06, smoothstep(0.46, 0.54, u));
      head = lerp(0.28, -0.08, unTuck);
    } else {
      const p2 = easeInOutSine((u - 0.59) / 0.41);
      const catch2 = Math.sin(clamp((u - 0.59) / 0.12, 0, 1) * Math.PI) * 0.22;
      fThigh = lerp(0.16, -0.64, p2);
      fShin = lerp(0.22, -0.40, smoothstep(0.62, 0.92, u));
      bThigh = lerp(0.26, -0.44, p2);
      bShin = lerp(0.28, -0.32, smoothstep(0.64, 0.94, u));
      bArm = lerp(-0.10, 0.40, p2);
      bFore = lerp(0.06, 0.30, p2);
      fArm = 0;
      fFore = catch2;
      head = lerp(-0.08, 0.20, p2);
    }

    let aimTarget = null;
    let aimBlend = 0;
    let handType = 'grip';
    if (u < 0.40) {
      handType = 'grip';
      aimTarget = anchors && anchors[0] ? anchors[0] : null;
      aimBlend = 1.0;
    } else if (u < 0.61) {
      handType = 'thwip';
      aimTarget = anchors && anchors[1] ? anchors[1] : null;
      aimBlend = smoothstep(0.47, 0.53, u);
    } else {
      handType = 'grip';
      aimTarget = anchors && anchors[1] ? anchors[1] : null;
      aimBlend = 1.0;
    }

    const angles = { torso, head, fArm, fFore, fHand: 0, bArm, bFore, fThigh, fShin, bThigh, bShin };
    const rig = evalLeapRig(cx, cy, h, angles, handType, aimTarget, aimBlend);
    return { ...rig, speed, u, flipSpin };
  }

  /* -------------------------------------------------------------------------
     Master Frame Renderer (7.0-second Choreography)
     ------------------------------------------------------------------------- */
  function renderFrame(t, rawT = t) {
    const T = clamp(t, 0, CONFIG.duration);
    const animT = T >= CONFIG.duration ? Math.max(T, rawT) : T;

    // Smooth per-shot horizontal camera focus so portrait phones follow the action edge-to-edge
    let focusX = W * 0.5;
    if (visW < W) {
      if (T < 1.40) {
        // Shot 1: perched Spider-Man on rooftop with water tower & crimson windows
        focusX = lerp(520, 620, easeInOutSine(T / 1.40));
      } else if (T < 2.80) {
        // Shot 2: pan smoothly with eye scan beam toward Empire State Building
        focusX = lerp(620, 1140, easeInOutCubic(invLerp(1.40, 2.38, T)));
      } else if (T < 4.10) {
        // Shot 3: track Spider-Man's leap right toward Empire State spire
        const u3 = (T - 2.80) / 1.30;
        focusX = lerp(460, 1010, easeOutCubic(u3 * 0.94));
      } else if (T < 5.75) {
        // Shot 4: track Spider-Man swinging across parallax canyon
        const u4 = (T - 4.10) / 1.65;
        focusX = lerp(760, 1120, easeInOutSine(u4));
      } else if (T < 6.38) {
        // Shot 5: straight down the monumental 3D avenue
        focusX = 960;
      } else {
        // Finale: center richly on the Empire State Building & moon behind portrait HUD
        focusX = 1152;
      }
    }

    ctx.save();
    applyFrameCamera(focusX);

    ctx.fillStyle = baseBgGrad;
    ctx.fillRect(visX0 - 4, visY0 - 4, visW + 8, visH + 8);

    bctx.clearRect(visX0 - 4, visY0 - 4, visW + 8, visH + 8);
    bctx.save();

    drawDustMotes(animT, T > 6.40 ? 0.75 : 0.85);

    if (T < 6.32) {
      const fA = 0.22 * smoothstep(0.0, 0.7, T);
      strokeBoth(
        (c) => {
          c.moveTo(visX0 + 42, visY0 + 72); c.lineTo(visX0 + 42, visY0 + 42); c.lineTo(visX0 + 72, visY0 + 42);
          c.moveTo(visX1 - 72, visY0 + 42); c.lineTo(visX1 - 42, visY0 + 42); c.lineTo(visX1 - 42, visY0 + 72);
          c.moveTo(visX0 + 42, visY1 - 72); c.lineTo(visX0 + 42, visY1 - 42); c.lineTo(visX0 + 72, visY1 - 42);
          c.moveTo(visX1 - 72, visY1 - 42); c.lineTo(visX1 - 42, visY1 - 42); c.lineTo(visX1 - 42, visY1 - 72);
        },
        CONFIG.colors.cityCyanBright, 1.5, fA, 0.35
      );
      if (T < 2.8) {
        strokeBoth(
          (c) => {
            c.moveTo(visX1 - 220, visY0 + 46); c.lineTo(visX1 - 56, visY0 + 46);
            c.moveTo(visX1 - 140, visY0 + 62); c.lineTo(visX1 - 56, visY0 + 62);
            c.moveTo(visX1 - 108, visY0 + 76); c.lineTo(visX1 - 56, visY0 + 76);
            c.moveTo(visX1 - 56, visY0 + 46); c.lineTo(visX1 - 56, visY0 + 175);
          },
          CONFIG.colors.redDim, 1.8, 0.65 * smoothstep(0.3, 1.0, T), 0.45
        );
      }
    }

    // -----------------------------------------------------------------------
    // SHOTS 1 & 2 (0.00 – 2.80s): Skyline Draw-On, Crouch, Eye Scan & Lock
    // -----------------------------------------------------------------------
    if (T < 2.8) {
      const zoom = lerp(1.0, 1.065, easeInOutSine(invLerp(0, 1.4, T))) + lerp(0, 0.075, easeInOutSine(invLerp(1.4, 2.8, T)));
      const panX = lerp(0, -30, easeInOutSine(T / 2.8));
      const panY = lerp(0, -15, easeInOutSine(T / 2.8));
      const shakeAmt = Math.max(0, 1 - Math.abs(T - 2.30) / 0.14) * 3.8;
      const sx = Math.sin(T * 120) * shakeAmt;
      const sy = Math.cos(T * 95) * shakeAmt;

      const camApply = (g) => {
        g.translate(1060 + sx, 520 + sy);
        g.scale(zoom, zoom);
        g.translate(-1060 + panX, -520 + panY);
      };
      ctx.save(); bctx.save();
      camApply(ctx); camApply(bctx);

      const cityDrawP = easeOutCubic(invLerp(0.0, 1.30, T));
      drawNightSkyAtmosphere(T, 1180, 520, smoothstep(0.0, 0.5, T), 'skyline', panX, panY, cityDrawP);

      const beamActive = T >= 1.40 && T <= 2.78;
      const sweepT = easeInOutCubic(invLerp(1.42, 2.15, T));
      const beamScanX = beamActive ? lerp(960, targetTower.x, sweepT) : null;
      const beamAlpha = beamActive ? smoothstep(1.40, 1.56, T) * (1 - smoothstep(2.48, 2.76, T)) : 0;
      const lockPulse = smoothstep(2.18, 2.30, T) * (1 - smoothstep(2.50, 2.80, T));

      drawSkyline(cityDrawP, 1.0, panX * 0.4, panY * 0.4, beamScanX, beamAlpha, lockPulse, T);

      const heroAlpha = smoothstep(0.06, 0.34, T);
      drawBrickLedge(easeOutCubic(invLerp(0.02, 0.88, T)), 1.0, -panX * 0.55, -panY * 0.55, heroAlpha);

      const cw = 510;
      const dropIn = easeOutCubic(invLerp(0.05, 0.34, T));
      const dropY = -38 * (1 - dropIn);
      const landSettle = Math.sin(clamp((T - 0.25) / 0.38, 0, 1) * Math.PI);
      const sweepEase = easeInOutCubic(invLerp(1.40, 2.15, T));
      const scanActive = smoothstep(1.32, 1.50, T) * (1 - smoothstep(2.36, 2.58, T));
      const lockSnap = Math.sin(clamp((T - 2.22) / 0.16, 0, 1) * Math.PI) * 0.045;
      const coil = easeInOutCubic(invLerp(2.38, 2.72, T));
      const springPop = easeInCubic(invLerp(2.72, 2.80, T));

      const bodyAng = landSettle * 0.065 + Math.sin(T * 2.2) * 0.012 + lerp(-0.015, 0.035, sweepEase) * scanActive - coil * 0.11 + springPop * 0.22;
      const headRel = -landSettle * 0.05 + lerp(-0.14, 0.13, sweepEase) * scanActive - lockSnap + coil * 0.10 - springPop * 0.08;
      const bArmRel = landSettle * 0.16 + Math.sin(T * 2.2) * 0.02 - coil * 0.28 + springPop * 0.35;
      const bForeRel = landSettle * 0.18 - coil * 0.34 + springPop * 0.28;
      const hx = 245 + springPop * 34;
      const hy = 340 + dropY + coil * 14 - springPop * 26;

      const crouchPose = evalCrouchRig(hx, hy, cw, bodyAng, headRel, bArmRel, bForeRel);
      renderRigDrawList(crouchPose, { alpha: heroAlpha, bloomMul: 0.72 });

      if (T > 0.24 && T < 0.68) {
        const dp = invLerp(0.24, 0.68, T);
        const fHand = crouchPose.frontHandPt;
        for (let k = 0; k < 6; k++) {
          const dir = k % 2 === 0 ? 1 : -1;
          const dist = easeOutCubic(dp) * (16 + k * 7);
          drawSparkDot(
            fHand.x + dir * dist,
            fHand.y - Math.sin(dp * Math.PI) * (5 + k * 2),
            2.4 * (1 - dp) + 0.6,
            k % 3 === 0 ? CONFIG.colors.redCore : CONFIG.colors.cityCyanBright,
            (1 - dp) * 0.72
          );
        }
      }

      if (T >= 1.40) {
        drawVisorScanAndReticle(
          crouchPose.eyePt,
          { x: targetTower.x + panX * 0.78 * 0.4, y: TARGET_TOWER_BASE.lockY + panY * 0.78 * 0.4 },
          T
        );
      }

      ctx.restore(); bctx.restore();
    }

    // -----------------------------------------------------------------------
    // SHOT 3 (2.80 – 4.10s): Launch Off Ledge, Coral-Red Web-Line & Trails
    // -----------------------------------------------------------------------
    else if (T < 4.1) {
      const u = (T - 2.8) / 1.3;
      const camZoom = lerp(1.14, 0.94, easeOutCubic(invLerp(0, 0.65, u))) + smoothstep(0.55, 1.0, u) * 0.05;
      const camPanX = lerp(-30, -145, easeInOutCubic(u));
      const camPanY = lerp(-15, 48, easeOutCubic(u));
      const catchShake = Math.max(0, 1 - Math.abs(u - 0.37) / 0.08) * 3.6;
      const camRoll = Math.sin(u * Math.PI) * -0.028 + smoothstep(0.45, 1.0, u) * 0.035;

      ctx.save(); bctx.save();
      ctx.translate(1060 + Math.sin(T * 110) * catchShake, 520 + Math.cos(T * 92) * catchShake);
      ctx.rotate(camRoll);
      ctx.scale(camZoom, camZoom);
      ctx.translate(-1060 + camPanX, -520 + camPanY);
      bctx.translate(1060 + Math.sin(T * 110) * catchShake, 520 + Math.cos(T * 92) * catchShake);
      bctx.rotate(camRoll);
      bctx.scale(camZoom, camZoom);
      bctx.translate(-1060 + camPanX, -520 + camPanY);

      drawNightSkyAtmosphere(T, 1220, 510, 1.0, 'skyline', camPanX * 0.4, camPanY * 0.4);
      drawHorizonGrid(1.0, 0.36, 1280, 565, 620, 10, 16);
      drawSkyline(1.0, 0.96, camPanX * 0.25, camPanY * 0.25, null, 0, 0, T);

      const ledgeDrop = easeInCubic(invLerp(0.0, 0.58, u));
      drawBrickLedge(1.0, 1 - smoothstep(0.32, 0.60, u), -ledgeDrop * 760, ledgeDrop * 640, 0.6);

      if (u < 0.42) {
        const bp = u / 0.42;
        const ringR = lerp(18, 155, easeOutCubic(bp));
        strokeBoth(
          (c) => c.ellipse(585 - ledgeDrop * 260, 745 + ledgeDrop * 220, ringR, ringR * 0.28, -0.06, 0, Math.PI * 2),
          CONFIG.colors.cyan, lerp(3.0, 0.8, bp), (1 - bp) * 0.9, 0.95
        );
        for (let k = 0; k < 8; k++) {
          const ang = -Math.PI * 0.9 + k * 0.24;
          const dist = easeOutCubic(bp) * (65 + (k % 3) * 45);
          drawSparkDot(560 + Math.cos(ang) * dist - ledgeDrop * 200, 740 + Math.sin(ang) * dist * 0.7 + ledgeDrop * 200,
            3.0 * (1 - bp) + 0.8, k % 2 === 0 ? CONFIG.colors.redCore : CONFIG.colors.cityCyanBright, 1 - bp);
        }
      }

      for (let i = 0; i < 12; i++) {
        const yOff = 180 + i * 52;
        const sx = lerp(1900, 120, (u * 2.4 + i * 0.19) % 1);
        strokeBoth((c) => { c.moveTo(sx, yOff); c.lineTo(sx - 190 - (i % 3) * 80, yOff + 58); },
          i % 4 === 0 ? CONFIG.colors.red : CONFIG.colors.cityCyanBright, 1.4, 0.34, 0.55);
      }

      const tOffX = camPanX * 0.25 * 0.78;
      const tOffY = camPanY * 0.25 * 0.78;
      const anchorPt = { x: targetTower.x + 2 + tOffX, y: TARGET_TOWER_BASE.spireTopY + 18 + tOffY };

      const cur = evalShot3State(u, anchorPt);
      const prevCur = evalShot3State(Math.max(0, u - 0.02), anchorPt);
      const vel3 = { x: cur.cx - prevCur.cx, y: cur.cy - prevCur.cy };

      for (let g = 1; g <= 4; g++) {
        const gu = u - g * 0.028;
        if (gu <= 0.04) continue;
        const gp = evalShot3State(gu, anchorPt);
        renderRigDrawList(gp, { ghost: true, alpha: (1 - g / 5) * 0.44 });
      }

      drawHeroSlipstream(
        [
          { pt: cur.backHandPt, len: 125, width: 1.45, bend: -4, color: CONFIG.colors.cityCyanBright, alphaMul: 0.65 },
          { pt: cur.backFootPt, len: 155, width: 1.65, bend: 5, color: CONFIG.colors.cityCyanBright, alphaMul: 0.82 },
          { pt: cur.frontKneePt, len: 92, width: 1.25, bend: 3, color: CONFIG.colors.cyan, alphaMul: 0.55 },
        ],
        vel3, cur.speed * smoothstep(0.05, 0.22, u), T, 0.9
      );

      const webActive = u > 0.14;
      const shootP = webActive ? easeOutCubic(invLerp(0.14, 0.36, u)) : 0;
      const postImpact = invLerp(0.36, 0.56, u);
      const whip = u < 0.36 ? 7.5 : (1 - easeOutCubic(postImpact)) * 10;
      const sag = u < 0.36 ? 5 : (1 - easeOutCubic(invLerp(0.36, 0.50, u))) * 12;
      const burst = u >= 0.36 ? Math.max(0, 1 - (u - 0.36) / 0.26) : 0;
      const webAttachPt = cur.handType === 'grip' ? cur.gripPt : cur.palmPt;

      if (webActive) {
        drawWebLine(webAttachPt, anchorPt, shootP, whip, T, 1.0, burst, { sag, startW: 3.0, endW: 1.7, braidAmp: 1.45 });
      }

      renderRigDrawList(cur, { alpha: 1, bloomMul: 0.72 });

      if (webActive) {
        if (cur.handType === 'grip') {
          drawFistGripDetail(cur.pinchPt, cur.gripPt, cur.pinkyPt, anchorPt, cur.h / 465, T, 1.0, { x: -vel3.x, y: -vel3.y });
        } else {
          const emitIntensity = u < 0.36 ? 1.0 : lerp(0.95, 0.35, smoothstep(0.36, 0.42, u));
          drawWebEmitter(cur.wristPt, cur.palmPt, anchorPt, shootP, emitIntensity, T, 1.0, cur.h / 465);
        }
      }

      ctx.restore(); bctx.restore();
    }

    // -----------------------------------------------------------------------
    // SHOT 4 (4.10 – 5.75s): High-Speed Lateral Parallax Cyan Skyscraper Swing
    // -----------------------------------------------------------------------
    else if (T < 5.75) {
      const elapsed = T - 4.10;
      const u = elapsed / 1.65;
      const scrollBase = elapsed * 1240;

      // Pass approximate anchors ahead of pose for IK shoulder-to-web alignment
      const approxAnchors = [
        { x: 1130 - scrollBase * 0.82, y: 64 },
        { x: 2150 - scrollBase * 0.82, y: 60 },
      ];
      const pose = evalShot4State(u, approxAnchors);
      const prevPose = evalShot4State(Math.max(0, u - 0.02), approxAnchors);
      const vel4 = { x: pose.cx - prevPose.cx + 1240 * 0.025, y: pose.cy - prevPose.cy };

      const bank = Math.sin(u * Math.PI * 1.65) * -0.088;
      const camZoom4 = 1.0 + Math.max(0, pose.speed - 0.55) * 0.05;
      const camFollowY = -(pose.cy - 445) * 0.14;
      const catchShake4 = Math.max(0, 1 - Math.abs(u - 0.595) / 0.065) * 3.4;

      ctx.save(); bctx.save();
      ctx.translate(W * 0.5 + Math.sin(T * 108) * catchShake4, H * 0.5 + camFollowY + Math.cos(T * 94) * catchShake4);
      ctx.rotate(bank);
      ctx.scale(camZoom4, camZoom4);
      ctx.translate(-W * 0.5, -H * 0.5);
      bctx.translate(W * 0.5 + Math.sin(T * 108) * catchShake4, H * 0.5 + camFollowY + Math.cos(T * 94) * catchShake4);
      bctx.rotate(bank);
      bctx.scale(camZoom4, camZoom4);
      bctx.translate(-W * 0.5, -H * 0.5);

      drawNightSkyAtmosphere(T, 960, 520, 1.0, 'canyon', -scrollBase * 0.05, 0);
      drawHorizonGrid(1.0, 0.24, 960, 560, 690, 8, 12);
      drawParallaxBuildingLayer(canyon.far, scrollBase * 0.14, '#244696', 1.0, 0.82, 0.25, '#080E27', T);
      drawParallaxBuildingLayer(canyon.mid, scrollBase * 0.38, '#325CBA', 1.35, 0.94, 0.42, '#0A1335', T);

      ctx.save();
      const fogBot = Math.max(H + 120, visY1 + 420);
      const abyssFog = ctx.createLinearGradient(0, 680, 0, fogBot);
      abyssFog.addColorStop(0, 'rgba(8, 12, 34, 0)');
      abyssFog.addColorStop(0.38, 'rgba(68, 22, 76, 0.42)');
      abyssFog.addColorStop(0.75, 'rgba(20, 18, 56, 0.72)');
      abyssFog.addColorStop(1, 'rgba(4, 7, 22, 0.92)');
      ctx.fillStyle = abyssFog;
      ctx.fillRect(visX0 - 280, 680, visW + 560, fogBot - 680);
      ctx.restore();
      for (let tl = 0; tl < 16; tl++) {
        const ty = 840 + (tl % 6) * 34;
        const tSpd = 640 + (tl % 4) * 190;
        const spanW = visW + 480;
        const tx = visX1 + 220 - ((u * tSpd * 1.4 + tl * 240) % spanW);
        strokeBoth((c) => { c.moveTo(tx, ty); c.lineTo(tx - 24 - (tl % 3) * 14, ty); },
          tl % 2 === 0 ? CONFIG.colors.red : CONFIG.colors.cityCyanBright, 1.5, 0.35, 0.45);
      }

      for (let i = 0; i < 18; i++) {
        const ly = visY0 + 60 + (i / 18) * (visH - 120);
        const speed = 2400 + (i % 4) * 520;
        const spanW = visW + 640;
        const lx = visX1 + 260 - ((u * speed + i * 310) % spanW);
        strokeBoth((c) => { c.moveTo(lx, ly); c.lineTo(lx - 140 - (i % 3) * 110, ly); },
          i % 4 === 0 ? CONFIG.colors.red : CONFIG.colors.cityCyanBright,
          i % 4 === 0 ? 1.5 : 1.15, 0.32, 0.5);
      }

      const anchors = drawNearCanyon(scrollBase * 0.82, 1.0, T);

      for (let g = 1; g <= 4; g++) {
        const gu = u - g * 0.024;
        if (gu <= 0.01) continue;
        const gAnch = [
          { x: 1130 - gu * 1.65 * 1240 * 0.82, y: 64 },
          { x: 2150 - gu * 1.65 * 1240 * 0.82, y: 60 },
        ];
        const gp = evalShot4State(gu, gAnch);
        renderRigDrawList(gp, { ghost: true, alpha: (1 - g / 5) * (0.28 + 0.22 * gp.speed) });
      }

      drawHeroSlipstream(
        [
          { pt: pose.backHandPt, len: 132, width: 1.5, bend: -4, color: CONFIG.colors.cityCyanBright, alphaMul: 0.65 },
          { pt: pose.backFootPt, len: 168, width: 1.75, bend: 5, color: CONFIG.colors.cityCyanBright, alphaMul: 0.85 },
          { pt: pose.frontKneePt, len: 102, width: 1.3, bend: 3, color: CONFIG.colors.cyan, alphaMul: 0.58 },
        ],
        vel4, pose.speed, T, 0.92
      );

      // Web 0: held by Swing 1 fist until u=0.40, then cleanly released & whips upward
      if (anchors[0]) {
        if (u < 0.40) {
          const w0Whip = Math.max(0, 1 - u / 0.16) * 5.5;
          drawWebLine(pose.gripPt, anchors[0], 1.0, w0Whip, T, 1.0, u < 0.10 ? 0.35 : 0, {
            startW: 2.9, endW: 1.7, braidAmp: 1.4,
          });
        } else if (u < 0.55) {
          const relAnch = [{ x: 1130 - 0.40 * 1.65 * 1240 * 0.82, y: 64 }, { x: 2150 - 0.40 * 1.65 * 1240 * 0.82, y: 60 }];
          const relPose = evalShot4State(0.40, relAnch);
          const driftX = (u - 0.40) * 1.65 * 1240 * 0.82;
          drawReleasedWeb({ x: relPose.gripPt.x - driftX * 0.92, y: relPose.gripPt.y }, anchors[0], (u - 0.40) / 0.15, T, 0.95);
        }
      }

      // Web 1: shot from thwipHand (u=0.49..0.59), impacts anchors[1], then gripped into Swing 2
      const web1Active = u >= 0.49 && anchors[1];
      const web1ShootP = web1Active ? easeOutCubic(invLerp(0.49, 0.59, u)) : 0;
      const web1HandPt = pose.handType === 'grip' ? pose.gripPt : pose.palmPt;
      if (web1Active) {
        const w1Post = invLerp(0.59, 0.78, u);
        const w1Whip = u < 0.59 ? 7.0 : (1 - easeOutCubic(w1Post)) * 11;
        const w1Sag = u < 0.59 ? 4.5 : (1 - easeOutCubic(invLerp(0.59, 0.72, u))) * 10;
        const w1Burst = u >= 0.59 ? Math.max(0, 1 - (u - 0.59) / 0.24) : 0;
        drawWebLine(web1HandPt, anchors[1], web1ShootP, w1Whip, T, 1.0, w1Burst, {
          sag: w1Sag, startW: 3.0, endW: 1.7, braidAmp: 1.45, strandSeed: 2.3,
        });
      }

      // Render continuous articulated rig (zero sprite-fade ghosts!)
      renderRigDrawList(pose, { alpha: 1, bloomMul: 0.72 });

      if (u < 0.40 && anchors[0]) {
        drawFistGripDetail(pose.pinchPt, pose.gripPt, pose.pinkyPt, anchors[0], pose.h / 465, T, 1.0, { x: -1, y: 0.3 });
      }
      if (web1Active) {
        if (pose.handType === 'thwip') {
          drawWebEmitter(pose.wristPt, pose.palmPt, anchors[1], web1ShootP, 1.0, T, 1.0, pose.h / 465);
        } else {
          drawFistGripDetail(pose.pinchPt, pose.gripPt, pose.pinkyPt, anchors[1], pose.h / 465, T, 1.0, { x: -1, y: 0.28 });
        }
      }

      for (const fg of canyon.fgWipes) {
        const fx = fg.x - scrollBase * 1.48;
        if (fx + fg.w < -80 || fx > W + 80) continue;
        const bot = 1220;
        const cols = fg.cols || 7;
        const floors = fg.floors || 10;
        const fStep = (bot - fg.top) / floors;
        const cStep = fg.w / cols;

        ctx.save();
        ctx.fillStyle = 'rgba(5, 7, 18, 0.96)';
        ctx.fillRect(fx, fg.top, fg.w, bot - fg.top);
        ctx.strokeStyle = hexAlpha('#264498', 0.42);
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        for (let cc = 1; cc < cols; cc++) {
          ctx.moveTo(fx + cc * cStep, fg.top); ctx.lineTo(fx + cc * cStep, bot);
        }
        for (let ff = 1; ff < floors; ff++) {
          ctx.moveTo(fx, fg.top + ff * fStep); ctx.lineTo(fx + fg.w, fg.top + ff * fStep);
        }
        ctx.stroke();

        for (let fr = 1; fr < floors - 2; fr++) {
          const fc = (fr * 3 + 1) % Math.max(2, cols - 2);
          ctx.fillStyle = fr % 3 === 1 ? '#FF3242' : '#4BA4FF';
          ctx.globalAlpha = 0.80;
          ctx.fillRect(fx + fc * cStep + 3, fg.top + fr * fStep + 3, Math.max(4, cStep - 6), Math.max(4, Math.min(7, fStep * 0.42)));
          ctx.fillRect(fx + ((fc + 2) % Math.max(2, cols - 1)) * cStep + 3, fg.top + fr * fStep + 3, Math.max(4, cStep - 6), Math.max(4, Math.min(7, fStep * 0.42)));
        }
        ctx.restore();
        strokeBoth((c) => {
          c.moveTo(fx, bot); c.lineTo(fx, fg.top); c.lineTo(fx + fg.w, fg.top); c.lineTo(fx + fg.w, bot);
          if (fg.hvac) {
            c.moveTo(fx + fg.w * 0.55, fg.top); c.lineTo(fx + fg.w * 0.55, fg.top - 22);
            c.lineTo(fx + fg.w * 0.55 + 46, fg.top - 22); c.lineTo(fx + fg.w * 0.55 + 46, fg.top);
          }
          if (fg.antenna) {
            const ax = fx + fg.w * 0.5;
            c.moveTo(ax - 4, fg.top); c.lineTo(ax, fg.top - fg.antenna);
            c.moveTo(ax + 4, fg.top); c.lineTo(ax, fg.top - fg.antenna);
          }
          if (fg.waterTower) {
            const wx = fx + fg.w * 0.32;
            c.moveTo(wx - 12, fg.top); c.lineTo(wx - 9, fg.top - 22);
            c.moveTo(wx + 12, fg.top); c.lineTo(wx + 9, fg.top - 22);
            c.moveTo(wx - 14, fg.top - 22); c.lineTo(wx + 14, fg.top - 22);
            c.moveTo(wx - 14, fg.top - 22); c.lineTo(wx - 14, fg.top - 46);
            c.moveTo(wx + 14, fg.top - 22); c.lineTo(wx + 14, fg.top - 46);
            c.moveTo(wx - 15, fg.top - 46); c.lineTo(wx, fg.top - 58);
            c.moveTo(wx + 15, fg.top - 46); c.lineTo(wx, fg.top - 58);
          }
        }, '#2D52AC', 2.2, 0.90, 0.40, 1.2);
      }

      ctx.restore(); bctx.restore();
    }

    // -----------------------------------------------------------------------
    // SHOT 5 (5.75 – 7.00s): Rush Toward Camera -> Flash -> Title
    // -----------------------------------------------------------------------
    else {
      if (T < 6.42) {
        const u = clamp((T - 5.75) / 0.65, 0, 1);
        drawRadialTunnel(u, T);

        const h = lerp(225, 960, Math.pow(u, 1.92));
        const cx = lerp(815, 960, easeOutCubic(u)) + Math.sin(u * Math.PI * 1.25) * 58;
        const cy = lerp(375, 518, Math.pow(u, 1.42)) + Math.sin(u * Math.PI) * 38;
        const rushShake = smoothstep(0.45, 1.0, u) * 3.2;
        const rx = cx + Math.sin(T * 130) * rushShake;
        const ry = cy + Math.cos(T * 114) * rushShake;

        const rushAnglesFor = (tU) => ({
          torso: lerp(-0.24, 0.08, easeInOutSine(tU)),
          head: lerp(-0.14, 0.06, easeInOutSine(tU)),
          lArm: lerp(-0.24, 0.22, smoothstep(0.05, 0.88, tU)),
          lFore: lerp(-0.26, 0.28, smoothstep(0.05, 0.88, tU)),
          rArm: lerp(0.28, -0.14, easeOutCubic(invLerp(0.0, 0.36, tU))),
          rFore: lerp(0.38, -0.18, easeOutCubic(invLerp(0.0, 0.36, tU))),
          kickLeg: lerp(-0.18, 0.14, easeInOutSine(tU)),
          backLeg: lerp(0.24, -0.16, easeInOutSine(tU)),
        });

        for (let g = 1; g <= 3; g++) {
          const gu = u - g * 0.055;
          if (gu <= 0.02) continue;
          const gh = lerp(225, 960, Math.pow(gu, 1.92));
          const gcx = lerp(960, rx, lerp(0.80, 0.95, 1 - g / 4));
          const gcy = lerp(495, ry, lerp(0.80, 0.95, 1 - g / 4));
          const gRig = evalRushRig(gcx, gcy, gh, rushAnglesFor(gu));
          renderRigDrawList(gRig, { ghost: true, alpha: (1 - g / 4) * 0.42 });
        }

        const rushPose = evalRushRig(rx, ry, h, rushAnglesFor(u));

        drawHeroSlipstream(
          [
            { pt: rushPose.backFoot, len: 145 * (h / 550), width: 1.65, bend: 3, color: CONFIG.colors.cityCyanBright, alphaMul: 0.72, dir: { x: rushPose.backFoot.x - 960, y: rushPose.backFoot.y - 495 } },
            { pt: rushPose.kickFoot, len: 130 * (h / 550), width: 1.55, bend: -3, color: CONFIG.colors.cyan, alphaMul: 0.65, dir: { x: rushPose.kickFoot.x - 960, y: rushPose.kickFoot.y - 495 } },
          ],
          { x: rx - 960, y: ry - 495 }, 0.7 + u * 0.65, T, 0.85
        );

        const anchorL = { x: lerp(380, -40, u), y: lerp(-80, -160, u) };
        const anchorR = { x: lerp(1520, 1980, u), y: lerp(-20, -110, u) };
        const rushShootP = easeOutCubic(invLerp(0.0, 0.18, u));
        const rushScale = h / 688;
        const rushWhip = u < 0.18 ? 6.5 : (1 - easeOutCubic(invLerp(0.18, 0.42, u))) * 5.0;

        drawWebLine(rushPose.lFist, anchorL, 1.0, 1.8, T, 1.0, 0, {
          startW: 3.3 * clamp(rushScale * 0.85, 0.8, 1.45),
          endW: 1.6,
          braidAmp: 1.7 * clamp(rushScale * 0.85, 0.8, 1.45),
          strandSeed: 0.9,
        });
        drawWebLine(rushPose.rWeb, anchorR, rushShootP, rushWhip, T, 1.0, u >= 0.18 ? Math.max(0, 1 - (u - 0.18) / 0.25) * 0.6 : 0, {
          startW: 3.5 * clamp(rushScale * 0.9, 0.8, 1.55),
          endW: 1.6,
          braidAmp: 1.8 * clamp(rushScale * 0.9, 0.8, 1.55),
          strandSeed: 2.1,
        });

        renderRigDrawList(rushPose, { alpha: 1, bloomMul: 0.78 });

        drawFistGripDetail(rushPose.lPinch, rushPose.lFist, rushPose.lPinky, anchorL, rushScale, T, 1.0, { x: -0.35, y: 0.95 });
        drawWebEmitter(rushPose.rWrist, rushPose.rWeb, anchorR, rushShootP, lerp(1.0, 0.78, smoothstep(0.18, 0.65, u)), T, 1.0, h / 465);
      } else {
        drawFinalHeroFrame(T, animT);
      }
    }

    bctx.restore();
    applyOpticalBloom();

    // Cinematic light flash filling the frame (6.22 -> 6.60s)
    let flashA = 0;
    if (T > 6.22 && T < 6.62) {
      if (T < 6.36) flashA = easeInCubic(invLerp(6.22, 6.36, T));
      else if (T < 6.42) flashA = 1.0;
      else flashA = Math.pow(1 - invLerp(6.42, 6.62, T), 2.1);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const flareH = lerp(8, 280, flashA);
      const fg = ctx.createLinearGradient(visX0, 520, visX1, 520);
      fg.addColorStop(0, 'rgba(46, 197, 255, 0)');
      fg.addColorStop(0.28, hexAlpha(CONFIG.colors.cyan, 0.42 * flashA));
      fg.addColorStop(0.5, hexAlpha('#F6FDFF', 0.96 * flashA));
      fg.addColorStop(0.72, hexAlpha(CONFIG.colors.red, 0.36 * flashA));
      fg.addColorStop(1, 'rgba(255, 78, 66, 0)');
      ctx.fillStyle = fg;
      ctx.fillRect(visX0, 520 - flareH * 0.5, visW, flareH);
      ctx.restore();

      ctx.save();
      const rg = ctx.createRadialGradient(W * 0.5, H * 0.49, 40, W * 0.5, H * 0.49, Math.max(visW, visH) * 0.85);
      rg.addColorStop(0, hexAlpha('#F7FDFF', flashA));
      rg.addColorStop(0.55, hexAlpha('#C8F3FF', flashA * 0.98));
      rg.addColorStop(1, hexAlpha('#7FD4FF', flashA * 0.94));
      ctx.fillStyle = rg;
      ctx.fillRect(visX0, visY0, visW, visH);
      ctx.restore();
    }

    applyFilmPostFX(animT, flashA);
    ctx.restore();
  }

  /* -------------------------------------------------------------------------
     Playback Loop & Public Handoff API
     ------------------------------------------------------------------------- */
  let playing = true;
  let currentT = 0;
  let rawClockT = 0;
  let startWall = null;
  let pausedAt = 0;
  let completedFired = false;
  let lastRenderNow = null;
  let smoothedFps = CONFIG.targetFps;
  let lastFrameMs = 1000 / CONFIG.targetFps;

  function tick(now) {
    const minFrameMs = 1000 / CONFIG.targetFps;
    if (playing) {
      if (startWall === null) startWall = now - pausedAt * 1000;
      const shouldDraw = lastRenderNow === null || (now - lastRenderNow) >= minFrameMs * 0.85;
      if (shouldDraw) {
        if (lastRenderNow !== null) {
          const dtMs = Math.max(0.5, now - lastRenderNow);
          lastFrameMs = dtMs;
          smoothedFps = lerp(smoothedFps, 1000 / dtMs, 0.14);
        }
        lastRenderNow = now;
        rawClockT = (now - startWall) / 1000;
        currentT = rawClockT;
        if (currentT >= CONFIG.duration) {
          if (CONFIG.loop) {
            currentT %= CONFIG.duration;
            rawClockT = currentT;
            startWall = now - currentT * 1000;
            completedFired = false;
          } else {
            currentT = CONFIG.duration;
            if (!completedFired) {
              completedFired = true;
              if (typeof CONFIG.onComplete === 'function') CONFIG.onComplete();
            }
          }
        }
        renderFrame(currentT, rawClockT);
      }
    }
    requestAnimationFrame(tick);
  }

  const api = {
    config: CONFIG,
    play() {
      if (!playing) {
        pausedAt = rawClockT;
        startWall = null;
        lastRenderNow = null;
        playing = true;
      }
    },
    pause() {
      if (playing) {
        pausedAt = rawClockT;
        playing = false;
      }
    },
    replay() {
      currentT = 0;
      rawClockT = 0;
      pausedAt = 0;
      startWall = null;
      lastRenderNow = null;
      completedFired = false;
      playing = true;
    },
    seek(seconds) {
      rawClockT = Math.max(0, seconds);
      currentT = clamp(seconds, 0, CONFIG.duration);
      pausedAt = rawClockT;
      startWall = null;
      lastRenderNow = null;
      renderFrame(currentT, rawClockT);
    },
    setTitle(newTitle) { CONFIG.siteTitle = String(newTitle); renderFrame(currentT, rawClockT); },
    onComplete(fn) { CONFIG.onComplete = fn; },
    getState() {
      return {
        time: currentT,
        duration: CONFIG.duration,
        playing,
        title: CONFIG.siteTitle,
        targetFps: CONFIG.targetFps,
        fps: Math.round(smoothedFps),
        frameMs: +lastFrameMs.toFixed(2),
        viewW,
        viewH,
        dpr,
        aspect: +viewAspect.toFixed(3),
      };
    },
  };
  window.WebslingIntro = api;
  window.KestrelIntro = api;

  let resizeRaf = null;
  const handleResize = () => {
    if (resizeRaf !== null) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = null;
      resizeViewport();
      if (!playing) renderFrame(currentT, rawClockT);
    });
  };
  if (typeof window.addEventListener === 'function') {
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
  }

  loadSprites().then(() => {
    buildHeroRigs();
    if (params.has('t')) {
      const reqT = parseFloat(params.get('t'));
      if (Number.isFinite(reqT)) {
        playing = false;
        rawClockT = Math.max(0, reqT);
        currentT = clamp(reqT, 0, CONFIG.duration);
        pausedAt = rawClockT;
        renderFrame(currentT, rawClockT);
        return;
      }
    }
    requestAnimationFrame(tick);
  });
})();
