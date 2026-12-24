(() => {
  'use strict';

  // =========================================================================
  // CONSTANTS & THEME DEFINITIONS
  // =========================================================================
  const R_HAIR  = 1;
  const R_FACE  = 2;
  const R_EYE_L = 3;
  const R_EYE_R = 4;
  const R_BINDI = 5;
  const R_HAND  = 6;
  const R_BODY  = 7;

  const FALL_GLYPHS = ['.', ':', ',', ';', '-', '~', '+', '*', '!', '?'];
  const LID_SKIN_RAMP = [4, 6, 7, 8, 9, 12, 13, 14, 15];
  const CHAR_ASPECT = 1.55; // visual height/width ratio for monospace characters
  const MAX_TOTAL_CELLS = 24000;

  const PHASE1_END = 5.0; // 0-5s: top-to-bottom materialization
  const REVEAL_END = 7.0; // 5-7s: full portrait hold
  const ZOOM_END   = 10.4; // 7-10.4s: smooth cinematic zoom

  const RAMPS = {
    classic: ' .,:;-~=+*!?#%@08&$',
    minimal: ' .:-=+*#%@',
    dense:   ' .\'"^",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$',
    blocks:  ' \u2591\u2592\u2593\u2588',
  };

  const DEFAULT_DATA = window.PORTRAIT_DATA && window.PORTRAIT_DATA.cells ? window.PORTRAIT_DATA : null;
  const DEFAULT_RAMP = DEFAULT_DATA ? DEFAULT_DATA.ramp : RAMPS.classic;

  const STORAGE_KEY = 'living_ascii_settings_v1';
  const DEFAULT_SETTINGS = {
    theme: 'silver',
    ramp: 'classic',
    detail: 180,
    brightness: 0,
    contrast: 1.0,
    threshold: 14,
    glow: 28,
    invert: false,
    zoomEnabled: true,
    motionEnabled: true,
  };

  function loadSettings() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw);
      return {
        theme: ['silver', 'original', 'matrix', 'cyber', 'amber'].includes(parsed.theme) ? parsed.theme : DEFAULT_SETTINGS.theme,
        ramp: RAMPS[parsed.ramp] ? parsed.ramp : DEFAULT_SETTINGS.ramp,
        detail: clamp(Number(parsed.detail) || DEFAULT_SETTINGS.detail, 80, 240),
        brightness: clamp(Number(parsed.brightness) || 0, -80, 80),
        contrast: clamp(Number(parsed.contrast) || 1.0, 0.5, 2.2),
        threshold: clamp(Number.isFinite(Number(parsed.threshold)) ? Number(parsed.threshold) : DEFAULT_SETTINGS.threshold, 0, 110),
        glow: clamp(Number.isFinite(Number(parsed.glow)) ? Number(parsed.glow) : DEFAULT_SETTINGS.glow, 0, 100),
        invert: Boolean(parsed.invert),
        zoomEnabled: parsed.zoomEnabled !== false,
        motionEnabled: parsed.motionEnabled !== false,
      };
    } catch (_) {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (_) {
      // Ignore storage errors (e.g. strict file:// mode)
    }
  }

  let settings = loadSettings();

  // =========================================================================
  // MATH HELPERS
  // =========================================================================
  function hash01(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function smootherstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const total = Math.floor(sec);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  function getActiveRamp() {
    return settings.ramp === 'classic' && activeMode === 'default'
      ? DEFAULT_RAMP
      : (RAMPS[settings.ramp] || RAMPS.classic);
  }

  function shapeTone(rawLum) {
    let v = (rawLum - 128) * settings.contrast + 128 + settings.brightness;
    v = clamp(v, 0, 255);
    if (settings.invert) v = 255 - v;
    return v;
  }

  // =========================================================================
  // CANVAS & PALETTE SETUP
  // =========================================================================
  const canvas = document.getElementById('wallpaper');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });

  const glowCanvas = document.createElement('canvas');
  const glowCtx = glowCanvas.getContext('2d', { alpha: true });

  const sampleCanvas = document.createElement('canvas');
  const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });

  const BUCKETS = 16;
  const PALETTES = {
    silver: [],
    matrix: [],
    cyber:  [],
    amber:  [],
  };
  const GLOW_COLORS = {
    silver:   'rgba(236, 244, 255, 0.85)',
    original: 'rgba(244, 246, 255, 0.72)',
    matrix:   'rgba(108, 255, 146, 0.88)',
    cyber:    'rgba(118, 236, 255, 0.88)',
    amber:    'rgba(255, 198, 108, 0.88)',
  };

  for (let i = 0; i < BUCKETS; i++) {
    const t = i / (BUCKETS - 1);
    const v = Math.round(32 + t * 223);
    const sr = Math.min(255, Math.round(v * (0.97 + 0.03 * t)));
    const sg = Math.min(255, Math.round(v * (0.985 + 0.015 * t)));
    const sb = Math.min(255, Math.round(v + (t > 0.65 ? (t - 0.65) * 10 : 0)));
    PALETTES.silver.push(`rgb(${sr},${sg},${sb})`);

    const mr = Math.round(t * 95);
    const mg = Math.round(48 + t * 207);
    const mb = Math.round(12 + t * 108);
    PALETTES.matrix.push(`rgb(${mr},${mg},${mb})`);

    const cr = Math.round(t * 115);
    const cg = Math.round(62 + t * 193);
    const cb = Math.round(80 + t * 175);
    PALETTES.cyber.push(`rgb(${cr},${cg},${cb})`);

    const ar = Math.round(62 + t * 193);
    const ag = Math.round(34 + t * 178);
    const ab = Math.round(t * 72);
    PALETTES.amber.push(`rgb(${ar},${ag},${ab})`);
  }

  // Precomputed 12-bit quantized RGB color strings (4-4-4 = 4096 colors) for zero-GC color video/photo
  const RGB_TABLE_SIZE = 4096;
  const RGB_STRINGS = new Array(RGB_TABLE_SIZE);
  for (let r4 = 0; r4 < 16; r4++) {
    const r = Math.round((r4 / 15) * 255);
    for (let g4 = 0; g4 < 16; g4++) {
      const g = Math.round((g4 / 15) * 255);
      for (let b4 = 0; b4 < 16; b4++) {
        const b = Math.round((b4 / 15) * 255);
        RGB_STRINGS[(r4 << 8) | (g4 << 4) | b4] = `rgb(${r},${g},${b})`;
      }
    }
  }

  // =========================================================================
  // ACTIVE SCENE STATE (supports 'default' | 'photo' | 'video')
  // =========================================================================
  let activeMode = DEFAULT_DATA ? 'default' : 'empty';
  let activeName = DEFAULT_DATA ? (DEFAULT_DATA.isCustom ? 'Custom Default Portrait' : 'Default Portrait') : 'No media loaded';
  let isCenteredFraming = DEFAULT_DATA ? Boolean(DEFAULT_DATA.isCustom) : true;
  let hasEyeTracking = DEFAULT_DATA ? !DEFAULT_DATA.isCustom : false;
  let hasRgbData = false;

  let customImage = null;
  let customObjectUrl = null;
  let videoEl = null;
  let isSeekingVideo = false;

  // Grid geometry
  let COLS = 220;
  let ROWS = 92;
  let SRC_W = 1024;
  let SRC_H = 576;
  let CELL_W = SRC_W / COLS;
  let CELL_H = SRC_H / ROWS;
  let FACE_CX = SRC_W * 0.5;
  let FACE_CY = SRC_H * 0.45;
  let EYE_MID_X = FACE_CX;
  let EYE_MID_Y = FACE_CY;

  // Static cell storage (default & custom photo modes)
  let N = 0;
  let baseX = new Float32Array(0);
  let baseY = new Float32Array(0);
  let baseIdx = new Uint8Array(0);
  let baseLum = new Uint8Array(0);
  let baseRawLum = new Uint8Array(0);
  let baseR = new Uint8Array(0);
  let baseG = new Uint8Array(0);
  let baseB = new Uint8Array(0);
  let regionArr = new Uint8Array(0);
  let hairWeight = new Float32Array(0);
  let hairStrand = new Uint8Array(0);
  let hairZone = new Uint8Array(0);
  let eyeU = new Float32Array(0);
  let eyeV = new Float32Array(0);
  let isHairEdge = new Uint8Array(0);

  let seedA = new Float32Array(0);
  let seedB = new Float32Array(0);
  let seedC = new Float32Array(0);

  let spawnTime = new Float32Array(0);
  let lockTime = new Float32Array(0);
  let fallStartY = new Float32Array(0);
  let fallDriftX = new Float32Array(0);
  let floatHold = new Float32Array(0);

  let curOffX = new Float32Array(0);
  let curOffY = new Float32Array(0);
  let curVelX = new Float32Array(0);
  let curVelY = new Float32Array(0);

  let hairEdgeIndices = [];
  let strayParticles = [];
  let introP = [];

  // Per-frame render buffers (grown dynamically only when cell count increases)
  let bufferCapacity = 0;
  let bucketChar = Array.from({ length: BUCKETS }, () => new Uint8Array(0));
  let bucketX = Array.from({ length: BUCKETS }, () => new Float32Array(0));
  let bucketY = Array.from({ length: BUCKETS }, () => new Float32Array(0));
  const bucketCnt = new Int32Array(BUCKETS);

  // Linked-list flat buffers for fast 4096-color rendering
  const rgbHead = new Int32Array(RGB_TABLE_SIZE);
  rgbHead.fill(-1);
  const rgbUsed = new Int32Array(RGB_TABLE_SIZE);
  let rgbUsedCnt = 0;
  let rgbNext = new Int32Array(0);
  let rgbChar = new Uint8Array(0);
  let rgbX = new Float32Array(0);
  let rgbY = new Float32Array(0);
  let rgbCnt = 0;

  let glowChar = new Uint8Array(0);
  let glowX = new Float32Array(0);
  let glowY = new Float32Array(0);
  let glowAlpha = new Float32Array(0);
  let glowCnt = 0;

  function ensureRenderBuffers(count) {
    if (count <= bufferCapacity) return;
    bufferCapacity = Math.max(count, 4096);
    for (let b = 0; b < BUCKETS; b++) {
      bucketChar[b] = new Uint8Array(bufferCapacity);
      bucketX[b] = new Float32Array(bufferCapacity);
      bucketY[b] = new Float32Array(bufferCapacity);
    }
    rgbNext = new Int32Array(bufferCapacity);
    rgbChar = new Uint8Array(bufferCapacity);
    rgbX = new Float32Array(bufferCapacity);
    rgbY = new Float32Array(bufferCapacity);
    glowChar = new Uint8Array(bufferCapacity);
    glowX = new Float32Array(bufferCapacity);
    glowY = new Float32Array(bufferCapacity);
    glowAlpha = new Float32Array(bufferCapacity);
  }

  function allocateCellArrays(count) {
    N = count;
    baseX = new Float32Array(N);
    baseY = new Float32Array(N);
    baseIdx = new Uint8Array(N);
    baseLum = new Uint8Array(N);
    baseRawLum = new Uint8Array(N);
    baseR = new Uint8Array(N);
    baseG = new Uint8Array(N);
    baseB = new Uint8Array(N);
    regionArr = new Uint8Array(N);
    hairWeight = new Float32Array(N);
    hairStrand = new Uint8Array(N);
    hairZone = new Uint8Array(N);
    eyeU = new Float32Array(N);
    eyeV = new Float32Array(N);
    isHairEdge = new Uint8Array(N);

    seedA = new Float32Array(N);
    seedB = new Float32Array(N);
    seedC = new Float32Array(N);

    spawnTime = new Float32Array(N);
    lockTime = new Float32Array(N);
    fallStartY = new Float32Array(N);
    fallDriftX = new Float32Array(N);
    floatHold = new Float32Array(N);

    curOffX = new Float32Array(N);
    curOffY = new Float32Array(N);
    curVelX = new Float32Array(N);
    curVelY = new Float32Array(N);

    ensureRenderBuffers(N + 256);
  }

  function buildIntroAndStrayParticles(isDefaultOriginal) {
    const startX = isDefaultOriginal ? 280 : 0;
    const spanX = isDefaultOriginal ? (SRC_W - 290) : SRC_W;
    const count = 135;
    introP = Array.from({ length: count }, (_, k) => ({
      x: startX + hash01(k * 9.1) * spanX,
      y: -hash01(k * 5.7) * 380,
      speed: 90 + hash01(k * 3.3) * 155,
      swayAmp: 3 + hash01(k * 7.9) * 8,
      swayFreq: 1.2 + hash01(k * 2.1) * 1.8,
      phase: hash01(k * 13.7) * Math.PI * 2,
      glyphFrac: 0.12 + hash01(k * 17.3) * 0.35,
      lum: 75 + Math.floor(hash01(k * 19.1) * 115),
    }));

    strayParticles = [];
    if (hairEdgeIndices.length > 0) {
      const strayCount = Math.min(54, Math.max(18, Math.floor(hairEdgeIndices.length * 0.16)));
      for (let k = 0; k < strayCount; k++) {
        const homeIdx = hairEdgeIndices[Math.floor(hash01(k * 11.7 + 3.1) * hairEdgeIndices.length)];
        strayParticles.push({
          homeIdx,
          phase: hash01(k * 6.3 + 1.9) * 14.0,
          period: 4.8 + hash01(k * 8.9) * 4.4,
          driftX: (baseX[homeIdx] < FACE_CX ? -1 : 1) * (14 + hash01(k * 4.7) * 32),
          driftY: -8 + hash01(k * 15.1) * 30,
          curlFreq: 1.4 + hash01(k * 3.9) * 1.6,
          glyphFrac: 0.12 + hash01(k * 19.3) * 0.35,
        });
      }
    }
  }

  function populateCellTimings(col, row, i) {
    const r1 = hash01(i * 1.13 + row * 7.3 + col * 3.1);
    const r2 = hash01(i * 2.71 + col * 11.9 + row * 1.7);
    const r3 = hash01(i * 4.37 + row * 5.9 + col * 13.3);
    seedA[i] = r1;
    seedB[i] = r2;
    seedC[i] = r3;

    const rowFrac = ROWS > 1 ? row / (ROWS - 1) : 0;
    const colWave = Math.sin(col * 0.075 + row * 0.04) * 0.14 + (r1 - 0.5) * 0.24;
    const targetT = 0.58 + rowFrac * 4.05 + colWave;
    const fallDur = 0.58 + r2 * 0.68;

    lockTime[i] = clamp(targetT, 0.35, PHASE1_END - 0.06);
    spawnTime[i] = Math.max(0.02, lockTime[i] - fallDur);
    fallStartY[i] = -(115 + r3 * 225 + (1 - rowFrac) * 55);
    fallDriftX[i] = (r1 - 0.5) * 56;
    floatHold[i] = r3 > 0.76 ? (0.14 + (r3 - 0.76) * 0.72) : 0;
  }

  // Load pre-baked PORTRAIT_DATA (original default OR user-exported portrait-data.js)
  function loadPortraitData(data) {
    if (!data || !data.cells) return;
    activeMode = 'default';
    activeName = data.isCustom ? 'Custom Default Portrait' : 'Default Portrait';
    isCenteredFraming = Boolean(data.isCustom);
    hasEyeTracking = !data.isCustom && Boolean(data.eyes && data.eyes.left && data.eyes.right);
    hasRgbData = false;

    COLS = data.cols;
    ROWS = data.rows;
    SRC_W = data.srcW;
    SRC_H = data.srcH;
    CELL_W = SRC_W / COLS;
    CELL_H = SRC_H / ROWS;

    FACE_CX = (data.faceCenter ? data.faceCenter[0] : 0.5) * SRC_W;
    FACE_CY = (data.faceCenter ? data.faceCenter[1] : 0.45) * SRC_H;
    if (hasEyeTracking) {
      EYE_MID_X = ((data.eyes.left.cx + data.eyes.right.cx) * 0.5) * SRC_W;
      EYE_MID_Y = ((data.eyes.left.cy + data.eyes.right.cy) * 0.5) * SRC_H;
    } else {
      EYE_MID_X = FACE_CX;
      EYE_MID_Y = FACE_CY;
    }

    const rawCells = data.cells;
    allocateCellArrays(rawCells.length);
    hairEdgeIndices = [];

    for (let i = 0; i < N; i++) {
      const cell = rawCells[i];
      const col = cell[0];
      const row = cell[1];
      const idx = cell[2];
      const lum = cell[3];
      const reg = cell[4];
      const hw  = cell[5] / 100;
      const hs  = cell[6];
      const hz  = cell[7];
      const uOrEdge = cell[8];
      const vInt    = cell[9];

      baseX[i] = (col + 0.5) * CELL_W;
      baseY[i] = (row + 0.5) * CELL_H;
      baseIdx[i] = idx;
      baseLum[i] = lum;
      baseRawLum[i] = lum;
      baseR[i] = lum;
      baseG[i] = lum;
      baseB[i] = lum;
      regionArr[i] = reg;
      hairWeight[i] = hw;
      hairStrand[i] = hs;
      hairZone[i] = hz;

      if (hasEyeTracking && (reg === R_EYE_L || reg === R_EYE_R)) {
        eyeU[i] = uOrEdge / 100;
        eyeV[i] = vInt / 100;
      } else if (reg === R_HAIR && uOrEdge === 1) {
        isHairEdge[i] = 1;
        hairEdgeIndices.push(i);
      }

      populateCellTimings(col, row, i);
    }

    buildIntroAndStrayParticles(!data.isCustom);
    camera.resize();
    updateUIState();
  }

  function computeGridDimensions(mediaW, mediaH, targetCols) {
    const safeW = Math.max(1, mediaW);
    const safeH = Math.max(1, mediaH);
    let cols = clamp(Math.round(targetCols), 60, 260);
    let rows = Math.max(20, Math.round((cols * (safeH / safeW)) / CHAR_ASPECT));

    // Cap extreme aspect ratios so total cells stay crisp at 60 FPS
    if (rows > 150) {
      const ratio = 150 / rows;
      rows = 150;
      cols = Math.max(40, Math.round(cols * ratio));
    }
    if (cols * rows > MAX_TOTAL_CELLS) {
      const s = Math.sqrt(MAX_TOTAL_CELLS / (cols * rows));
      cols = Math.max(40, Math.floor(cols * s));
      rows = Math.max(20, Math.floor(rows * s));
    }
    return { cols, rows };
  }

  // Convert an HTMLImageElement into full ASCII portrait data inside browser
  function sampleCustomPhoto(img, resetTimeline) {
    const dims = computeGridDimensions(img.naturalWidth || img.width, img.naturalHeight || img.height, settings.detail);
    COLS = dims.cols;
    ROWS = dims.rows;
    SRC_W = COLS * 10;
    SRC_H = ROWS * 10 * CHAR_ASPECT;
    CELL_W = SRC_W / COLS;
    CELL_H = SRC_H / ROWS;
    FACE_CX = SRC_W * 0.5;
    FACE_CY = SRC_H * 0.44;
    EYE_MID_X = FACE_CX;
    EYE_MID_Y = FACE_CY;
    isCenteredFraming = true;
    hasEyeTracking = false;
    hasRgbData = true;

    sampleCanvas.width = COLS;
    sampleCanvas.height = ROWS;
    sampleCtx.clearRect(0, 0, COLS, ROWS);
    // Fill black first so transparent PNGs blend cleanly against black background
    sampleCtx.fillStyle = '#000000';
    sampleCtx.fillRect(0, 0, COLS, ROWS);
    sampleCtx.drawImage(img, 0, 0, COLS, ROWS);

    const pixels = sampleCtx.getImageData(0, 0, COLS, ROWS).data;
    const total = COLS * ROWS;

    // Temporary collect only visible pixels (using base threshold)
    // Store all pixels above minimal luminance so sliders can tune live without re-drawing image
    const activeCoords = [];
    const lums = [];
    const rs = [];
    const gs = [];
    const bs = [];

    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const p = (row * COLS + col) * 4;
        const r = pixels[p];
        const g = pixels[p + 1];
        const b = pixels[p + 2];
        const a = pixels[p + 3] / 255;
        const rawLum = (0.299 * r + 0.587 * g + 0.114 * b) * a;
        if (rawLum < 4 && !settings.invert) continue;
        activeCoords.push([col, row]);
        lums.push(Math.round(rawLum));
        rs.push(Math.round(r * a));
        gs.push(Math.round(g * a));
        bs.push(Math.round(b * a));
      }
    }

    const prevElapsed = resetTimeline ? 0 : getElapsed();
    allocateCellArrays(activeCoords.length);
    hairEdgeIndices = [];

    // Find horizontal center of mass for gentle subtle edge breeze
    for (let i = 0; i < N; i++) {
      const col = activeCoords[i][0];
      const row = activeCoords[i][1];
      const nx = col / Math.max(1, COLS - 1);
      const ny = row / Math.max(1, ROWS - 1);

      baseX[i] = (col + 0.5) * CELL_W;
      baseY[i] = (row + 0.5) * CELL_H;
      baseRawLum[i] = lums[i];
      baseR[i] = rs[i];
      baseG[i] = gs[i];
      baseB[i] = bs[i];

      // Assign subtle soft motion to outer silhouette / upper region while keeping center steady
      const distCenter = Math.hypot((nx - 0.5) * 1.4, (ny - 0.44) * 1.1);
      if (distCenter > 0.52) {
        regionArr[i] = R_HAIR;
        hairWeight[i] = clamp((distCenter - 0.52) * 0.85, 0.08, 0.42);
        hairZone[i] = nx < 0.5 ? 1 : 2;
        hairStrand[i] = Math.floor(col / 8) % 10;
        if (distCenter > 0.72) {
          isHairEdge[i] = 1;
          hairEdgeIndices.push(i);
        }
      } else {
        regionArr[i] = R_BODY;
        hairWeight[i] = 0;
        hairZone[i] = 0;
        hairStrand[i] = 0;
      }

      populateCellTimings(col, row, i);
    }

    recomputePhotoTones();
    buildIntroAndStrayParticles(false);
    camera.resize();

    if (resetTimeline) {
      restartTimeline();
    } else {
      manualElapsed = null;
      startTime = performance.now() - prevElapsed * 1000;
    }

    void total;
  }

  function recomputePhotoTones() {
    if (activeMode !== 'photo') return;
    const ramp = getActiveRamp();
    const rLen = ramp.length;
    for (let i = 0; i < N; i++) {
      const shaped = shapeTone(baseRawLum[i]);
      baseLum[i] = Math.round(shaped);
      if (shaped <= settings.threshold) {
        baseIdx[i] = 0;
      } else {
        const norm = clamp((shaped - settings.threshold) / Math.max(1, 255 - settings.threshold), 0, 1);
        baseIdx[i] = clamp(1 + Math.floor(Math.pow(norm, 0.9) * (rLen - 2)), 1, rLen - 1);
      }
    }
  }

  function cleanupObjectUrl() {
    if (customObjectUrl) {
      URL.revokeObjectURL(customObjectUrl);
      customObjectUrl = null;
    }
  }

  function stopVideo() {
    if (videoEl) {
      videoEl.pause();
      videoEl.removeAttribute('src');
      videoEl.load();
    }
  }

  function loadCustomPhotoFile(file) {
    stopVideo();
    cleanupObjectUrl();
    const url = URL.createObjectURL(file);
    customObjectUrl = url;
    const img = new Image();
    img.onload = () => {
      customImage = img;
      activeMode = 'photo';
      activeName = file.name || 'Custom Photo';
      // Ensure original colors feel natural for photos when user hasn't picked a retro tint
      sampleCustomPhoto(img, true);
      updateUIState();
      showToast(`Loaded photo: ${activeName}`);
    };
    img.onerror = () => {
      cleanupObjectUrl();
      showToast('Could not load this image file.');
    };
    img.src = url;
  }

  function setupVideoElement() {
    if (videoEl) return videoEl;
    videoEl = document.createElement('video');
    videoEl.muted = true;
    videoEl.loop = true;
    videoEl.playsInline = true;
    videoEl.preload = 'auto';

    videoEl.addEventListener('loadedmetadata', () => {
      const dims = computeGridDimensions(videoEl.videoWidth || 640, videoEl.videoHeight || 360, settings.detail);
      COLS = dims.cols;
      ROWS = dims.rows;
      SRC_W = COLS * 10;
      SRC_H = ROWS * 10 * CHAR_ASPECT;
      CELL_W = SRC_W / COLS;
      CELL_H = SRC_H / ROWS;
      FACE_CX = SRC_W * 0.5;
      FACE_CY = SRC_H * 0.5;
      isCenteredFraming = true;
      hasEyeTracking = false;
      hasRgbData = true;
      sampleCanvas.width = COLS;
      sampleCanvas.height = ROWS;
      ensureRenderBuffers(COLS * ROWS + 64);
      camera.resize();
      updateVideoControlsUI();
    });

    videoEl.addEventListener('play', updateVideoControlsUI);
    videoEl.addEventListener('pause', updateVideoControlsUI);
    videoEl.addEventListener('ended', updateVideoControlsUI);
    return videoEl;
  }

  function resizeVideoGrid() {
    if (activeMode !== 'video' || !videoEl || !videoEl.videoWidth) return;
    const dims = computeGridDimensions(videoEl.videoWidth, videoEl.videoHeight, settings.detail);
    COLS = dims.cols;
    ROWS = dims.rows;
    SRC_W = COLS * 10;
    SRC_H = ROWS * 10 * CHAR_ASPECT;
    CELL_W = SRC_W / COLS;
    CELL_H = SRC_H / ROWS;
    FACE_CX = SRC_W * 0.5;
    FACE_CY = SRC_H * 0.5;
    sampleCanvas.width = COLS;
    sampleCanvas.height = ROWS;
    ensureRenderBuffers(COLS * ROWS + 64);
    camera.resize();
  }

  function loadCustomVideoFile(file) {
    cleanupObjectUrl();
    customImage = null;
    const v = setupVideoElement();
    const url = URL.createObjectURL(file);
    customObjectUrl = url;

    activeMode = 'video';
    activeName = file.name || 'Custom Video';
    isCenteredFraming = true;
    hasEyeTracking = false;
    hasRgbData = true;

    v.src = url;
    v.loop = true;
    v.muted = true;
    v.playbackRate = Number(ui.videoSpeed ? ui.videoSpeed.value : 1) || 1;
    v.play().catch(() => {
      // Browser may pause until user taps Play
    });

    restartTimeline();
    updateUIState();
    updateVideoControlsUI();
    showToast(`Loaded video: ${activeName}`);
  }

  function resetToDefault() {
    stopVideo();
    cleanupObjectUrl();
    customImage = null;
    if (DEFAULT_DATA) {
      loadPortraitData(DEFAULT_DATA);
      if (settings.theme === 'original') {
        settings.theme = 'silver';
        saveSettings();
      }
      restartTimeline();
      updateUIState();
      showToast('Restored default portrait');
    } else {
      activeMode = 'empty';
      activeName = 'No media loaded';
      N = 0;
      updateUIState();
      showToast('Upload a photo or video to start');
    }
  }

  function restartTimeline() {
    manualElapsed = null;
    startTime = performance.now();
    lastTime = startTime;
    curOffX.fill(0);
    curOffY.fill(0);
    curVelX.fill(0);
    curVelY.fill(0);
    ripples.length = 0;
    eyeSystem.blink = 0;
    eyeSystem.blinkState = 'idle';
    eyeSystem.nextBlinkIn = 6.25;
  }

  // Export current portrait (or custom photo) as a drop-in portrait-data.js file
  function exportPortraitDataJs() {
    if (activeMode === 'video') {
      // Capture current video frame into a portable portrait-data.js!
      if (!videoEl || videoEl.readyState < 2) {
        showToast('Wait for video frame to load first.');
        return;
      }
      exportCurrentCanvasGridToJs();
      return;
    }

    if (activeMode === 'empty' || N === 0) {
      showToast('Load a photo first to export.');
      return;
    }

    const remapDefault = activeMode === 'default' && (
      settings.ramp !== 'classic' ||
      settings.brightness !== 0 ||
      settings.contrast !== 1.0 ||
      settings.invert ||
      settings.threshold !== 14
    );
    const ramp = getActiveRamp();
    const rLen = ramp.length;
    const cells = [];
    for (let i = 0; i < N; i++) {
      let idx = baseIdx[i];
      let lum = baseLum[i];
      if (remapDefault && regionArr[i] !== R_EYE_L && regionArr[i] !== R_EYE_R) {
        const shaped = shapeTone(baseRawLum[i]);
        if (shaped <= settings.threshold) {
          idx = 0;
          lum = 0;
        } else {
          const norm = clamp((shaped - settings.threshold) / Math.max(1, 255 - settings.threshold), 0, 1);
          idx = clamp(1 + Math.floor(Math.pow(norm, 0.9) * (rLen - 2)), 1, rLen - 1);
          lum = Math.round(shaped);
        }
      }
      if (idx <= 0 && regionArr[i] !== R_EYE_L && regionArr[i] !== R_EYE_R) continue;
      const col = Math.round(baseX[i] / CELL_W - 0.5);
      const row = Math.round(baseY[i] / CELL_H - 0.5);
      cells.push([
        col,
        row,
        idx,
        lum,
        regionArr[i],
        Math.round(hairWeight[i] * 100),
        hairStrand[i],
        hairZone[i],
        isHairEdge[i] ? 1 : 0,
        0,
      ]);
    }

    const payload = {
      isCustom: activeMode !== 'default' || Boolean(DEFAULT_DATA && DEFAULT_DATA.isCustom),
      cols: COLS,
      rows: ROWS,
      srcW: Math.round(SRC_W),
      srcH: Math.round(SRC_H),
      ramp,
      faceCenter: [Number((FACE_CX / SRC_W).toFixed(4)), Number((FACE_CY / SRC_H).toFixed(4))],
      eyes: hasEyeTracking && DEFAULT_DATA ? DEFAULT_DATA.eyes : null,
      cells,
    };

    triggerDownload(
      `// Exported from Living ASCII Portrait Studio (${COLS}x${ROWS} grid)\nwindow.PORTRAIT_DATA = ${JSON.stringify(payload)};\n`,
      'portrait-data.js',
      'application/javascript;charset=utf-8'
    );
    showToast('Exported portrait-data.js');
  }

  function exportCurrentCanvasGridToJs() {
    sampleCtx.fillStyle = '#000000';
    sampleCtx.fillRect(0, 0, COLS, ROWS);
    sampleCtx.drawImage(videoEl, 0, 0, COLS, ROWS);
    const data = sampleCtx.getImageData(0, 0, COLS, ROWS).data;
    const ramp = getActiveRamp();
    const rLen = ramp.length;
    const cells = [];
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const p = (row * COLS + col) * 4;
        const rawLum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
        const lum = shapeTone(rawLum);
        if (lum <= settings.threshold) continue;
        const norm = clamp((lum - settings.threshold) / Math.max(1, 255 - settings.threshold), 0, 1);
        const idx = clamp(1 + Math.floor(Math.pow(norm, 0.9) * (rLen - 2)), 1, rLen - 1);
        cells.push([col, row, idx, Math.round(lum), R_BODY, 0, 0, 0, 0, 0]);
      }
    }
    const payload = {
      isCustom: true,
      cols: COLS,
      rows: ROWS,
      srcW: Math.round(SRC_W),
      srcH: Math.round(SRC_H),
      ramp,
      faceCenter: [0.5, 0.5],
      eyes: null,
      cells,
    };
    triggerDownload(
      `// Exported video frame from Living ASCII Portrait Studio (${COLS}x${ROWS} grid)\nwindow.PORTRAIT_DATA = ${JSON.stringify(payload)};\n`,
      'portrait-data.js',
      'application/javascript;charset=utf-8'
    );
    showToast('Exported current video frame as portrait-data.js');
  }

  function triggerDownload(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function saveSnapshotPng() {
    try {
      const a = document.createElement('a');
      a.download = `ascii-${activeMode}-${Date.now()}.png`;
      a.href = canvas.toDataURL('image/png');
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast('Saved PNG snapshot');
    } catch (_) {
      showToast('Could not save snapshot.');
    }
  }

  // =========================================================================
  // 1. VIEWPORT & CAMERA SYSTEM
  // =========================================================================
  let vw = window.innerWidth;
  let vh = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  const camera = {
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    baseScale: 1,
    baseOffsetX: 0,
    baseOffsetY: 0,
    zoomProgress: 0,

    resize() {
      vw = window.innerWidth;
      vh = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      canvas.style.width = vw + 'px';
      canvas.style.height = vh + 'px';

      glowCanvas.width = Math.max(1, Math.round(vw * 0.28));
      glowCanvas.height = Math.max(1, Math.round(vh * 0.28));

      if (!isCenteredFraming && activeMode === 'default') {
        // Exact original bottom-right framing for bundled default portrait
        const aspect = vw / Math.max(1, vh);
        if (aspect >= 1.28) {
          const sH = vh / SRC_H;
          const sW = vw / SRC_W;
          this.baseScale = Math.max(sH, sW);
          const activeWidth = (SRC_W - 285) * this.baseScale;
          if (activeWidth > vw * 0.96) {
            this.baseScale = (vw * 0.96) / (SRC_W - 285);
          }
          this.baseOffsetX = vw - SRC_W * this.baseScale;
          this.baseOffsetY = vh - SRC_H * this.baseScale;
        } else {
          this.baseScale = Math.min(vw / (SRC_W - 270), vh / SRC_H);
          this.baseOffsetX = vw - SRC_W * this.baseScale;
          this.baseOffsetY = (vh - SRC_H * this.baseScale) * 0.5;
        }
      } else {
        // Clean centered framing for ANY custom photo, video, or exported portrait-data.js
        const pad = activeMode === 'video' ? 0.96 : 0.92;
        this.baseScale = Math.min((vw * pad) / Math.max(1, SRC_W), (vh * pad) / Math.max(1, SRC_H));
        this.baseOffsetX = (vw - SRC_W * this.baseScale) * 0.5;
        this.baseOffsetY = (vh - SRC_H * this.baseScale) * 0.5;
      }
    },

    update(elapsed) {
      if (!settings.zoomEnabled || activeMode === 'video') {
        // Video stays nicely framed with optional subtle living drift
        const breath = settings.motionEnabled && activeMode === 'video' && settings.zoomEnabled
          ? (1 + Math.sin(elapsed * 0.32) * 0.014)
          : 1;
        this.zoomProgress = 0;
        this.scale = this.baseScale * breath;
        this.offsetX = (vw - SRC_W * this.scale) * 0.5;
        this.offsetY = (vh - SRC_H * this.scale) * 0.5;
        if (!isCenteredFraming && activeMode === 'default') {
          this.offsetX = this.baseOffsetX;
          this.offsetY = this.baseOffsetY;
        }
        return;
      }

      const zp = smootherstep(REVEAL_END, ZOOM_END, elapsed);
      this.zoomProgress = zp;

      const postZoom = settings.motionEnabled ? smoothstep(ZOOM_END, ZOOM_END + 2.5, elapsed) : 0;
      const breathZoom = postZoom * (Math.sin((elapsed - ZOOM_END) * 0.34) * 0.022);
      const breathPanX = postZoom * (Math.sin((elapsed - ZOOM_END) * 0.23) * (isCenteredFraming ? SRC_W * 0.004 : 4.5));
      const breathPanY = postZoom * (Math.cos((elapsed - ZOOM_END) * 0.29) * (isCenteredFraming ? SRC_H * 0.004 : 3.0));

      let targetScale;
      let focusX;
      let focusY;
      let closeOffsetX;
      let closeOffsetY;

      if (!isCenteredFraming && activeMode === 'default') {
        const closeScale = Math.min(vh / 325, vw / 465);
        targetScale = Math.max(this.baseScale * 1.48, Math.min(this.baseScale * 2.12, closeScale));
        focusX = FACE_CX - 14 + breathPanX;
        focusY = FACE_CY + 6 + breathPanY;
        const curScale = this.baseScale + (targetScale - this.baseScale) * zp;
        const finalScale = curScale * (1 + breathZoom);
        closeOffsetX = vw * 0.515 - focusX * finalScale;
        closeOffsetY = vh * 0.495 - focusY * finalScale;
        this.scale = finalScale;
        this.offsetX = this.baseOffsetX + (closeOffsetX - this.baseOffsetX) * zp;
        this.offsetY = this.baseOffsetY + (closeOffsetY - this.baseOffsetY) * zp;
      } else {
        // Gentle centered cinematic zoom for custom photos
        targetScale = this.baseScale * 1.32;
        focusX = FACE_CX + breathPanX;
        focusY = FACE_CY + breathPanY;
        const curScale = this.baseScale + (targetScale - this.baseScale) * zp;
        const finalScale = curScale * (1 + breathZoom);
        closeOffsetX = vw * 0.5 - focusX * finalScale;
        closeOffsetY = vh * 0.48 - focusY * finalScale;
        this.scale = finalScale;
        this.offsetX = this.baseOffsetX + (closeOffsetX - this.baseOffsetX) * zp;
        this.offsetY = this.baseOffsetY + (closeOffsetY - this.baseOffsetY) * zp;
      }
    },

    screenToPortraitX(sx) {
      return (sx - this.offsetX) / this.scale;
    },

    screenToPortraitY(sy) {
      return (sy - this.offsetY) / this.scale;
    },
  };

  // =========================================================================
  // 2. WIND STATE
  // =========================================================================
  function computeWindState(t) {
    const gust = 0.72
      + 0.28 * Math.sin(t * 0.41)
      + 0.18 * Math.sin(t * 0.73 + 1.4)
      + 0.12 * Math.cos(t * 0.19 - 0.8);
    const crossDraft = Math.sin(t * 0.33 + 0.6) * 0.55 + Math.cos(t * 0.58) * 0.3;
    return { gust, crossDraft };
  }

  // =========================================================================
  // 3. REALISTIC ASCII EYES (Original Default Portrait)
  // =========================================================================
  const eyeSystem = {
    blink: 0,
    blinkState: 'idle',
    blinkTimer: 0,
    nextBlinkIn: 6.25,
    doubleBlinkPending: false,
    forcedBlink: null,
    gazeX: 0,
    gazeY: 0,
    targetGazeX: 0,
    targetGazeY: 0,
    idleSaccadeTimer: 2.2,
    idleTargetX: 0,
    idleTargetY: 0,
    shimmerPulse: 0,

    update(dt, elapsed, cursorState) {
      if (!hasEyeTracking) return;
      if (this.forcedBlink !== null) {
        this.blink = this.forcedBlink;
      } else if (elapsed > 4.6) {
        if (this.blinkState === 'idle') {
          this.nextBlinkIn -= dt;
          if (this.nextBlinkIn <= 0) {
            this.blinkState = 'closing';
            this.blinkTimer = 0;
          }
        } else if (this.blinkState === 'closing') {
          this.blinkTimer += dt;
          const p = clamp(this.blinkTimer / 0.078, 0, 1);
          this.blink = p * p * (2.2 - 1.2 * p);
          if (p >= 1) {
            this.blink = 1;
            this.blinkState = 'hold';
            this.blinkTimer = 0;
          }
        } else if (this.blinkState === 'hold') {
          this.blinkTimer += dt;
          this.blink = 1;
          if (this.blinkTimer >= 0.036) {
            this.blinkState = 'opening';
            this.blinkTimer = 0;
          }
        } else if (this.blinkState === 'opening') {
          this.blinkTimer += dt;
          const p = clamp(this.blinkTimer / 0.145, 0, 1);
          const inv = 1 - p;
          this.blink = inv * inv * inv;
          if (p >= 1) {
            this.blink = 0;
            this.blinkState = 'idle';
            if (this.doubleBlinkPending) {
              this.doubleBlinkPending = false;
              this.nextBlinkIn = 0.19 + Math.random() * 0.11;
            } else {
              this.nextBlinkIn = 2.7 + Math.random() * 3.7;
              this.doubleBlinkPending = Math.random() < 0.17;
            }
          }
        }
      }

      this.idleSaccadeTimer -= dt;
      if (this.idleSaccadeTimer <= 0) {
        this.idleSaccadeTimer = 2.2 + Math.random() * 3.6;
        this.idleTargetX = (Math.random() - 0.5) * 0.14;
        this.idleTargetY = (Math.random() - 0.5) * 0.08;
      }

      const cursorActiveWeight = cursorState.active ? clamp(1 - cursorState.idleTime / 4.5, 0, 1) : 0;
      if (cursorActiveWeight > 0.02 && elapsed > 4.2) {
        const dx = cursorState.px - EYE_MID_X;
        const dy = cursorState.py - EYE_MID_Y;
        const cx = Math.atan(dx / 155) * (2 / Math.PI) * 0.27;
        const cy = Math.atan(dy / 135) * (2 / Math.PI) * 0.17;
        this.targetGazeX = cx * cursorActiveWeight + this.idleTargetX * (1 - cursorActiveWeight);
        this.targetGazeY = cy * cursorActiveWeight + this.idleTargetY * (1 - cursorActiveWeight);
      } else {
        this.targetGazeX = this.idleTargetX;
        this.targetGazeY = this.idleTargetY;
      }

      const lerpRate = 1 - Math.exp(-dt * 5.8);
      this.gazeX += (this.targetGazeX - this.gazeX) * lerpRate;
      this.gazeY += (this.targetGazeY - this.gazeY) * lerpRate;
      this.shimmerPulse = 0.5 + 0.5 * Math.sin(elapsed * 2.15) * Math.cos(elapsed * 0.87 + 0.5);
    },

    evaluateEyeCell(i, origLum) {
      const u = eyeU[i];
      const v = eyeV[i];
      const b = this.blink;

      const lidTop = -1.06 + b * 1.76;
      const lidBot = 1.06 - b * 0.18;

      const dome = Math.cos(u * 1.25) * 34 + Math.sin((v + 0.55) * 1.25) * 24;
      const creaseShadow = smoothstep(-0.35, -1.0, v) * 36;
      const microTex = (seedA[i] - 0.5) * 14;
      const lidSkinLum = clamp(154 + dome - creaseShadow + microTex, 68, 212);

      if (v < lidTop - 0.19) {
        return { lum: lidSkinLum, shimmer: 0, isLidSkin: true };
      }
      if (b > 0.05 && v <= lidTop + 0.18) {
        const edgeDist = Math.abs(v - lidTop) / 0.185;
        return { lum: 8 + edgeDist * edgeDist * 42, shimmer: 0, isLidSkin: false };
      }
      if (b > 0.18 && v > lidBot) {
        return { lum: clamp(lidSkinLum * 0.9, 58, 185), shimmer: 0, isLidSkin: true };
      }

      let lum = origLum;
      const gx = this.gazeX;
      const gy = this.gazeY;
      const restU = -0.05;
      const restV = -0.04;
      const irisRU = 0.42;
      const irisRV = 0.66;

      const dRest = Math.hypot((u - restU) / irisRU, (v - restV) / irisRV);
      const dNew = Math.hypot((u - (restU + gx)) / irisRU, (v - (restV + gy)) / irisRV);
      const mRest = 1 - smoothstep(0.55, 1.15, dRest);
      const mNew = 1 - smoothstep(0.55, 1.15, dNew);
      const deltaIris = mNew - mRest;
      lum -= deltaIris * 128;

      if (deltaIris < -0.08) {
        lum = Math.max(lum, 138 + (-deltaIris) * 58);
      }

      const catchU = restU + gx + 0.18;
      const catchV = restV + gy - 0.22;
      const dCatch = Math.hypot((u - catchU) / 0.25, (v - catchV) / 0.36);
      const catchAmt = (1 - smoothstep(0.0, 1.0, dCatch)) * (1 - b);
      const shimmerStrength = catchAmt * (0.72 + 0.28 * this.shimmerPulse);
      lum += catchAmt * (64 + 28 * this.shimmerPulse);

      if (b > 0.05) {
        const shadowNearLid = 1 - smoothstep(0.18, 0.56, v - lidTop);
        lum *= (1 - shadowNearLid * 0.35 * b);
      }

      return { lum: clamp(lum, 0, 255), shimmer: shimmerStrength, isLidSkin: false };
    },
  };

  // =========================================================================
  // 4. INTERACTIVE CURSOR + RIPPLE WAVES
  // =========================================================================
  const MAX_RIPPLES = 8;
  const ripples = [];

  const cursor = {
    sx: -9999,
    sy: -9999,
    px: -9999,
    py: -9999,
    prevPx: -9999,
    prevPy: -9999,
    vx: 0,
    vy: 0,
    speed: 0,
    active: false,
    idleTime: 10,
    rippleCooldown: 0,

    onMove(clientX, clientY) {
      this.sx = clientX;
      this.sy = clientY;
      this.active = true;
      this.idleTime = 0;
    },

    onLeave() {
      this.active = false;
      this.vx = 0;
      this.vy = 0;
      this.speed = 0;
    },

    update(dt) {
      this.idleTime += dt;
      this.rippleCooldown = Math.max(0, this.rippleCooldown - dt);

      if (this.active) {
        const newPx = camera.screenToPortraitX(this.sx);
        const newPy = camera.screenToPortraitY(this.sy);
        if (this.prevPx < -5000) {
          this.prevPx = newPx;
          this.prevPy = newPy;
        }
        const rawVx = (newPx - this.prevPx) / Math.max(dt, 0.008);
        const rawVy = (newPy - this.prevPy) / Math.max(dt, 0.008);
        const damp = 1 - Math.exp(-dt * 12);
        this.vx += (clamp(rawVx, -900, 900) - this.vx) * damp;
        this.vy += (clamp(rawVy, -900, 900) - this.vy) * damp;
        this.speed = Math.hypot(this.vx, this.vy);
        this.px = newPx;
        this.py = newPy;
        this.prevPx = newPx;
        this.prevPy = newPy;

        if (this.speed > 55 && this.rippleCooldown <= 0) {
          if (ripples.length >= MAX_RIPPLES) ripples.shift();
          ripples.push({
            x: newPx,
            y: newPy,
            radius: 10,
            maxRadius: 95 + Math.min(85, this.speed * 0.14),
            strength: Math.min(1.0, 0.35 + this.speed / 480),
            age: 0,
            life: 0.95,
          });
          this.rippleCooldown = 0.11;
        }
      } else {
        const decay = Math.exp(-dt * 7);
        this.vx *= decay;
        this.vy *= decay;
        this.speed *= decay;
        this.prevPx = -9999;
        this.prevPy = -9999;
      }

      for (let r = ripples.length - 1; r >= 0; r--) {
        const rp = ripples[r];
        rp.age += dt;
        const p = rp.age / rp.life;
        if (p >= 1) {
          ripples.splice(r, 1);
        } else {
          rp.radius = 10 + (rp.maxRadius - 10) * (1 - (1 - p) * (1 - p));
        }
      }
    },
  };

  function isPointerOverUI(target) {
    return target && (target.closest('.control-panel') || target.closest('.hud-corner'));
  }

  window.addEventListener('pointermove', (e) => {
    if (isPointerOverUI(e.target)) {
      cursor.onLeave();
      return;
    }
    cursor.onMove(e.clientX, e.clientY);
  }, { passive: true });

  window.addEventListener('pointerdown', (e) => {
    if (isPointerOverUI(e.target)) return;
    cursor.onMove(e.clientX, e.clientY);
    if (ripples.length >= MAX_RIPPLES) ripples.shift();
    ripples.push({
      x: camera.screenToPortraitX(e.clientX),
      y: camera.screenToPortraitY(e.clientY),
      radius: 8,
      maxRadius: Math.max(120, Math.min(SRC_W, SRC_H) * 0.25),
      strength: 1.0,
      age: 0,
      life: 1.1,
    });
  }, { passive: true });

  window.addEventListener('pointerleave', () => cursor.onLeave(), { passive: true });
  window.addEventListener('blur', () => cursor.onLeave(), { passive: true });

  // Double-click canvas in video mode to play/pause
  canvas.addEventListener('dblclick', () => {
    if (activeMode === 'video' && videoEl) {
      toggleVideoPlayback();
    }
  });

  // =========================================================================
  // 5. FAST DRAW QUEUE HELPERS
  // =========================================================================
  function resetDrawBuffers() {
    bucketCnt.fill(0);
    glowCnt = 0;
    for (let i = 0; i < rgbUsedCnt; i++) {
      rgbHead[rgbUsed[i]] = -1;
    }
    rgbUsedCnt = 0;
    rgbCnt = 0;
  }

  function pushCellDraw(charIdx, sx, sy, lum, r, g, b, extraGlow, useOriginalColor) {
    if (useOriginalColor) {
      const r4 = clamp(Math.round((r / 255) * 15), 0, 15);
      const g4 = clamp(Math.round((g / 255) * 15), 0, 15);
      const b4 = clamp(Math.round((b / 255) * 15), 0, 15);
      const key = (r4 << 8) | (g4 << 4) | b4;
      if (key === 0) return;
      const idx = rgbCnt++;
      if (idx >= bufferCapacity) return;
      if (rgbHead[key] === -1) {
        rgbUsed[rgbUsedCnt++] = key;
      }
      rgbNext[idx] = rgbHead[key];
      rgbHead[key] = idx;
      rgbChar[idx] = charIdx;
      rgbX[idx] = sx;
      rgbY[idx] = sy;
    } else {
      const bIdx = clamp(Math.floor(((lum - 16) / 239) * (BUCKETS - 1)), 0, BUCKETS - 1);
      const pos = bucketCnt[bIdx]++;
      if (pos >= bufferCapacity) {
        bucketCnt[bIdx] = bufferCapacity;
        return;
      }
      bucketChar[bIdx][pos] = charIdx;
      bucketX[bIdx][pos] = sx;
      bucketY[bIdx][pos] = sy;
    }

    if (settings.glow > 0 && (lum > 186 || extraGlow > 0.14)) {
      if (glowCnt >= bufferCapacity) return;
      const gStrength = clamp(((lum - 180) / 75) * 0.55 + extraGlow, 0.1, 1.0);
      glowChar[glowCnt] = charIdx;
      glowX[glowCnt] = sx;
      glowY[glowCnt] = sy;
      glowAlpha[glowCnt] = gStrength;
      glowCnt++;
    }
  }

  function flushRenderPasses(ramp, useOriginalColor) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, vw, vh);

    const fontSize = Math.max(5.0, CELL_H * camera.scale * 1.13);
    ctx.font = `500 ${fontSize.toFixed(2)}px "SF Mono", "Menlo", "Consolas", "Liberation Mono", "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (useOriginalColor) {
      for (let u = 0; u < rgbUsedCnt; u++) {
        const key = rgbUsed[u];
        ctx.fillStyle = RGB_STRINGS[key];
        let idx = rgbHead[key];
        while (idx !== -1) {
          ctx.fillText(ramp[rgbChar[idx]], rgbX[idx], rgbY[idx]);
          idx = rgbNext[idx];
        }
      }
    } else {
      const palette = PALETTES[settings.theme] || PALETTES.silver;
      for (let b = 0; b < BUCKETS; b++) {
        const cnt = bucketCnt[b];
        if (cnt === 0) continue;
        ctx.fillStyle = palette[b];
        const chars = bucketChar[b];
        const xs = bucketX[b];
        const ys = bucketY[b];
        for (let j = 0; j < cnt; j++) {
          ctx.fillText(ramp[chars[j]], xs[j], ys[j]);
        }
      }
    }

    const glowOpacity = settings.glow / 100;
    if (glowCnt > 0 && glowOpacity > 0.01) {
      const gw = glowCanvas.width;
      const gh = glowCanvas.height;
      const gsx = gw / vw;
      const gsy = gh / vh;

      glowCtx.clearRect(0, 0, gw, gh);
      const gFontSize = Math.max(2.5, fontSize * gsy * 1.18);
      glowCtx.font = `600 ${gFontSize.toFixed(2)}px "SF Mono", "Menlo", "Consolas", monospace`;
      glowCtx.textAlign = 'center';
      glowCtx.textBaseline = 'middle';
      glowCtx.fillStyle = GLOW_COLORS[settings.theme] || GLOW_COLORS.silver;

      for (let j = 0; j < glowCnt; j++) {
        if (glowAlpha[j] > 0.22) {
          glowCtx.fillText(ramp[glowChar[j]], glowX[j] * gsx, glowY[j] * gsy);
        }
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = glowOpacity;
      if ('filter' in ctx) {
        ctx.filter = 'blur(3.5px)';
      }
      ctx.drawImage(glowCanvas, 0, 0, vw, vh);
      ctx.restore();
    }
  }

  // =========================================================================
  // 6. MAIN RENDER LOOP (DEFAULT + PHOTO + LIVE VIDEO)
  // =========================================================================
  let startTime = performance.now();
  let lastTime = startTime;
  let manualElapsed = null;

  function getElapsed() {
    return manualElapsed !== null ? manualElapsed : (performance.now() - startTime) * 0.001;
  }

  function renderVideoFrame(elapsed) {
    if (!videoEl || videoEl.readyState < 2 || COLS === 0 || ROWS === 0) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, vw, vh);
      return;
    }

    sampleCtx.drawImage(videoEl, 0, 0, COLS, ROWS);
    const pixels = sampleCtx.getImageData(0, 0, COLS, ROWS).data;

    const ramp = getActiveRamp();
    const rLen = ramp.length;
    const useOriginalColor = settings.theme === 'original';
    const scale = camera.scale;
    const offX = camera.offsetX;
    const offY = camera.offsetY;
    const curRadius = Math.max(60, Math.min(SRC_W, SRC_H) * 0.14);
    const curRadiusSq = curRadius * curRadius;
    const threshold = settings.threshold;

    // Gentle intro fade-in for first 0.7s
    const introFade = smoothstep(0.0, 0.7, elapsed);

    resetDrawBuffers();

    for (let row = 0; row < ROWS; row++) {
      const by = (row + 0.5) * CELL_H;
      for (let col = 0; col < COLS; col++) {
        const p = (row * COLS + col) * 4;
        const rawR = pixels[p];
        const rawG = pixels[p + 1];
        const rawB = pixels[p + 2];
        const rawLum = 0.299 * rawR + 0.587 * rawG + 0.114 * rawB;

        const lumShaped = shapeTone(rawLum) * introFade;
        if (lumShaped <= threshold || lumShaped < 16) continue;

        const norm = clamp((lumShaped - threshold) / Math.max(1, 255 - threshold), 0, 1);
        const charIdx = clamp(1 + Math.floor(Math.pow(norm, 0.9) * (rLen - 2)), 1, rLen - 1);

        let px = (col + 0.5) * CELL_W;
        let py = by;
        let lum = lumShaped;
        let extraGlow = 0;

        // Interactive cursor displacement on live video
        if (cursor.active) {
          const dx = px - cursor.px;
          const dy = py - cursor.py;
          const d2 = dx * dx + dy * dy;
          if (d2 < curRadiusSq && d2 > 0.01) {
            const dist = Math.sqrt(d2);
            const f = 1 - dist / curRadius;
            const sf = f * f * (3 - 2 * f);
            const push = sf * 24;
            px += (dx / dist) * push;
            py += (dy / dist) * push;
            lum = Math.min(255, lum + sf * 36);
            extraGlow += sf * 0.25;
          }
        }

        // Expanding click/glide ripples
        for (let r = 0; r < ripples.length; r++) {
          const rp = ripples[r];
          const dx = px - rp.x;
          const dy = py - rp.y;
          const dist = Math.hypot(dx, dy);
          const band = Math.abs(dist - rp.radius);
          if (band < 28 && dist > 1) {
            const wave = Math.cos((band / 28) * Math.PI * 0.5);
            const env = (1 - rp.age / rp.life) * rp.strength * wave * wave;
            const push = env * 18;
            px += (dx / dist) * push;
            py += (dy / dist) * push;
            lum = Math.min(255, lum + env * 32);
            extraGlow += env * 0.28;
          }
        }

        const sx = offX + px * scale;
        const sy = offY + py * scale;
        if (sx < -24 || sx > vw + 24 || sy < -24 || sy > vh + 24) continue;

        let cr = lum;
        let cg = lum;
        let cb = lum;
        if (useOriginalColor) {
          if (settings.invert) {
            cr = clamp(((255 - rawR) - 128) * settings.contrast + 128 + settings.brightness, 0, 255) * introFade;
            cg = clamp(((255 - rawG) - 128) * settings.contrast + 128 + settings.brightness, 0, 255) * introFade;
            cb = clamp(((255 - rawB) - 128) * settings.contrast + 128 + settings.brightness, 0, 255) * introFade;
          } else {
            const gain = rawLum > 1 ? (lum / rawLum) : 0;
            cr = clamp(rawR * gain, 0, 255);
            cg = clamp(rawG * gain, 0, 255);
            cb = clamp(rawB * gain, 0, 255);
          }
        }

        pushCellDraw(charIdx, sx, sy, lum, cr, cg, cb, extraGlow, useOriginalColor);
      }
    }

    flushRenderPasses(ramp, useOriginalColor);

    // Update seek bar UI smoothly
    if (ui.videoSeek && !isSeekingVideo && Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
      ui.videoSeek.value = String((videoEl.currentTime / videoEl.duration) * 100);
      ui.videoTime.textContent = `${formatTime(videoEl.currentTime)} / ${formatTime(videoEl.duration)}`;
    }
  }

  function renderPortraitFrame(dt, elapsed) {
    if (N === 0) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, vw, vh);
      return;
    }

    eyeSystem.update(dt, elapsed, cursor);

    const ramp = getActiveRamp();
    const rLen = ramp.length;
    const isDefaultOrig = activeMode === 'default' && !isCenteredFraming;
    const useOriginalColor = settings.theme === 'original' && hasRgbData;
    const remapDefaultRamp = activeMode === 'default' && (settings.ramp !== 'classic' || settings.brightness !== 0 || settings.contrast !== 1.0 || settings.invert || settings.threshold !== 14);

    const wind = computeWindState(elapsed);
    const motionMult = settings.motionEnabled ? 1 : 0;
    const hairFlowStrength = smoothstep(0.6, 5.4, elapsed) * motionMult;
    const liveRamp = smoothstep(3.8, 6.2, elapsed) * motionMult;
    const breathPhase = elapsed * 1.15;
    const bodyBreathY = Math.sin(breathPhase) * 0.72 * liveRamp;
    const handBreathY = Math.sin(breathPhase - 0.35) * 0.44 * liveRamp;
    const faceBreathY = Math.sin(breathPhase - 0.55) * 0.28 * liveRamp;
    const faceBreathX = Math.sin(elapsed * 0.42) * 0.16 * liveRamp;

    resetDrawBuffers();

    const scale = camera.scale;
    const offX = camera.offsetX;
    const offY = camera.offsetY;
    const interactRamp = smoothstep(2.5, 5.2, elapsed);
    const curRadius = isDefaultOrig ? 96 : Math.max(70, Math.min(SRC_W, SRC_H) * 0.15);
    const curRadiusSq = curRadius * curRadius;
    const springK = 28.0;
    const damping = Math.exp(-dt * 7.8);

    for (let i = 0; i < N; i++) {
      const tSpawn = spawnTime[i];
      if (elapsed < tSpawn) continue;

      const reg = regionArr[i];
      const bx = baseX[i];
      const by = baseY[i];
      const tLock = lockTime[i];

      let px = bx;
      let py = by;
      let lum = baseLum[i];
      let charIdx = baseIdx[i];
      let extraGlow = 0;

      // Apply live tuning for default portrait too
      if (remapDefaultRamp && reg !== R_EYE_L && reg !== R_EYE_R) {
        const shaped = shapeTone(baseRawLum[i]);
        if (shaped <= settings.threshold) {
          charIdx = 0;
          lum = 0;
        } else {
          const norm = clamp((shaped - settings.threshold) / Math.max(1, 255 - settings.threshold), 0, 1);
          charIdx = clamp(1 + Math.floor(Math.pow(norm, 0.9) * (rLen - 2)), 1, rLen - 1);
          lum = shaped;
        }
      }

      // Phase 1: Top-to-bottom materialization
      let matAlpha = 1.0;
      if (elapsed < tLock) {
        const dur = tLock - tSpawn;
        const p = clamp((elapsed - tSpawn) / dur, 0, 1);
        const hold = floatHold[i];

        if (hold > 0 && p > 1 - hold) {
          const hp = (p - (1 - hold)) / hold;
          const hoverEase = 1 - smootherstep(0, 1, hp);
          px += Math.sin(elapsed * 9.5 + seedA[i] * 20) * 3.8 * hoverEase;
          py += Math.cos(elapsed * 7.5 + seedB[i] * 20) * 3.2 * hoverEase - 5.5 * hoverEase;
          matAlpha = 0.72 + 0.28 * hp;
        } else {
          const fp = hold > 0 ? p / (1 - hold) : p;
          const inv = 1 - fp;
          const fallEase = inv * inv * inv;
          py += fallStartY[i] * fallEase;
          px += fallDriftX[i] * fallEase + Math.sin(fp * Math.PI * 2 + seedA[i] * 6.28) * 5.0 * inv;
          matAlpha = smoothstep(0.0, 0.22, fp) * (0.45 + 0.55 * fp);
        }

        if (p < 0.82) {
          const gStep = Math.floor(elapsed * 14 + seedB[i] * 10) % FALL_GLYPHS.length;
          charIdx = Math.min(rLen - 1, Math.max(1, Math.round(1 + (gStep / FALL_GLYPHS.length) * Math.max(2, charIdx))));
        }
        lum = Math.max(lum, 150) * matAlpha;
      } else {
        const sinceLock = elapsed - tLock;
        if (sinceLock < 0.42) {
          const gleam = 1 - sinceLock / 0.42;
          const g2 = gleam * gleam;
          lum = Math.min(255, lum + g2 * 65);
          extraGlow += g2 * 0.45;
        }
      }

      // Layer 1: Continuous flowing hair / gentle edge breeze
      if (reg === R_HAIR && hairFlowStrength > 0.001) {
        const hw = hairWeight[i] * hairFlowStrength;
        const hs = hairStrand[i];
        const hz = hairZone[i];
        const strandPhase = hs * 0.78 + seedA[i] * 0.35;

        let waveX = 0;
        let waveY = 0;
        let waveCrest = 0;

        if (hz === 0) {
          const w1 = Math.sin(by * 0.022 - elapsed * 1.45 + strandPhase);
          waveX = w1 * 3.6 * hw * wind.gust;
          waveY = Math.cos(by * 0.022 - elapsed * 1.45 + strandPhase) * 1.2 * hw;
          waveCrest = w1;
        } else if (hz === 1) {
          const w1 = Math.sin(by * 0.0175 - elapsed * 1.85 + strandPhase);
          const w2 = Math.sin(by * 0.036 - elapsed * 2.95 + strandPhase * 1.65);
          const w3 = Math.sin(by * 0.0105 - elapsed * 1.02 + hs * 0.42);
          waveX = (w1 * 9.8 + w2 * 3.6 + w3 * 5.8 * wind.gust + wind.crossDraft * 3.2) * hw;
          waveY = (Math.cos(by * 0.0175 - elapsed * 1.85 + strandPhase) * 2.5 + w2 * 1.1) * hw;
          waveCrest = 0.65 * w1 + 0.35 * w2;
        } else if (hz === 2) {
          const w1 = Math.sin(by * 0.0195 - elapsed * 1.62 + strandPhase + 1.9);
          const w2 = Math.sin(by * 0.039 - elapsed * 2.68 + strandPhase * 1.4);
          waveX = (w1 * 7.2 + w2 * 2.9 + wind.crossDraft * 2.4) * hw * wind.gust;
          waveY = Math.cos(by * 0.0195 - elapsed * 1.62 + strandPhase + 1.9) * 2.1 * hw;
          waveCrest = 0.65 * w1 + 0.35 * w2;
        } else {
          const dirSign = hz === 3 ? -1 : 1;
          const w1 = Math.sin(by * 0.027 - elapsed * 2.28 + strandPhase * 1.25 + dirSign * 0.9);
          const w2 = Math.cos(by * 0.048 - elapsed * 3.35 + seedB[i] * 6.28);
          waveX = (w1 * 6.6 + w2 * 2.6) * hw * wind.gust;
          waveY = Math.cos(by * 0.027 - elapsed * 2.28 + strandPhase) * 2.4 * hw;
          waveCrest = 0.6 * w1 + 0.4 * w2;
        }

        px += waveX;
        py += waveY;

        if (elapsed >= tLock && charIdx > 0) {
          lum = clamp(lum + waveCrest * 26 * hw, 28, 255);
          charIdx = clamp(charIdx + Math.round(waveCrest * 1.65 * hw), 1, rLen - 1);
          if (waveCrest > 0.62 && lum > 155) {
            extraGlow += (waveCrest - 0.62) * 0.45 * hw;
          }
        }
      } else if (hasEyeTracking && (reg === R_EYE_L || reg === R_EYE_R)) {
        px += faceBreathX;
        py += faceBreathY;
        if (elapsed >= tLock) {
          const res = eyeSystem.evaluateEyeCell(i, lum);
          lum = res.lum;
          if (lum < 14) {
            charIdx = 0;
          } else if (res.isLidSkin) {
            const lidStep = clamp(Math.floor(((lum - 48) / 172) * (LID_SKIN_RAMP.length - 1)), 0, LID_SKIN_RAMP.length - 1);
            charIdx = Math.min(rLen - 1, Math.round((LID_SKIN_RAMP[lidStep] / (DEFAULT_RAMP.length - 1)) * (rLen - 1)));
          } else {
            charIdx = clamp(Math.floor(Math.pow(lum / 255, 0.92) * (rLen - 1)), 1, rLen - 1);
          }
          extraGlow += res.shimmer * 0.78;
        }
      } else if (reg === R_FACE || reg === R_BINDI) {
        px += faceBreathX;
        py += faceBreathY;
      } else if (reg === R_HAND) {
        px += faceBreathX * 0.55;
        py += handBreathY;
      } else if (reg === R_BODY) {
        py += bodyBreathY;
      }

      // Layer 4: Subtle highlight shimmer
      if (settings.motionEnabled && elapsed >= tLock && charIdx > 0 && reg !== R_BINDI && !(hasEyeTracking && (reg === R_EYE_L || reg === R_EYE_R))) {
        const flicker = Math.sin(elapsed * (1.8 + seedA[i] * 2.9) + seedB[i] * 62.8);
        const hiWeight = lum > 155 ? 1.0 : 0.42;
        lum = clamp(lum + flicker * 11 * hiWeight, 22, 255);
        if (seedC[i] > 0.86 && lum > 135 && flicker > 0.82 && rLen > 3) {
          charIdx = clamp(charIdx + (seedA[i] > 0.5 ? 1 : -1), 1, rLen - 1);
        }
      }

      // Layer 5: Interactive cursor displacement & ripples
      let forceX = 0;
      let forceY = 0;
      let rippleGlint = 0;

      if (interactRamp > 0.01 && elapsed >= tLock) {
        const resp = reg === R_HAIR ? 1.72
          : (hasEyeTracking && (reg === R_EYE_L || reg === R_EYE_R || reg === R_BINDI)) ? 0.24
          : reg === R_FACE ? 0.42
          : 0.92;

        if (cursor.active) {
          const dx = px - cursor.px;
          const dy = py - cursor.py;
          const d2 = dx * dx + dy * dy;
          if (d2 < curRadiusSq && d2 > 0.001) {
            const dist = Math.sqrt(d2);
            const falloff = 1 - dist / curRadius;
            const smoothF = falloff * falloff * (3 - 2 * falloff);
            const nx = dx / dist;
            const ny = dy / dist;
            const push = 310 * smoothF * resp * interactRamp;
            forceX += nx * push - ny * push * 0.16;
            forceY += ny * push + nx * push * 0.16;
            if (reg === R_HAIR && cursor.speed > 12) {
              const drag = smoothF * 0.52 * hairWeight[i] * interactRamp;
              forceX += cursor.vx * drag;
              forceY += cursor.vy * drag;
            }
            rippleGlint += smoothF * 28 * resp;
          }
        }

        for (let r = 0; r < ripples.length; r++) {
          const rp = ripples[r];
          const dx = px - rp.x;
          const dy = py - rp.y;
          const dist = Math.hypot(dx, dy);
          const band = Math.abs(dist - rp.radius);
          if (band < 26 && dist > 1) {
            const wave = Math.cos((band / 26) * Math.PI * 0.5);
            const env = (1 - rp.age / rp.life) * rp.strength * wave * wave;
            const rPush = 240 * env * resp * interactRamp;
            forceX += (dx / dist) * rPush;
            forceY += (dy / dist) * rPush;
            rippleGlint += env * 34;
          }
        }
      }

      let vx = (curVelX[i] + (forceX - curOffX[i] * springK) * dt) * damping;
      let vy = (curVelY[i] + (forceY - curOffY[i] * springK) * dt) * damping;
      let ox = curOffX[i] + vx * dt;
      let oy = curOffY[i] + vy * dt;

      const maxDisp = reg === R_HAIR ? 34 : (reg === R_FACE || reg === R_EYE_L || reg === R_EYE_R || reg === R_BINDI) ? 7.5 : 20;
      const dMag = Math.hypot(ox, oy);
      if (dMag > maxDisp) {
        const s = maxDisp / dMag;
        ox *= s;
        oy *= s;
      }

      curVelX[i] = vx;
      curVelY[i] = vy;
      curOffX[i] = ox;
      curOffY[i] = oy;

      px += ox;
      py += oy;

      if (rippleGlint > 0.5 && charIdx > 0) {
        lum = clamp(lum + rippleGlint, 0, 255);
        extraGlow += Math.min(0.45, rippleGlint / 90);
      }

      if (charIdx <= 0 || lum < 16) continue;

      const sx = offX + px * scale;
      const sy = offY + py * scale;
      if (sx < -24 || sx > vw + 24 || sy < -24 || sy > vh + 24) continue;

      let cr = lum;
      let cg = lum;
      let cb = lum;
      if (useOriginalColor) {
        if (settings.invert) {
          cr = clamp(((255 - baseR[i]) - 128) * settings.contrast + 128 + settings.brightness, 0, 255);
          cg = clamp(((255 - baseG[i]) - 128) * settings.contrast + 128 + settings.brightness, 0, 255);
          cb = clamp(((255 - baseB[i]) - 128) * settings.contrast + 128 + settings.brightness, 0, 255);
        } else {
          const gain = baseRawLum[i] > 1 ? (lum / baseRawLum[i]) : 1;
          cr = clamp(baseR[i] * gain, 0, 255);
          cg = clamp(baseG[i] * gain, 0, 255);
          cb = clamp(baseB[i] * gain, 0, 255);
        }
      }

      pushCellDraw(charIdx, sx, sy, lum, cr, cg, cb, extraGlow, useOriginalColor);
    }

    // Phase 1 ambient falling particles
    if (elapsed < PHASE1_END + 0.35) {
      const dustFade = smoothstep(0.0, 0.45, elapsed) * (1 - smoothstep(PHASE1_END - 0.9, PHASE1_END + 0.2, elapsed));
      const frontierY = clamp((elapsed / (PHASE1_END - 0.25)) * SRC_H, 0, SRC_H);
      for (let k = 0; k < introP.length; k++) {
        const p = introP[k];
        const py = ((p.y + elapsed * p.speed) % (SRC_H + 140)) - 70;
        const distAhead = py - frontierY;
        if (distAhead > 110 || py < -30) continue;
        const localFade = dustFade * (1 - smoothstep(15, 110, distAhead));
        const lum = p.lum * localFade;
        if (lum < 22) continue;

        const px = p.x + Math.sin(elapsed * p.swayFreq + p.phase) * p.swayAmp;
        const sx = offX + px * scale;
        const sy = offY + py * scale;
        if (sx < -20 || sx > vw + 20 || sy < -20 || sy > vh + 20) continue;

        const cIdx = clamp(Math.round(p.glyphFrac * (rLen - 1)), 1, rLen - 1);
        pushCellDraw(cIdx, sx, sy, lum, lum, lum, lum, 0, false);
      }
    }

    // Stray drifting hair/edge ASCII particles
    if (settings.motionEnabled && elapsed > 3.2 && strayParticles.length > 0) {
      const strayRamp = smoothstep(3.2, 6.2, elapsed);
      for (let k = 0; k < strayParticles.length; k++) {
        const sp = strayParticles[k];
        const hi = sp.homeIdx;
        if (elapsed < lockTime[hi]) continue;

        const cycle = ((elapsed + sp.phase) % sp.period) / sp.period;
        if (cycle > 0.68) continue;
        const p = cycle / 0.68;
        const arc = Math.sin(p * Math.PI);
        const arcSmooth = arc * arc;

        const px = baseX[hi] + sp.driftX * arcSmooth * wind.gust
          + Math.sin(p * Math.PI * 2 * sp.curlFreq + sp.phase) * 5.5 * arc;
        const py = baseY[hi] + sp.driftY * arcSmooth
          + Math.cos(p * Math.PI * 2 + sp.phase) * 4.5 * arc;

        const sx = offX + px * scale;
        const sy = offY + py * scale;
        if (sx < -20 || sx > vw + 20 || sy < -20 || sy > vh + 20) continue;

        const lum = (92 + 78 * arc) * strayRamp;
        if (lum < 22) continue;

        const cIdx = clamp(Math.round(sp.glyphFrac * (rLen - 1)), 1, rLen - 1);
        pushCellDraw(cIdx, sx, sy, lum, baseR[hi] * (lum / 180), baseG[hi] * (lum / 180), baseB[hi] * (lum / 180), 0, useOriginalColor);
      }
    }

    flushRenderPasses(ramp, useOriginalColor);
  }

  function renderFrame(now) {
    const rawDt = (now - lastTime) * 0.001;
    const dt = clamp(rawDt, 0.001, 0.05);
    lastTime = now;

    const elapsed = manualElapsed !== null ? manualElapsed : (now - startTime) * 0.001;
    camera.update(elapsed);
    cursor.update(dt);

    if (activeMode === 'video') {
      renderVideoFrame(elapsed);
    } else {
      renderPortraitFrame(dt, elapsed);
    }

    requestAnimationFrame(renderFrame);
  }

  // =========================================================================
  // 7. STUDIO UI, CONTROLS, DRAG & DROP, SHORTCUTS
  // =========================================================================
  const ui = {
    hudCorner: document.getElementById('hud-corner'),
    quickUploadBtn: document.getElementById('quick-upload-btn'),
    panelToggleBtn: document.getElementById('panel-toggle-btn'),
    panelCloseBtn: document.getElementById('panel-close-btn'),
    panel: document.getElementById('control-panel'),
    mediaStatus: document.getElementById('media-status'),
    photoInput: document.getElementById('photo-input'),
    videoInput: document.getElementById('video-input'),
    uploadPhotoBtn: document.getElementById('upload-photo-btn'),
    uploadVideoBtn: document.getElementById('upload-video-btn'),
    resetDefaultBtn: document.getElementById('reset-default-btn'),
    replayBtn: document.getElementById('replay-btn'),
    videoSection: document.getElementById('video-section'),
    videoTime: document.getElementById('video-time'),
    videoSeek: document.getElementById('video-seek'),
    videoPlayBtn: document.getElementById('video-play-btn'),
    videoMuteBtn: document.getElementById('video-mute-btn'),
    videoLoopBtn: document.getElementById('video-loop-btn'),
    videoSpeed: document.getElementById('video-speed'),
    themeGroup: document.getElementById('theme-group'),
    themeOriginalChip: document.getElementById('theme-original-chip'),
    rampGroup: document.getElementById('ramp-group'),
    detailRow: document.getElementById('detail-row'),
    detailSlider: document.getElementById('detail-slider'),
    detailValue: document.getElementById('detail-value'),
    brightnessSlider: document.getElementById('brightness-slider'),
    brightnessValue: document.getElementById('brightness-value'),
    contrastSlider: document.getElementById('contrast-slider'),
    contrastValue: document.getElementById('contrast-value'),
    thresholdSlider: document.getElementById('threshold-slider'),
    thresholdValue: document.getElementById('threshold-value'),
    glowSlider: document.getElementById('glow-slider'),
    glowValue: document.getElementById('glow-value'),
    invertToggle: document.getElementById('invert-toggle'),
    zoomToggle: document.getElementById('zoom-toggle'),
    motionToggle: document.getElementById('motion-toggle'),
    snapshotBtn: document.getElementById('snapshot-btn'),
    exportDataBtn: document.getElementById('export-data-btn'),
    resetSettingsBtn: document.getElementById('reset-settings-btn'),
    dropOverlay: document.getElementById('drop-overlay'),
    toast: document.getElementById('toast'),
  };

  let toastTimer = null;
  function showToast(msg) {
    if (!ui.toast) return;
    ui.toast.textContent = msg;
    ui.toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      ui.toast.classList.remove('is-visible');
    }, 2600);
  }

  function setPanelOpen(open) {
    ui.panel.classList.toggle('is-open', open);
    ui.panel.setAttribute('aria-hidden', String(!open));
    ui.panelToggleBtn.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('panel-open', open);
  }

  function toggleVideoPlayback() {
    if (!videoEl) return;
    if (videoEl.paused) {
      videoEl.play().catch(() => {});
    } else {
      videoEl.pause();
    }
    updateVideoControlsUI();
  }

  function updateVideoControlsUI() {
    if (!videoEl) return;
    ui.videoPlayBtn.textContent = videoEl.paused ? 'Play' : 'Pause';
    ui.videoMuteBtn.textContent = videoEl.muted ? 'Unmute' : 'Mute';
    ui.videoMuteBtn.classList.toggle('is-active', !videoEl.muted);
    ui.videoLoopBtn.classList.toggle('is-active', videoEl.loop);
  }

  function updateUIState() {
    ui.mediaStatus.textContent = activeName;
    ui.videoSection.classList.toggle('hidden', activeMode !== 'video');
    ui.resetDefaultBtn.disabled = activeMode === 'default' || !DEFAULT_DATA;
    ui.replayBtn.disabled = activeMode === 'empty';
    ui.exportDataBtn.disabled = activeMode === 'empty';

    // Original RGB mode works for custom photo & video
    ui.themeOriginalChip.disabled = !hasRgbData;
    if (!hasRgbData && settings.theme === 'original') {
      settings.theme = 'silver';
    }

    // Detail slider applies live to custom photo & video
    const canAdjustDetail = activeMode === 'photo' || activeMode === 'video';
    ui.detailSlider.disabled = !canAdjustDetail;
    ui.detailRow.classList.toggle('is-disabled', !canAdjustDetail);
    ui.detailSlider.value = String(settings.detail);
    ui.detailValue.textContent = canAdjustDetail ? String(settings.detail) : `${COLS}`;

    // Sync chips
    ui.themeGroup.querySelectorAll('.chip').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.theme === settings.theme);
    });
    ui.rampGroup.querySelectorAll('.chip').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.ramp === settings.ramp);
    });

    // Sync sliders & toggles
    ui.brightnessSlider.value = String(settings.brightness);
    ui.brightnessValue.textContent = (settings.brightness > 0 ? '+' : '') + settings.brightness;
    ui.contrastSlider.value = String(settings.contrast);
    ui.contrastValue.textContent = settings.contrast.toFixed(2);
    ui.thresholdSlider.value = String(settings.threshold);
    ui.thresholdValue.textContent = String(settings.threshold);
    ui.glowSlider.value = String(settings.glow);
    ui.glowValue.textContent = `${settings.glow}%`;
    ui.invertToggle.checked = settings.invert;
    ui.zoomToggle.checked = settings.zoomEnabled;
    ui.motionToggle.checked = settings.motionEnabled;
  }

  function bindUIEvents() {
    ui.quickUploadBtn.addEventListener('click', () => setPanelOpen(true));
    ui.panelToggleBtn.addEventListener('click', () => setPanelOpen(!ui.panel.classList.contains('is-open')));
    ui.panelCloseBtn.addEventListener('click', () => setPanelOpen(false));

    ui.uploadPhotoBtn.addEventListener('click', () => {
      ui.photoInput.value = '';
      ui.photoInput.click();
    });
    ui.uploadVideoBtn.addEventListener('click', () => {
      ui.videoInput.value = '';
      ui.videoInput.click();
    });

    ui.photoInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) loadCustomPhotoFile(file);
    });
    ui.videoInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) loadCustomVideoFile(file);
    });

    ui.resetDefaultBtn.addEventListener('click', resetToDefault);
    ui.replayBtn.addEventListener('click', () => {
      if (activeMode === 'video' && videoEl) {
        videoEl.currentTime = 0;
        videoEl.play().catch(() => {});
      }
      restartTimeline();
      showToast('Replaying intro animation');
    });

    // Video controls
    ui.videoPlayBtn.addEventListener('click', toggleVideoPlayback);
    ui.videoMuteBtn.addEventListener('click', () => {
      if (!videoEl) return;
      videoEl.muted = !videoEl.muted;
      updateVideoControlsUI();
    });
    ui.videoLoopBtn.addEventListener('click', () => {
      if (!videoEl) return;
      videoEl.loop = !videoEl.loop;
      updateVideoControlsUI();
    });
    ui.videoSpeed.addEventListener('change', () => {
      if (!videoEl) return;
      videoEl.playbackRate = Number(ui.videoSpeed.value) || 1;
    });
    ui.videoSeek.addEventListener('pointerdown', () => { isSeekingVideo = true; });
    ui.videoSeek.addEventListener('pointerup', () => { isSeekingVideo = false; });
    ui.videoSeek.addEventListener('input', () => {
      if (!videoEl || !Number.isFinite(videoEl.duration) || videoEl.duration <= 0) return;
      const t = (Number(ui.videoSeek.value) / 100) * videoEl.duration;
      videoEl.currentTime = t;
      ui.videoTime.textContent = `${formatTime(t)} / ${formatTime(videoEl.duration)}`;
    });

    // Theme & Ramp chips
    ui.themeGroup.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip || chip.disabled) return;
      settings.theme = chip.dataset.theme;
      saveSettings();
      updateUIState();
    });

    ui.rampGroup.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      settings.ramp = chip.dataset.ramp;
      recomputePhotoTones();
      saveSettings();
      updateUIState();
    });

    // Detail slider (re-samples custom photo or resizes video grid)
    let detailTimer = null;
    ui.detailSlider.addEventListener('input', () => {
      settings.detail = Number(ui.detailSlider.value);
      ui.detailValue.textContent = String(settings.detail);
      clearTimeout(detailTimer);
      detailTimer = setTimeout(() => {
        if (activeMode === 'photo' && customImage) {
          sampleCustomPhoto(customImage, false);
        } else if (activeMode === 'video') {
          resizeVideoGrid();
        }
        saveSettings();
      }, 60);
    });

    ui.brightnessSlider.addEventListener('input', () => {
      settings.brightness = Number(ui.brightnessSlider.value);
      ui.brightnessValue.textContent = (settings.brightness > 0 ? '+' : '') + settings.brightness;
      recomputePhotoTones();
      saveSettings();
    });

    ui.contrastSlider.addEventListener('input', () => {
      settings.contrast = Number(ui.contrastSlider.value);
      ui.contrastValue.textContent = settings.contrast.toFixed(2);
      recomputePhotoTones();
      saveSettings();
    });

    ui.thresholdSlider.addEventListener('input', () => {
      settings.threshold = Number(ui.thresholdSlider.value);
      ui.thresholdValue.textContent = String(settings.threshold);
      recomputePhotoTones();
      saveSettings();
    });

    ui.glowSlider.addEventListener('input', () => {
      settings.glow = Number(ui.glowSlider.value);
      ui.glowValue.textContent = `${settings.glow}%`;
      saveSettings();
    });

    ui.invertToggle.addEventListener('change', () => {
      settings.invert = ui.invertToggle.checked;
      recomputePhotoTones();
      saveSettings();
    });

    ui.zoomToggle.addEventListener('change', () => {
      settings.zoomEnabled = ui.zoomToggle.checked;
      saveSettings();
    });

    ui.motionToggle.addEventListener('change', () => {
      settings.motionEnabled = ui.motionToggle.checked;
      saveSettings();
    });

    ui.snapshotBtn.addEventListener('click', saveSnapshotPng);
    ui.exportDataBtn.addEventListener('click', exportPortraitDataJs);

    ui.resetSettingsBtn.addEventListener('click', () => {
      settings = { ...DEFAULT_SETTINGS };
      if (!hasRgbData && settings.theme === 'original') settings.theme = 'silver';
      saveSettings();
      if (activeMode === 'photo' && customImage) {
        sampleCustomPhoto(customImage, false);
      } else if (activeMode === 'video') {
        resizeVideoGrid();
      }
      updateUIState();
      showToast('Reset visual adjustments');
    });

    // Global Drag & Drop
    let dragDepth = 0;
    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
        dragDepth++;
        ui.dropOverlay.classList.add('is-visible');
      }
    });
    window.addEventListener('dragover', (e) => {
      e.preventDefault();
    });
    window.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) {
        ui.dropOverlay.classList.remove('is-visible');
      }
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragDepth = 0;
      ui.dropOverlay.classList.remove('is-visible');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file) return;
      if (file.type.startsWith('image/')) {
        loadCustomPhotoFile(file);
      } else if (file.type.startsWith('video/')) {
        loadCustomVideoFile(file);
      } else {
        showToast('Please drop an image or video file.');
      }
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      const key = e.key.toLowerCase();
      if (key === 'u' || key === 'm') {
        setPanelOpen(!ui.panel.classList.contains('is-open'));
      } else if (key === 'escape') {
        setPanelOpen(false);
      } else if (key === 'r') {
        if (activeMode === 'video' && videoEl) {
          videoEl.currentTime = 0;
          videoEl.play().catch(() => {});
        }
        restartTimeline();
      } else if (e.code === 'Space' && activeMode === 'video') {
        e.preventDefault();
        toggleVideoPlayback();
      }
    });
  }

  // =========================================================================
  // 8. INIT & OPTIONAL INSPECTION HOOK
  // =========================================================================
  window.addEventListener('resize', () => camera.resize());
  bindUIEvents();

  if (DEFAULT_DATA) {
    loadPortraitData(DEFAULT_DATA);
  } else {
    camera.resize();
    updateUIState();
    setPanelOpen(true);
  }

  // Non-intrusive inspection hook
  window.__WALLPAPER__ = {
    setElapsed(t) { manualElapsed = t; },
    clearElapsed() { manualElapsed = null; startTime = performance.now(); },
    setBlink(b) { eyeSystem.forcedBlink = b; },
    setCursor(x, y) { cursor.onMove(x, y); },
    clearCursor() { cursor.onLeave(); },
    openPanel(open) { setPanelOpen(Boolean(open)); },
    getStats() {
      return {
        mode: activeMode,
        cells: N,
        cols: COLS,
        rows: ROWS,
        scale: camera.scale,
        zoomProgress: camera.zoomProgress,
        blink: eyeSystem.blink,
        gazeX: eyeSystem.gazeX,
        gazeY: eyeSystem.gazeY,
        theme: settings.theme,
        ramp: settings.ramp,
      };
    },
  };

  const params = new URLSearchParams(window.location.search);
  if (params.has('_t')) {
    manualElapsed = parseFloat(params.get('_t')) || 0;
  }
  if (params.has('_blink')) {
    eyeSystem.forcedBlink = clamp(parseFloat(params.get('_blink')) || 0, 0, 1);
  }
  if (params.has('_cx') && params.has('_cy')) {
    cursor.onMove(parseFloat(params.get('_cx')) * window.innerWidth, parseFloat(params.get('_cy')) * window.innerHeight);
  }

  requestAnimationFrame(renderFrame);
})();
