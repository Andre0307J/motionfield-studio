(() => {
  'use strict';

  const CAMERA_PRESETS = [
    { id: 'dollyIn', name: 'Dolly In', icon: '↗' },
    { id: 'pullBack', name: 'Pull Back', icon: '↙' },
    { id: 'crashZoom', name: 'Crash Zoom', icon: '◎' },
    { id: 'orbitLeft', name: 'Orbit Left', icon: '↺' },
    { id: 'orbitRight', name: 'Orbit Right', icon: '↻' },
    { id: 'panRight', name: 'Pan Right', icon: '→' },
    { id: 'panLeft', name: 'Pan Left', icon: '←' },
    { id: 'tiltUp', name: 'Tilt Up', icon: '↑' },
    { id: 'craneReveal', name: 'Crane Reveal', icon: '⤴' },
    { id: 'handheld', name: 'Handheld', icon: '≈' },
    { id: 'dutchRoll', name: 'Dutch Roll', icon: '⤾' },
    { id: 'fpvDrift', name: 'FPV Drift', icon: '✦' },
    { id: 'whipPan', name: 'Whip Pan', icon: '⇒' },
    { id: 'staticBreathe', name: 'Breathe', icon: '·' },
  ];

  const LOOK_GRADES = {
    natural: { filter: 'contrast(1.03) saturate(1.04)', tint: null },
    golden: { filter: 'contrast(1.08) saturate(1.22) sepia(0.18) brightness(1.03)', tint: 'rgba(255, 165, 64, 0.12)' },
    teal: { filter: 'contrast(1.14) saturate(1.18)', tint: 'rgba(18, 128, 148, 0.14)', dualTint: 'rgba(255, 138, 60, 0.10)' },
    neon: { filter: 'contrast(1.18) saturate(1.38) brightness(0.96)', tint: 'rgba(0, 210, 255, 0.12)', dualTint: 'rgba(255, 72, 132, 0.09)' },
    vintage: { filter: 'contrast(0.96) saturate(0.84) sepia(0.28) brightness(1.02)', tint: 'rgba(220, 185, 130, 0.14)' },
    noir: { filter: 'grayscale(1) contrast(1.32) brightness(0.96)', tint: null },
    editorial: { filter: 'contrast(1.06) saturate(0.94) brightness(1.02)', tint: 'rgba(240, 214, 186, 0.09)' },
    steel: { filter: 'contrast(1.14) saturate(0.76) brightness(0.98)', tint: 'rgba(84, 126, 168, 0.18)' },
  };

  const STYLE_BOOSTS = {
    cinematic: 'shot on 35mm anamorphic lens, natural motion blur, volumetric lighting, rich film depth',
    commercial: 'high-speed macro product cinematography, crisp studio rim light, smooth gimbal glide',
    editorial: 'fashion editorial pacing, golden rim glow, soft shallow depth of field, poised subtle movement',
    noir: 'chiaroscuro shadows, dramatic contrast, moody rain reflections, slow deliberate camera drift',
    dreamy: 'soft halation glow, floating atmosphere, gentle parallax, poetic slow-motion rhythm',
    anime: 'dynamic keyframe energy, crisp cel contrast, sweeping speed-line camera arc, vivid sky glow',
  };

  const STARTER_ASSETS = {
    tokyo: { label: 'Tokyo Rain', src: 'assets/tokyo.jpg', camera: 'dollyIn', look: 'neon', fx: { letterbox: true, grain: true, vignette: true, flare: false, rain: true, embers: false }, prompt: 'Slow dolly push-in through a rain-slicked Tokyo alley at dusk, shimmering lantern reflections, gentle steam drifting.' },
    canyon: { label: 'Canyon Highway', src: 'assets/canyon.jpg', camera: 'fpvDrift', look: 'golden', fx: { letterbox: true, grain: true, vignette: true, flare: true, rain: false, embers: true }, prompt: 'Low sweeping FPV tracking shot gliding beside a vintage silver coupe through red desert cliffs at golden hour.' },
    perfume: { label: 'Luxury Product', src: 'assets/perfume.jpg', camera: 'orbitRight', look: 'editorial', fx: { letterbox: true, grain: true, vignette: true, flare: true, rain: false, embers: true }, prompt: 'Smooth luxury studio orbit around an amber glass bottle as morning sunbeams slice through delicate mist.' },
    lagos: { label: 'Lagos Editorial', src: 'assets/lagos.jpg', camera: 'craneReveal', look: 'golden', fx: { letterbox: false, grain: true, vignette: true, flare: true, rain: false, embers: false }, prompt: 'Warm 85mm sunset portrait reveal on a Lagos rooftop, subtle breeze flowing through silk coat, calm editorial gaze.' },
  };

  const state = {
    mode: 'i2v', // i2v | t2v | cinema | assets
    model: 'instant',
    startKey: 'tokyo',
    startDataUrl: STARTER_ASSETS.tokyo.src,
    endDataUrl: null,
    style: 'cinematic',
    camera: 'dollyIn',
    look: 'neon',
    easing: 'smooth',
    intensity: 1.0,
    aspect: '16:9',
    duration: 5,
    resolution: 720,
    audioEnabled: false,
    overlayText: '',
    overlayPos: 'none',
    transition: 'crossfade',
    focalX: 0.5,
    focalY: 0.48,
    fx: { letterbox: true, grain: true, vignette: true, flare: false, rain: true, embers: false },
    shots: [],
    activeShotIdx: 0,
    assets: [],
    previewPlaying: true,
    isRendering: false,
    showingResult: false,
    currentResultBlobUrl: null,
    currentResultMeta: null,
    apiKeys: { gemini: '', fal: '' },
    serverProviders: { fal: false, gemini: false },
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  // Image cache
  const imgCache = new Map();
  function loadImage(src) {
    if (!src) return Promise.resolve(null);
    if (imgCache.has(src)) return imgCache.get(src);
    const p = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
    imgCache.set(src, p);
    return p;
  }

  // Pre-rendered grain pattern canvas for silky 30fps performance
  const grainCanvas = document.createElement('canvas');
  grainCanvas.width = 256;
  grainCanvas.height = 256;
  (function buildGrain() {
    const gctx = grainCanvas.getContext('2d');
    const imgData = gctx.createImageData(256, 256);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 28;
    }
    gctx.putImageData(imgData, 0, 0);
  })();

  // Particle seeds for rain & embers
  const RAIN = Array.from({ length: 110 }, () => ({
    x: Math.random(),
    y: Math.random(),
    speed: 0.9 + Math.random() * 0.9,
    len: 0.04 + Math.random() * 0.055,
    alpha: 0.14 + Math.random() * 0.28,
  }));

  const EMBERS = Array.from({ length: 42 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 1.1 + Math.random() * 2.8,
    vx: (Math.random() - 0.5) * 0.04,
    vy: 0.03 + Math.random() * 0.07,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.25 + Math.random() * 0.55,
  }));

  function showToast(msg, isError = false) {
    const t = $('toast');
    t.textContent = msg;
    t.style.background = isError ? '#ff5c5c' : '#f4f3ef';
    t.style.color = isError ? '#fff' : '#0a0a0c';
    t.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => { t.hidden = true; }, 3000);
  }

  function easeProgress(p, easing) {
    const t = Math.max(0, Math.min(1, p));
    if (easing === 'linear') return t;
    if (easing === 'easeIn') return t * t;
    if (easing === 'punchy') return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    // Cinema smooth (cubic in-out softened)
    return t * t * (3 - 2 * t);
  }

  function getDimensions(aspect, resHeight) {
    const h = Number(resHeight) || 720;
    let w = Math.round((h * 16) / 9);
    let outH = h;
    if (aspect === '9:16') {
      w = h;
      outH = Math.round((h * 16) / 9);
    } else if (aspect === '1:1') {
      w = h;
      outH = h;
    } else if (aspect === '4:5') {
      w = h;
      outH = Math.round((h * 5) / 4);
    }
    // Keep even numbers for video encoders
    return { width: w + (w % 2), height: outH + (outH % 2) };
  }

  function computeCameraTransform(camera, p, intensity, fx, fy) {
    const e = p;
    const k = intensity;
    let scale = 1.08;
    let tx = 0;
    let ty = 0;
    let rot = 0;

    switch (camera) {
      case 'dollyIn':
        scale = 1.04 + 0.24 * k * e;
        tx = (0.5 - fx) * 0.22 * k * e;
        ty = (0.5 - fy) * 0.22 * k * e;
        break;
      case 'pullBack':
        scale = 1.28 + 0.16 * (k - 1) - 0.22 * k * e;
        tx = (0.5 - fx) * 0.16 * k * (1 - e);
        ty = (0.5 - fy) * 0.16 * k * (1 - e);
        break;
      case 'crashZoom': {
        const ramp = e < 0.7 ? Math.pow(e / 0.7, 3) : 1;
        scale = 1.04 + 0.42 * k * ramp;
        tx = (0.5 - fx) * 0.34 * k * ramp;
        ty = (0.5 - fy) * 0.34 * k * ramp;
        break;
      }
      case 'orbitLeft':
        scale = 1.18 + 0.04 * k;
        tx = (0.065 * k) * Math.sin((e - 0.5) * Math.PI);
        ty = (0.014 * k) * Math.cos(e * Math.PI);
        rot = -0.022 * k * Math.sin(e * Math.PI);
        break;
      case 'orbitRight':
        scale = 1.18 + 0.04 * k;
        tx = (-0.065 * k) * Math.sin((e - 0.5) * Math.PI);
        ty = (0.014 * k) * Math.cos(e * Math.PI);
        rot = 0.022 * k * Math.sin(e * Math.PI);
        break;
      case 'panRight':
        scale = 1.18;
        tx = (-0.09 * k) * (e - 0.5);
        break;
      case 'panLeft':
        scale = 1.18;
        tx = (0.09 * k) * (e - 0.5);
        break;
      case 'tiltUp':
        scale = 1.18;
        ty = (0.09 * k) * (e - 0.5);
        break;
      case 'craneReveal':
        scale = 1.24 - 0.14 * k * e;
        ty = (0.08 * k) * (1 - e) - 0.02 * e;
        break;
      case 'handheld':
        scale = 1.13 + 0.04 * e;
        tx = (Math.sin(e * Math.PI * 5.2) * 0.014 + Math.cos(e * Math.PI * 8.1) * 0.008) * k;
        ty = (Math.cos(e * Math.PI * 4.4) * 0.013 + Math.sin(e * Math.PI * 6.8) * 0.007) * k;
        rot = Math.sin(e * Math.PI * 3.5) * 0.014 * k;
        break;
      case 'dutchRoll':
        scale = 1.24 + 0.08 * k * e;
        rot = (-0.075 + 0.15 * e) * k;
        break;
      case 'fpvDrift':
        scale = 1.14 + 0.20 * k * Math.sin(e * Math.PI * 0.9);
        tx = Math.sin(e * Math.PI * 1.8) * 0.055 * k;
        ty = Math.cos(e * Math.PI * 1.4) * 0.032 * k;
        rot = Math.sin(e * Math.PI * 1.8) * 0.036 * k;
        break;
      case 'whipPan': {
        const w = e < 0.28 ? e / 0.28 : e > 0.72 ? (1 - e) / 0.28 : 1;
        scale = 1.24;
        tx = (e - 0.5) * 0.22 * k;
        rot = Math.sin(e * Math.PI * 2) * 0.028 * k * w;
        break;
      }
      case 'staticBreathe':
      default:
        scale = 1.03 + 0.035 * k * Math.sin(e * Math.PI);
        break;
    }

    return { scale: Math.max(1.01, scale), tx, ty, rot };
  }

  function drawCoverImage(ctx, img, w, h, cam) {
    const imgRatio = img.width / img.height;
    const dstRatio = w / h;
    let drawW = w;
    let drawH = h;
    if (imgRatio > dstRatio) {
      drawH = h;
      drawW = h * imgRatio;
    } else {
      drawW = w;
      drawH = w / imgRatio;
    }

    ctx.save();
    ctx.translate(w / 2 + cam.tx * w, h / 2 + cam.ty * h);
    ctx.rotate(cam.rot);
    ctx.scale(cam.scale, cam.scale);
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }

  function drawProceduralIdeaBackdrop(ctx, w, h, rawT, look, promptText) {
    const palettes = {
      golden: ['#1e120a', '#8c441e', '#e59a4a'],
      teal: ['#061920', '#0e4c5c', '#df7a3b'],
      neon: ['#090818', '#0d4e66', '#d83a74'],
      vintage: ['#1e1914', '#5c4b3b', '#c6a57d'],
      noir: ['#09090b', '#27272e', '#767680'],
      editorial: ['#191412', '#5b4238', '#d7b394'],
      steel: ['#0c121a', '#263a52', '#7090ad'],
      natural: ['#0d1118', '#223044', '#6d7f94'],
    };
    const [c0, c1, c2] = palettes[look] || palettes.natural;
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, c0);
    g.addColorStop(0.55 + Math.sin(rawT * 0.7) * 0.08, c1);
    g.addColorStop(1, c2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Soft drifting cinema orbs
    for (let i = 0; i < 3; i++) {
      const ox = w * (0.28 + i * 0.24 + Math.sin(rawT * (0.35 + i * 0.14) + i) * 0.12);
      const oy = h * (0.45 + Math.cos(rawT * (0.28 + i * 0.11) + i * 2) * 0.18);
      const rg = ctx.createRadialGradient(ox, oy, 0, ox, oy, w * 0.42);
      rg.addColorStop(0, i === 1 ? 'rgba(255, 220, 165, 0.24)' : 'rgba(255, 255, 255, 0.12)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle kinetic horizon rings
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = Math.max(1, w * 0.0015);
    const radius = Math.min(w, h) * (0.32 + Math.sin(rawT * 0.5) * 0.03);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // If no custom overlay text is set in T2V, render the idea gracefully
    if (promptText && state.overlayPos === 'none') {
      const words = promptText.trim();
      if (words) {
        drawTitleOverlay(ctx, w, h, words.slice(0, 68), 'center', Math.min(1, rawT * 1.4));
      }
    }
  }

  function drawTitleOverlay(ctx, w, h, text, pos, alpha) {
    if (!text || pos === 'none') return;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    const padX = w * 0.06;
    const baseSize = Math.round(Math.min(w, h) * (pos === 'center' ? 0.068 : 0.044));
    ctx.font = `700 ${baseSize}px "Instrument Sans", -apple-system, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = Math.round(baseSize * 0.45);
    ctx.fillStyle = '#f4f3ef';

    if (pos === 'center') {
      ctx.textAlign = 'center';
      // Simple word wrap
      const words = text.split(/\s+/);
      const lines = [];
      let line = '';
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > w * 0.78 && line) {
          lines.push(line);
          line = word;
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);
      const lh = baseSize * 1.16;
      const startY = h / 2 - ((lines.length - 1) * lh) / 2;
      lines.forEach((ln, i) => ctx.fillText(ln, w / 2, startY + i * lh));
    } else if (pos === 'lower') {
      ctx.textAlign = 'left';
      const y = h * 0.80;
      ctx.fillStyle = '#d4ff3f';
      ctx.fillRect(padX, y - baseSize * 0.52, Math.max(3, Math.round(w * 0.004)), baseSize * 1.04);
      ctx.fillStyle = '#f4f3ef';
      ctx.fillText(text, padX + Math.round(w * 0.018), y);
    } else if (pos === 'corner') {
      ctx.font = `500 ${Math.round(baseSize * 0.72)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(244,243,239,0.88)';
      ctx.fillText(text.toUpperCase(), padX, h * 0.14);
    }
    ctx.restore();
  }

  function renderShotFrame(ctx, w, h, cfg, startImg, endImg, normProgress, rawTime) {
    ctx.save();
    ctx.fillStyle = '#050506';
    ctx.fillRect(0, 0, w, h);

    const look = LOOK_GRADES[cfg.look] || LOOK_GRADES.natural;
    const eased = easeProgress(normProgress, cfg.easing);
    const cam = computeCameraTransform(cfg.camera, eased, cfg.intensity, cfg.focalX, cfg.focalY);

    ctx.filter = look.filter || 'none';
    if (startImg) {
      drawCoverImage(ctx, startImg, w, h, cam);
      if (endImg) {
        const blend = Math.max(0, Math.min(1, (eased - 0.12) / 0.76));
        if (blend > 0.005) {
          ctx.globalAlpha = blend;
          drawCoverImage(ctx, endImg, w, h, cam);
          ctx.globalAlpha = 1;
        }
      }
    } else {
      drawProceduralIdeaBackdrop(ctx, w, h, rawTime, cfg.look, cfg.prompt);
    }
    ctx.filter = 'none';

    // Color grade tint
    if (look.tint) {
      ctx.fillStyle = look.tint;
      ctx.globalCompositeOperation = 'screen';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (look.dualTint) {
      const dg = ctx.createLinearGradient(0, 0, w, h);
      dg.addColorStop(0, look.dualTint);
      dg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = dg;
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    }

    const fx = cfg.fx || state.fx;

    // Anamorphic light leak flare
    if (fx.flare) {
      const fxX = w * (0.1 + 0.8 * normProgress);
      const rg = ctx.createRadialGradient(fxX, h * 0.28, 0, fxX, h * 0.28, w * 0.45);
      rg.addColorStop(0, 'rgba(255, 188, 92, 0.28)');
      rg.addColorStop(0.45, 'rgba(255, 120, 48, 0.09)');
      rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = rg;
      ctx.globalCompositeOperation = 'screen';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    }

    // Rain streaks
    if (fx.rain) {
      ctx.save();
      ctx.strokeStyle = 'rgba(210, 232, 255, 0.42)';
      ctx.lineWidth = Math.max(1, w * 0.0011);
      ctx.beginPath();
      for (const drop of RAIN) {
        const y = ((drop.y + rawTime * drop.speed) % 1.15) - 0.1;
        const x = ((drop.x - rawTime * 0.08 * drop.speed) % 1 + 1) % 1;
        ctx.moveTo(x * w, y * h);
        ctx.lineTo((x - 0.012) * w, (y + drop.len) * h);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Floating dust / embers
    if (fx.embers) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (const e of EMBERS) {
        const px = ((e.x + Math.sin(rawTime * 0.9 + e.phase) * 0.03 + e.vx * rawTime) % 1 + 1) % 1;
        const py = ((e.y - rawTime * e.vy) % 1 + 1) % 1;
        const pulse = 0.65 + 0.35 * Math.sin(rawTime * 3.1 + e.phase);
        ctx.fillStyle = `rgba(255, 210, 140, ${(e.alpha * pulse).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(px * w, py * h, e.r * (w / 720), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Vignette
    if (fx.vignette) {
      const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.58)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    }

    // Film grain overlay
    if (fx.grain) {
      const ox = Math.floor(Math.random() * 256);
      const oy = Math.floor(Math.random() * 256);
      const pat = ctx.createPattern(grainCanvas, 'repeat');
      if (pat) {
        ctx.save();
        ctx.translate(-ox, -oy);
        ctx.fillStyle = pat;
        ctx.fillRect(ox, oy, w, h);
        ctx.restore();
      }
    }

    // Title overlay
    if (cfg.overlayText && cfg.overlayPos !== 'none') {
      const fadeIn = Math.min(1, normProgress / 0.16);
      const fadeOut = normProgress > 0.88 ? Math.max(0, (1 - normProgress) / 0.12) : 1;
      drawTitleOverlay(ctx, w, h, cfg.overlayText, cfg.overlayPos, fadeIn * fadeOut);
    }

    // Anamorphic 2.39:1 letterbox bars
    if (fx.letterbox && w > h) {
      const targetH = w / 2.39;
      if (targetH < h) {
        const bar = Math.round((h - targetH) / 2);
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, bar);
        ctx.fillRect(0, h - bar, w, bar);
      }
    }

    ctx.restore();
  }

  function currentConfig() {
    return {
      startDataUrl: state.mode === 't2v' ? null : state.startDataUrl,
      endDataUrl: state.mode === 't2v' ? null : state.endDataUrl,
      prompt: $('prompt-input').value.trim(),
      overlayText: $('overlay-text').value.trim(),
      overlayPos: $('overlay-pos').value,
      camera: state.camera,
      look: state.look,
      easing: state.easing,
      intensity: state.intensity,
      duration: state.duration,
      focalX: state.focalX,
      focalY: state.focalY,
      fx: { ...state.fx },
    };
  }

  // Initialize default Cinema Studio shots
  function initShots() {
    state.shots = ['tokyo', 'canyon', 'perfume'].map((key) => {
      const s = STARTER_ASSETS[key];
      return {
        id: `${key}-${Math.random().toString(36).slice(2, 6)}`,
        label: s.label,
        startDataUrl: s.src,
        endDataUrl: null,
        prompt: s.prompt,
        overlayText: '',
        overlayPos: 'none',
        camera: s.camera,
        look: s.look,
        easing: 'smooth',
        intensity: 1.0,
        duration: 4,
        focalX: 0.5,
        focalY: 0.48,
        fx: { ...s.fx },
      };
    });
    renderTimeline();
  }

  function renderCameraGrid() {
    const grid = $('camera-grid');
    grid.innerHTML = '';
    CAMERA_PRESETS.forEach((cam) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cam-btn${state.camera === cam.id ? ' is-active' : ''}`;
      btn.dataset.camera = cam.id;
      btn.innerHTML = `<span class="cam-icon">${cam.icon}</span><span>${cam.name}</span>`;
      btn.addEventListener('click', () => {
        state.camera = cam.id;
        syncActiveShotFromControls();
        renderCameraGrid();
        $('camera-readout').textContent = cam.name;
      });
      grid.appendChild(btn);
    });
    const active = CAMERA_PRESETS.find((c) => c.id === state.camera);
    $('camera-readout').textContent = active ? active.name : 'Dolly In';
  }

  function renderTimeline() {
    const row = $('shots-row');
    row.innerHTML = '';
    let total = 0;
    state.shots.forEach((shot, idx) => {
      total += Number(shot.duration) || 4;
      const card = document.createElement('div');
      card.className = `shot-card${idx === state.activeShotIdx ? ' is-active' : ''}`;
      card.innerHTML = `
        <img src="${shot.startDataUrl || STARTER_ASSETS.tokyo.src}" alt="Shot ${idx + 1}" />
        <button type="button" class="shot-remove" title="Remove shot">&times;</button>
        <div class="shot-card-body">
          <span>#${idx + 1} ${CAMERA_PRESETS.find((c) => c.id === shot.camera)?.name || shot.camera}</span>
          <span class="mono">${shot.duration}s</span>
        </div>
      `;
      card.addEventListener('click', (e) => {
        if (e.target.closest('.shot-remove')) return;
        loadShotIntoControls(idx);
      });
      card.querySelector('.shot-remove').addEventListener('click', (e) => {
        e.stopPropagation();
        if (state.shots.length <= 1) {
          showToast('Keep at least one shot in Cinema Studio.');
          return;
        }
        state.shots.splice(idx, 1);
        state.activeShotIdx = Math.min(state.activeShotIdx, state.shots.length - 1);
        loadShotIntoControls(state.activeShotIdx);
        renderTimeline();
      });
      row.appendChild(card);
    });
    $('timeline-duration').textContent = `${total}s total · ${state.shots.length} shots`;
    updateGenerateMeta();
  }

  function syncActiveShotFromControls() {
    if (state.mode !== 'cinema') return;
    const s = state.shots[state.activeShotIdx];
    if (!s) return;
    Object.assign(s, currentConfig());
    renderTimeline();
  }

  function loadShotIntoControls(idx) {
    const s = state.shots[idx];
    if (!s) return;
    state.activeShotIdx = idx;
    state.startDataUrl = s.startDataUrl;
    state.endDataUrl = s.endDataUrl;
    state.camera = s.camera;
    state.look = s.look;
    state.easing = s.easing;
    state.intensity = s.intensity;
    state.duration = s.duration;
    state.focalX = s.focalX;
    state.focalY = s.focalY;
    state.fx = { ...s.fx };
    $('prompt-input').value = s.prompt || '';
    $('overlay-text').value = s.overlayText || '';
    $('overlay-pos').value = s.overlayPos || 'none';
    $('look-select').value = s.look;
    $('easing-select').value = s.easing;
    $('intensity-slider').value = String(s.intensity);
    $('intensity-val').textContent = `${s.intensity.toFixed(1)}×`;
    $('duration-select').value = String(s.duration);
    syncFramePreviews();
    syncFxButtons();
    renderCameraGrid();
    updateReticle();
    renderTimeline();
  }

  function syncFramePreviews() {
    const startImg = $('start-preview-img');
    const startEmpty = $('start-empty');
    if (state.startDataUrl) {
      startImg.src = state.startDataUrl;
      startImg.hidden = false;
      startEmpty.hidden = true;
    } else {
      startImg.hidden = true;
      startEmpty.hidden = false;
    }

    const endImg = $('end-preview-img');
    const endEmpty = $('end-empty');
    const endOverlay = $('end-overlay');
    const clearEnd = $('clear-end-btn');
    if (state.endDataUrl) {
      endImg.src = state.endDataUrl;
      endImg.hidden = false;
      endEmpty.hidden = true;
      endOverlay.hidden = false;
      clearEnd.hidden = false;
    } else {
      endImg.hidden = true;
      endEmpty.hidden = false;
      endOverlay.hidden = true;
      clearEnd.hidden = true;
    }

    document.querySelectorAll('.starter-thumb').forEach((btn) => {
      const key = btn.dataset.starter;
      const preset = STARTER_ASSETS[key];
      btn.classList.toggle('is-active', Boolean(preset && preset.src === state.startDataUrl));
    });
  }

  function syncFxButtons() {
    document.querySelectorAll('#fx-grid .fx-pill').forEach((btn) => {
      btn.classList.toggle('is-active', Boolean(state.fx[btn.dataset.fx]));
    });
  }

  function updateReticle() {
    const r = $('focal-reticle');
    r.style.left = `${(state.focalX * 100).toFixed(1)}%`;
    r.style.top = `${(state.focalY * 100).toFixed(1)}%`;
    r.hidden = state.showingResult || state.mode === 't2v';
  }

  function updateMonitorAspect() {
    const frame = $('monitor-frame');
    const canvas = $('preview-canvas');
    const { width, height } = getDimensions(state.aspect, state.resolution);
    const ratioCss = state.aspect.replace(':', ' / ');
    frame.style.aspectRatio = ratioCss;
    canvas.width = Math.min(960, width);
    canvas.height = Math.round((canvas.width * height) / width);
    $('stage-spec').textContent = `${state.aspect} · ${width}×${height} · 30fps`;
    updateGenerateMeta();
  }

  function updateGenerateMeta() {
    const dur = state.mode === 'cinema'
      ? state.shots.reduce((a, b) => a + (Number(b.duration) || 4), 0)
      : state.duration;
    $('gen-meta').textContent = state.model === 'instant'
      ? `${dur}s · ${state.resolution}p`
      : `Cloud API`;
    const badge = $('model-badge');
    if (state.model === 'instant') {
      badge.textContent = 'Ready · Local';
      badge.classList.remove('warn');
    } else {
      const hasKey = state.model === 'veo-3'
        ? Boolean(state.apiKeys.gemini || state.serverProviders.gemini)
        : Boolean(state.apiKeys.fal || state.serverProviders.fal);
      badge.textContent = hasKey ? 'API Ready' : 'Needs Key';
      badge.classList.toggle('warn', !hasKey);
    }
  }

  function switchMode(mode) {
    state.mode = mode;
    document.querySelectorAll('.mode-tab').forEach((tab) => {
      const active = tab.dataset.mode === mode;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });

    if (mode === 'assets') {
      $('studio-view').hidden = true;
      $('assets-view').hidden = false;
      renderAssets();
      return;
    }

    $('studio-view').hidden = false;
    $('assets-view').hidden = true;
    $('section-frames').hidden = mode === 't2v';
    $('section-cinema-controls').hidden = mode !== 'cinema';
    $('timeline-strip').hidden = mode !== 'cinema';
    if (mode === 'cinema' && state.shots.length) {
      loadShotIntoControls(state.activeShotIdx);
    }
    if (mode === 't2v' && !$('overlay-text').value.trim()) {
      $('overlay-pos').value = 'center';
    }
    showLivePreview();
    updateReticle();
    updateGenerateMeta();
  }

  function showLivePreview() {
    state.showingResult = false;
    $('result-video').hidden = true;
    $('result-video').pause();
    $('preview-canvas').hidden = false;
    $('result-bar').hidden = true;
    $('btn-back-live').hidden = true;
    $('btn-toggle-preview').hidden = false;
    $('stage-title').textContent = 'Live Camera Preview';
    updateReticle();
  }

  function showResultVideo(url, title, meta, filename) {
    state.showingResult = true;
    state.currentResultBlobUrl = url;
    state.currentResultMeta = { title, meta, filename };
    const vid = $('result-video');
    vid.src = url;
    vid.hidden = false;
    $('preview-canvas').hidden = true;
    $('btn-back-live').hidden = false;
    $('btn-toggle-preview').hidden = true;
    $('result-bar').hidden = false;
    $('result-title').textContent = title;
    $('result-meta').textContent = meta;
    const dl = $('btn-download');
    dl.href = url;
    dl.download = filename;
    $('stage-title').textContent = 'Generated Video';
    updateReticle();
    vid.play().catch(() => {});
  }

  function renderAssets() {
    const grid = $('assets-grid');
    const empty = $('assets-empty');
    $('assets-count').textContent = String(state.assets.length);
    if (!state.assets.length) {
      grid.innerHTML = '';
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    grid.innerHTML = '';
    state.assets.forEach((asset) => {
      const card = document.createElement('div');
      card.className = 'asset-card';
      card.innerHTML = `
        <video src="${asset.url}" controls loop playsinline muted></video>
        <div class="asset-body">
          <div class="asset-title">${escapeHtml(asset.title)}</div>
          <div class="asset-meta mono">${escapeHtml(asset.meta)}</div>
          <div class="asset-actions">
            <a class="primary-link" href="${asset.url}" download="${asset.filename}">Download</a>
            <button type="button" class="ghost-btn" data-del="${asset.id}">Remove</button>
          </div>
        </div>
      `;
      card.querySelector('[data-del]').addEventListener('click', () => {
        state.assets = state.assets.filter((a) => a.id !== asset.id);
        renderAssets();
      });
      grid.appendChild(card);
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Real-time preview loop
  let loopStart = performance.now();
  let lastDraw = 0;
  async function tick(now) {
    requestAnimationFrame(tick);
    if (state.isRendering || state.showingResult || state.mode === 'assets' || !state.previewPlaying) return;
    if (now - lastDraw < 32) return; // cap preview at ~30fps
    lastDraw = now;

    const canvas = $('preview-canvas');
    const ctx = canvas.getContext('2d');
    const cfg = currentConfig();
    const durMs = Math.max(2000, cfg.duration * 1000);
    const elapsed = (now - loopStart) / 1000;
    const norm = ((now - loopStart) % durMs) / durMs;
    const [startImg, endImg] = await Promise.all([
      loadImage(cfg.startDataUrl),
      loadImage(cfg.endDataUrl),
    ]);
    renderShotFrame(ctx, canvas.width, canvas.height, cfg, startImg, endImg, norm, elapsed);
  }

  // Web Audio ambient soundtrack generator
  function createAmbientTrack(durationSec, look) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      const ac = new AudioCtx();
      const dest = ac.createMediaStreamDestination();
      const master = ac.createGain();
      master.gain.setValueAtTime(0.001, ac.currentTime);
      master.gain.linearRampToValueAtTime(0.18, ac.currentTime + 0.6);
      master.gain.linearRampToValueAtTime(0.001, ac.currentTime + durationSec);
      master.connect(dest);

      const roots = { neon: 110, golden: 130.8, noir: 98, teal: 123.5, vintage: 146.8, editorial: 138.6, steel: 103.8, natural: 128 };
      const base = roots[look] || 110;
      const oscs = [base, base * 1.5, base * 2.0].map((freq, idx) => {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = idx === 1 ? 'triangle' : 'sine';
        osc.frequency.value = freq;
        g.gain.value = idx === 0 ? 0.38 : 0.16;
        osc.connect(g);
        g.connect(master);
        osc.start();
        osc.stop(ac.currentTime + durationSec + 0.2);
        return osc;
      });
      return {
        stream: dest.stream,
        cleanup: () => {
          oscs.forEach((o) => { try { o.stop(); } catch {} });
          ac.close().catch(() => {});
        },
      };
    } catch {
      return null;
    }
  }

  function pickRecorderMime() {
    const candidates = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    for (const m of candidates) {
      if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m;
    }
    return '';
  }

  async function renderLocalVideo() {
    if (!window.MediaRecorder) {
      showToast('This browser does not support video recording export.', true);
      return;
    }

    const shots = state.mode === 'cinema'
      ? state.shots.map((s) => ({ ...s, fx: { ...s.fx } }))
      : [currentConfig()];

    const totalSec = shots.reduce((sum, s) => sum + Math.max(1, Number(s.duration) || 5), 0);
    const { width, height } = getDimensions(state.aspect, state.resolution);
    const fps = 30;
    const totalFrames = Math.round(totalSec * fps);

    // Preload all images before recording starts
    const loaded = await Promise.all(shots.map(async (s) => ({
      cfg: s,
      startImg: await loadImage(s.startDataUrl),
      endImg: await loadImage(s.endDataUrl),
    })));

    const off = document.createElement('canvas');
    off.width = width;
    off.height = height;
    const octx = off.getContext('2d');

    // Scratch buffer for crossfade / whip transitions
    const scratch = document.createElement('canvas');
    scratch.width = width;
    scratch.height = height;
    const sctx = scratch.getContext('2d');

    const canvasStream = off.captureStream(fps);
    const audio = state.audioEnabled ? createAmbientTrack(totalSec, shots[0].look) : null;
    const combinedTracks = [...canvasStream.getVideoTracks()];
    if (audio) combinedTracks.push(...audio.stream.getAudioTracks());
    const finalStream = new MediaStream(combinedTracks);

    const mimeType = pickRecorderMime();
    const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
    const options = { videoBitsPerSecond: state.resolution >= 1080 ? 6_000_000 : 3_200_000 };
    if (mimeType) options.mimeType = mimeType;

    const recorder = new MediaRecorder(finalStream, options);
    const chunks = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
    });

    state.isRendering = true;
    $('btn-generate').disabled = true;
    $('render-overlay').hidden = false;
    $('render-label').textContent = state.mode === 'cinema' ? 'Rendering sequence...' : 'Rendering video...';
    $('render-sub').textContent = `Encoding ${width}×${height} ${ext.toUpperCase()} directly in your browser`;
    $('progress-fill').style.width = '0%';
    $('render-pct').textContent = '0%';

    recorder.start();
    const transSec = 0.55;
    const startWall = performance.now();

    // Compute cumulative shot timings
    let cursor = 0;
    const timeline = loaded.map((item) => {
      const dur = Math.max(1, Number(item.cfg.duration) || 5);
      const entry = { ...item, start: cursor, end: cursor + dur, dur };
      cursor += dur;
      return entry;
    });

    for (let f = 0; f < totalFrames; f++) {
      const t = f / fps;
      let curIdx = timeline.findIndex((s) => t >= s.start && t < s.end);
      if (curIdx === -1) curIdx = timeline.length - 1;
      const cur = timeline[curIdx];
      const localP = (t - cur.start) / cur.dur;

      renderShotFrame(octx, width, height, cur.cfg, cur.startImg, cur.endImg, localP, t);

      // Apply transitions between shots in Cinema Studio
      if (timeline.length > 1 && curIdx < timeline.length - 1) {
        const rem = cur.end - t;
        if (rem < transSec) {
          const tp = 1 - rem / transSec;
          const next = timeline[curIdx + 1];
          if (state.transition === 'black') {
            octx.fillStyle = `rgba(0,0,0,${Math.min(1, tp * 1.2).toFixed(3)})`;
            octx.fillRect(0, 0, width, height);
          } else if (state.transition === 'crossfade') {
            renderShotFrame(sctx, width, height, next.cfg, next.startImg, next.endImg, 0, t);
            octx.save();
            octx.globalAlpha = tp;
            octx.drawImage(scratch, 0, 0);
            octx.restore();
          } else if (state.transition === 'whip') {
            renderShotFrame(sctx, width, height, next.cfg, next.startImg, next.endImg, 0, t);
            const offset = Math.round(width * tp);
            octx.drawImage(scratch, width - offset, 0);
          }
        }
      }

      const pct = Math.min(99, Math.round(((f + 1) / totalFrames) * 100));
      $('progress-fill').style.width = `${pct}%`;
      $('render-pct').textContent = `${pct}%`;

      // Pace to wall clock for accurate MediaRecorder frame timestamps
      const targetMs = ((f + 1) / fps) * 1000;
      const delay = targetMs - (performance.now() - startWall);
      if (delay > 1) {
        await new Promise((r) => setTimeout(r, delay));
      } else if (f % 3 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    recorder.stop();
    const blob = await donePromise;
    if (audio) audio.cleanup();

    $('progress-fill').style.width = '100%';
    $('render-pct').textContent = '100%';
    $('render-overlay').hidden = true;
    $('btn-generate').disabled = false;
    state.isRendering = false;

    const url = URL.createObjectURL(blob);
    const camName = CAMERA_PRESETS.find((c) => c.id === state.camera)?.name || state.camera;
    const title = state.mode === 'cinema'
      ? `Cinema Sequence (${shots.length} shots)`
      : state.mode === 't2v'
        ? (state.overlayText || $('prompt-input').value.trim() || 'Idea Video').slice(0, 38)
        : `${camName} · ${state.look}`;
    const sizeMb = (blob.size / (1024 * 1024)).toFixed(2);
    const meta = `${ext.toUpperCase()} · ${totalSec.toFixed(1)}s · ${width}×${height} · ${sizeMb} MB`;
    const filename = `motionfield-${Date.now()}.${ext}`;

    state.assets.unshift({ id: String(Date.now()), url, title, meta, filename });
    $('assets-count').textContent = String(state.assets.length);
    showResultVideo(url, title, meta, filename);
    showToast('Video rendered and ready to download!');
  }

  async function generateViaApi() {
    const isGemini = state.model === 'veo-3';
    const hasKey = isGemini
      ? Boolean(state.apiKeys.gemini || state.serverProviders.gemini)
      : Boolean(state.apiKeys.fal || state.serverProviders.fal);

    if (!hasKey) {
      $('api-modal').hidden = false;
      showToast('Add an API key for this cloud model, or switch to MotionField Engine.', true);
      return;
    }

    state.isRendering = true;
    $('btn-generate').disabled = true;
    $('render-overlay').hidden = false;
    $('render-label').textContent = `Sending to ${state.model}...`;
    $('render-sub').textContent = 'Calling provider proxy via server.mjs';
    $('progress-fill').style.width = '18%';
    $('render-pct').textContent = '18%';

    try {
      const resp = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: state.model,
          prompt: $('prompt-input').value.trim(),
          imageDataUrl: state.mode === 't2v' ? null : state.startDataUrl,
          aspectRatio: state.aspect,
          duration: state.duration,
          apiKeys: state.apiKeys,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Provider request failed');

      let attempts = 0;
      let status = data.status;
      while (attempts < 48) {
        await new Promise((r) => setTimeout(r, 4000));
        attempts++;
        const pct = Math.min(92, 20 + attempts * 2);
        $('progress-fill').style.width = `${pct}%`;
        $('render-pct').textContent = `${pct}%`;
        $('render-label').textContent = `Generating (${status})...`;

        const sResp = await fetch('/api/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...data, apiKeys: state.apiKeys }),
        });
        const sData = await sResp.json();
        status = sData.status;
        if (sData.status === 'COMPLETED' && sData.videoUrl) {
          const title = `${state.model.toUpperCase()} Generation`;
          const meta = `AI Video · ${state.duration}s · ${state.aspect}`;
          state.assets.unshift({ id: String(Date.now()), url: sData.videoUrl, title, meta, filename: `motionfield-${state.model}.mp4` });
          $('assets-count').textContent = String(state.assets.length);
          showResultVideo(sData.videoUrl, title, meta, `motionfield-${state.model}.mp4`);
          showToast('Cloud AI video ready!');
          return;
        }
        if (sData.status === 'FAILED') {
          throw new Error(sData.error || 'Video generation failed.');
        }
      }
      throw new Error('Generation timed out. Check your provider dashboard.');
    } catch (err) {
      showToast(err.message || 'API generation error', true);
    } finally {
      $('render-overlay').hidden = true;
      $('btn-generate').disabled = false;
      state.isRendering = false;
    }
  }

  function handleFileUpload(file, target) {
    if (!file || !file.type.startsWith('image/')) {
      showToast('Please choose an image file (JPG, PNG, or WebP).', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (target === 'start') {
        state.startDataUrl = reader.result;
        document.querySelectorAll('.starter-thumb').forEach((b) => b.classList.remove('is-active'));
      } else {
        state.endDataUrl = reader.result;
      }
      syncFramePreviews();
      syncActiveShotFromControls();
      showLivePreview();
      showToast(target === 'start' ? 'Start frame loaded.' : 'End frame morph target added.');
    };
    reader.readAsDataURL(file);
  }

  function bindEvents() {
    // Mode tabs
    document.querySelectorAll('.mode-tab').forEach((tab) => {
      tab.addEventListener('click', () => switchMode(tab.dataset.mode));
    });
    $('btn-back-studio').addEventListener('click', () => switchMode('i2v'));
    $('btn-empty-start').addEventListener('click', () => switchMode('i2v'));

    // Model selector
    $('model-select').addEventListener('change', (e) => {
      state.model = e.target.value;
      updateGenerateMeta();
    });

    // Frame uploads
    $('start-slot').addEventListener('click', () => $('start-file-input').click());
    $('start-file-input').addEventListener('change', (e) => handleFileUpload(e.target.files[0], 'start'));
    $('end-slot').addEventListener('click', (e) => {
      if (e.target.closest('#clear-end-btn')) return;
      $('end-file-input').click();
    });
    $('end-file-input').addEventListener('change', (e) => handleFileUpload(e.target.files[0], 'end'));
    $('clear-end-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      state.endDataUrl = null;
      $('end-file-input').value = '';
      syncFramePreviews();
      syncActiveShotFromControls();
    });

    // Drag & drop on start frame
    ['dragover', 'drop'].forEach((evName) => {
      $('start-slot').addEventListener(evName, (e) => {
        e.preventDefault();
        if (evName === 'drop' && e.dataTransfer.files[0]) {
          handleFileUpload(e.dataTransfer.files[0], 'start');
        }
      });
    });

    // Starter scenes
    document.querySelectorAll('.starter-thumb').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.starter;
        const preset = STARTER_ASSETS[key];
        if (!preset) return;
        document.querySelectorAll('.starter-thumb').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        state.startDataUrl = preset.src;
        state.camera = preset.camera;
        state.look = preset.look;
        state.fx = { ...preset.fx };
        $('look-select').value = preset.look;
        $('prompt-input').value = preset.prompt;
        syncFramePreviews();
        syncFxButtons();
        renderCameraGrid();
        syncActiveShotFromControls();
        showLivePreview();
      });
    });

    // Prompt enhance & style chips
    $('btn-enhance').addEventListener('click', () => {
      const current = $('prompt-input').value.trim();
      const camName = CAMERA_PRESETS.find((c) => c.id === state.camera)?.name || 'dolly';
      const boost = STYLE_BOOSTS[state.style] || STYLE_BOOSTS.cinematic;
      $('prompt-input').value = current
        ? `${current}. Camera: ${camName.toLowerCase()}, ${boost}.`
        : `${camName} cinema shot, ${boost}.`;
      syncActiveShotFromControls();
      showToast('Prompt enhanced with camera direction.');
    });

    document.querySelectorAll('#style-chips .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('#style-chips .chip').forEach((c) => c.classList.remove('is-active'));
        chip.classList.add('is-active');
        state.style = chip.dataset.style;
      });
    });

    // Controls
    $('intensity-slider').addEventListener('input', (e) => {
      state.intensity = Number(e.target.value);
      $('intensity-val').textContent = `${state.intensity.toFixed(1)}×`;
      syncActiveShotFromControls();
    });
    $('easing-select').addEventListener('change', (e) => { state.easing = e.target.value; syncActiveShotFromControls(); });
    $('look-select').addEventListener('change', (e) => { state.look = e.target.value; syncActiveShotFromControls(); });
    $('aspect-select').addEventListener('change', (e) => { state.aspect = e.target.value; updateMonitorAspect(); });
    $('duration-select').addEventListener('change', (e) => { state.duration = Number(e.target.value); syncActiveShotFromControls(); updateGenerateMeta(); });
    $('res-select').addEventListener('change', (e) => { state.resolution = Number(e.target.value); updateMonitorAspect(); });
    $('audio-toggle').addEventListener('change', (e) => { state.audioEnabled = e.target.checked; });
    $('transition-select').addEventListener('change', (e) => { state.transition = e.target.value; });
    $('overlay-text').addEventListener('input', () => syncActiveShotFromControls());
    $('overlay-pos').addEventListener('change', () => syncActiveShotFromControls());
    $('prompt-input').addEventListener('input', () => syncActiveShotFromControls());

    // FX toggles
    document.querySelectorAll('#fx-grid .fx-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.fx;
        state.fx[k] = !state.fx[k];
        btn.classList.toggle('is-active', state.fx[k]);
        syncActiveShotFromControls();
      });
    });
    $('btn-reset-fx').addEventListener('click', () => {
      state.fx = { letterbox: false, grain: false, vignette: false, flare: false, rain: false, embers: false };
      syncFxButtons();
      syncActiveShotFromControls();
    });

    // Cinema Studio add shot
    $('btn-add-shot').addEventListener('click', () => {
      if (state.shots.length >= 6) {
        showToast('Cinema Studio supports up to 6 shots per sequence.');
        return;
      }
      const copy = { ...currentConfig(), id: `shot-${Date.now()}`, duration: 4 };
      state.shots.push(copy);
      state.activeShotIdx = state.shots.length - 1;
      renderTimeline();
      showToast('New shot added to sequence.');
    });

    // Click focal point on monitor
    $('monitor-frame').addEventListener('click', (e) => {
      if (state.showingResult || state.isRendering) return;
      const rect = e.currentTarget.getBoundingClientRect();
      state.focalX = Math.max(0.08, Math.min(0.92, (e.clientX - rect.left) / rect.width));
      state.focalY = Math.max(0.08, Math.min(0.92, (e.clientY - rect.top) / rect.height));
      updateReticle();
      syncActiveShotFromControls();
    });

    // Preview buttons
    $('btn-toggle-preview').addEventListener('click', () => {
      state.previewPlaying = !state.previewPlaying;
      $('btn-toggle-preview').textContent = state.previewPlaying ? 'Pause' : 'Play';
    });
    $('btn-back-live').addEventListener('click', showLivePreview);
    $('btn-snapshot').addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = $('preview-canvas').toDataURL('image/png');
      a.download = `motionfield-frame-${Date.now()}.png`;
      a.click();
      showToast('Frame snapshot saved.');
    });
    $('btn-save-asset').addEventListener('click', () => {
      showToast('Already saved in your Assets tab.');
      switchMode('assets');
    });

    // Generate button
    $('btn-generate').addEventListener('click', () => {
      if (state.isRendering) return;
      if (state.model === 'instant') {
        renderLocalVideo();
      } else {
        generateViaApi();
      }
    });

    // API Modal
    $('btn-api-modal').addEventListener('click', () => { $('api-modal').hidden = false; });
    $('btn-close-modal').addEventListener('click', () => { $('api-modal').hidden = true; });
    $('api-modal').addEventListener('click', (e) => {
      if (e.target === $('api-modal')) $('api-modal').hidden = true;
    });
    $('btn-save-keys').addEventListener('click', () => {
      state.apiKeys.gemini = $('key-gemini').value.trim();
      state.apiKeys.fal = $('key-fal').value.trim();
      updateGenerateMeta();
      $('api-modal').hidden = true;
      showToast('API settings updated for this session.');
    });
  }

  async function checkServerHealth() {
    try {
      const res = await fetch('/api/health');
      if (!res.ok) throw new Error();
      const data = await res.json();
      state.serverProviders = data.providers || {};
      $('server-status-text').textContent = 'Proxy online · ready for keys';
      updateGenerateMeta();
    } catch {
      $('server-status-text').textContent = 'Local canvas mode (run node server.mjs for API proxy)';
    }
  }

  // Boot
  renderCameraGrid();
  $('prompt-input').value = STARTER_ASSETS.tokyo.prompt;
  $('look-select').value = state.look;
  syncFramePreviews();
  syncFxButtons();
  initShots();
  updateMonitorAspect();
  updateReticle();
  bindEvents();
  checkServerHealth();
  requestAnimationFrame(tick);
})();
