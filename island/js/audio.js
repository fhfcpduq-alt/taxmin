/* 모닥불 섬 — audio.js (사운드 섹터)
 * 오디오 파일 없이 WebAudio로 전부 절차 생성한다: 환경음 층 · 효과음 · 생성형 음악.
 *
 * 구조
 *   build(ctx)  : "주어진 AudioContext에 그래프를 만든다" → 엔진 E. 실시간 AudioContext와
 *                 OfflineAudioContext(검수용 렌더링) 둘 다 같은 코드로 돌아간다.
 *   G.audio     : SPEC 7장 계약(init / unlock / setVolume / update / setScene) + 검수용 _debugRender.
 *
 * 믹스
 *   효과음 버스 ┐
 *   환경음 버스 ┼→ 컴프레서(리미터 역할) → 보정 → 소프트 클립(절대 1.0을 넘지 않음) → 음소거 게인 → 출력
 *   음악 버스   ┘
 *   환경음: [파도·새·풀벌레·비] → 바깥 묶음(실내면 로우패스+감쇠) / [모닥불·지붕 빗소리]는 직접.
 */
(function () {
  'use strict';
  const G = (window.G = window.G || {});
  const AC = window.AudioContext || window.webkitAudioContext;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const volCurve = (v) => Math.pow(clamp(v, 0, 1), 1.5); // 슬라이더 → 체감에 가까운 게인

  /* 시드 고정 난수(검수 렌더링이 매번 같은 결과가 나오게) */
  function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ───────── 버스 음량(검수 수치로 맞춘 값) ───────── */
  const SFX_GAIN = 0.85;
  const AMB_GAIN = 0.9; // 환경음은 효과음 볼륨을 따른다
  const MUS_GAIN = 0.85;
  const COMP_TRIM = 0.734; // 컴프레서의 자동 메이크업 게인을 되돌려 작은 소리는 그대로(이득 1) 지나가게

  /* 효과음별 음량 보정(1 = 그대로) */
  const LEVEL = { step: 0.3, treefall: 0.9, rockbreak: 0.95, chop: 0.95, hit: 0.95, fuel: 0.85, howl: 0.15 }; // howl: 멀리서 들리는 소리라 일부러 작게
  /* 같은 소리의 최소 간격(초) */
  const MIN_GAP = { step: 0.11, bark: 0.12, meow: 0.2, purr: 0.4, quest: 0.3, catch: 0.3, howl: 8, quack: 0.3 };
  const NAMES = ['step', 'chop', 'treefall', 'mine', 'rockbreak', 'pick', 'splash', 'cast', 'bite', 'reel', 'catch', 'bow', 'hit', 'puff',
    'craft', 'cook', 'eat', 'place', 'pickup', 'build', 'ui', 'open', 'close', 'error', 'quest', 'sleep', 'wake', 'bark', 'meow', 'purr', 'heart', 'door',
    'fuel', 'howl', 'quack', 'trap']; // 2차 확장(SPEC 10.6)
  /* 계약에 없는 이름으로 불리는 소리 → 가장 가까운 기존 소리 (game.js가 늑대에 놀랄 때 'hurt'를 부른다) */
  const ALIAS = { hurt: 'hit' };

  /* ───────── 미리 계산해 두는 소리 재료 (샘플레이트별 1회) ───────── */
  const DATA = {};
  function getData(sr) {
    if (DATA[sr]) return DATA[sr];
    const rnd = mulberry(20240607);
    const X = Math.floor(sr * 0.08); // 반복 이음매를 감추는 크로스페이드 길이

    function normRms(a, target) {
      let s = 0;
      for (let i = 0; i < a.length; i++) s += a[i] * a[i];
      const k = target / Math.sqrt(s / a.length || 1);
      for (let i = 0; i < a.length; i++) a[i] *= k;
      return a;
    }
    function normPeak(a, target) {
      let p = 0;
      for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > p) p = v; }
      const k = target / (p || 1);
      for (let i = 0; i < a.length; i++) a[i] *= k;
      return a;
    }
    /* 끝과 처음이 매끄럽게 이어지는 잡음 */
    function loopable(len, fill) {
      const raw = new Float32Array(len + X);
      fill(raw);
      const out = new Float32Array(len);
      out.set(raw.subarray(0, len));
      for (let i = 0; i < X; i++) {
        const k = i / X;
        out[i] = raw[i] * Math.sqrt(k) + raw[len + i] * Math.sqrt(1 - k);
      }
      return out;
    }

    // 흰 잡음
    const white = new Float32Array(Math.floor(sr * 2.3));
    for (let i = 0; i < white.length; i++) white[i] = rnd() * 2 - 1;
    normRms(white, 0.25);

    // 분홍 잡음(폴 켈렛 근사)
    const pink = normRms(loopable(Math.floor(sr * 3.7), (a) => {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < a.length; i++) {
        const w = rnd() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        a[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
        b6 = w * 0.115926;
      }
    }), 0.25);

    // 갈색 잡음(낮게 웅웅)
    const brown = normRms(loopable(Math.floor(sr * 4.9), (a) => {
      let b = 0;
      for (let i = 0; i < a.length; i++) { b = (b + 0.02 * (rnd() * 2 - 1)) / 1.02; a[i] = b; }
    }), 0.25);

    // 모닥불 타닥: 불규칙한 짧은 잡음 터짐 + 가끔 굵은 "탁"
    const crackle = new Float32Array(Math.floor(sr * 7.3));
    (function () {
      const len = crackle.length;
      let t = 0;
      for (;;) {
        t += (-Math.log(1 - rnd()) / 8.5) * sr;
        if (t >= len) break;
        const start = Math.floor(t);
        const amp = 0.04 + Math.pow(rnd(), 4) * 0.96;
        const tau = (0.0003 + rnd() * 0.0025) * sr;
        const n = Math.floor(tau * 7);
        let prev = 0;
        for (let i = 0; i < n; i++) {
          const w = rnd() * 2 - 1;
          crackle[(start + i) % len] += amp * (w - prev * 0.6) * Math.exp(-i / tau);
          prev = w;
        }
        if (amp > 0.45) {
          const f = 160 + rnd() * 300, tt = 0.012 * sr, m = Math.floor(tt * 5);
          for (let i = 0; i < m; i++) crackle[(start + i) % len] += amp * 0.45 * Math.sin((2 * Math.PI * f * i) / sr) * Math.exp(-i / tt);
        }
      }
      normPeak(crackle, 0.9);
    })();

    // 빗방울 톡톡(천막·지붕에 떨어지는 소리): 짧게 줄어드는 사인 알갱이
    const patter = new Float32Array(Math.floor(sr * 5.1));
    (function () {
      const len = patter.length;
      let t = 0;
      for (;;) {
        t += (-Math.log(1 - rnd()) / 38) * sr;
        if (t >= len) break;
        const start = Math.floor(t);
        const amp = 0.12 + Math.pow(rnd(), 2) * 0.88;
        const f = 320 + rnd() * 1500, ph = rnd() * 6.283;
        const tau = (0.004 + rnd() * 0.012) * sr, n = Math.floor(tau * 6);
        for (let i = 0; i < n; i++) {
          patter[(start + i) % len] += amp * Math.sin((2 * Math.PI * f * i) / sr + ph) * Math.exp(-i / tau) * Math.min(1, i / 12);
        }
      }
      normPeak(patter, 0.9);
    })();

    // 풀벌레: 높은 음의 규칙적인 찌르르(3.2초 주기로 정확히 반복)
    const cricket = new Float32Array(Math.round(sr * 3.2));
    (function () {
      const len = cricket.length;
      function chirps(f, period, pulses, plen, gap, amp, off) {
        const count = Math.round(3.2 / period);
        const n = Math.floor(plen * sr);
        for (let k = 0; k < count; k++) {
          for (let j = 0; j < pulses; j++) {
            const s = Math.floor((k * period + off + j * gap) * sr);
            for (let i = 0; i < n; i++) {
              const e = Math.sin((Math.PI * i) / n);
              cricket[(s + i) % len] += amp * e * e * Math.sin((2 * Math.PI * f * (s + i)) / sr);
            }
          }
        }
      }
      chirps(4350, 0.4, 3, 0.022, 0.032, 1, 0.02);
      chirps(5100, 0.64, 4, 0.017, 0.026, 0.5, 0.23);
      // 멀리서 깔리는 가는 떨림
      const n = Math.floor(0.011 * sr);
      for (let k = 0; k < 160; k++) {
        const s = Math.floor(k * 0.02 * sr);
        const a = 0.14 * (0.6 + 0.4 * Math.sin((2 * Math.PI * k * 0.02) / 3.2));
        for (let i = 0; i < n; i++) {
          const e = Math.sin((Math.PI * i) / n);
          cricket[(s + i) % len] += a * e * e * Math.sin((2 * Math.PI * 6800 * (s + i)) / sr);
        }
      }
      normPeak(cricket, 0.9);
    })();

    return (DATA[sr] = { white, pink, brown, crackle, patter, cricket, plucks: {} });
  }

  /* 뜯는 줄 소리(카플러스-스트롱) + 살짝의 사인 울림 → 통기타/칼림바 사이 음색. 음마다 한 번만 계산 */
  function pluckData(sr, midi) {
    const D = getData(sr);
    if (D.plucks[midi]) return D.plucks[midi];
    const f = mtof(midi);
    const N = Math.max(3, Math.round(sr / f + 0.5));
    const T = midi < 52 ? 2.6 : midi < 64 ? 2.2 : 1.8;
    const len = Math.floor(sr * T);
    const out = new Float32Array(len);
    const rnd = mulberry(1000 + midi);
    const line = new Float32Array(N);
    // 부드럽게 뜯기: 저역 통과시킨 잡음으로 줄을 채운다
    let lp = 0, mean = 0;
    const bright = clamp(0.22 + (midi - 40) / 110, 0.22, 0.55);
    for (let i = 0; i < N; i++) { lp += bright * (rnd() * 2 - 1 - lp); line[i] = lp; mean += lp; }
    mean /= N;
    for (let i = 0; i < N; i++) line[i] -= mean;
    const damp = Math.pow(10, (-3 * N) / (sr * T * 0.85));
    const f0 = sr / (N - 0.5); // 이 구현의 평균 필터는 주기를 반 샘플 줄인다(실측으로 확인)
    let idx = 0;
    for (let i = 0; i < len; i++) {
      const nx = idx + 1 === N ? 0 : idx + 1;
      const y = line[idx];
      line[idx] = damp * 0.5 * (y + line[nx]);
      idx = nx;
      out[i] = y;
    }
    let p = 0;
    for (let i = 0; i < len; i++) { const v = Math.abs(out[i]); if (v > p) p = v; }
    const k = 0.7 / (p || 1);
    const fadeIn = Math.floor(sr * 0.0015), fadeOut = Math.floor(sr * 0.08);
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      let v = out[i] * k + 0.26 * Math.sin(2 * Math.PI * f0 * t) * Math.exp(-t * 4.5);
      if (i < fadeIn) v *= i / fadeIn;
      if (i > len - fadeOut) v *= (len - i) / fadeOut;
      out[i] = v;
    }
    return (D.plucks[midi] = { data: out, rate: f / f0 });
  }

  /* ───────── 음악 재료 ───────── */
  const SC = [0, 2, 4, 7, 9]; // 장조 펜타토닉 (솔 라 시 레 미)
  // land: 그 화음에서 편안하게 내려앉는 펜타토닉 음(0=솔 1=라 2=시 3=레 4=미)
  const CH = {
    G: { bass: 43, pad: [55, 62, 71], land: [0, 2, 3] },
    Em: { bass: 40, pad: [52, 59, 67], land: [4, 0, 2] },
    C: { bass: 48, pad: [55, 60, 64], land: [4, 0, 3] },
    D: { bass: 50, pad: [57, 62, 67], land: [3, 1, 0] }, // sus4: 펜타토닉과 부딪히지 않게
    Am: { bass: 45, pad: [57, 60, 64], land: [1, 4, 0] },
  };
  const PROG_DAY = [['G', 'Em', 'C', 'D'], ['G', 'C', 'G', 'D'], ['C', 'G', 'Em', 'D'], ['G', 'D', 'Em', 'C'], ['Em', 'C', 'G', 'G']];
  const PROG_NIGHT = [['Em', 'C', 'G', 'D'], ['Em', 'G', 'C', 'C'], ['Am', 'Em', 'C', 'G'], ['C', 'Em', 'Am', 'Em']];

  /* ═════════ 엔진: 주어진 컨텍스트에 그래프를 만든다 ═════════ */
  function build(ctx, seed, live) {
    const sr = ctx.sampleRate;
    const rnd = mulberry(seed || 1);
    const rand = (a, b) => a + rnd() * (b - a);
    const randi = (a, b) => Math.floor(a + rnd() * (b - a + 1));
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const D = getData(sr);
    const E = { ctx, notes: 0, voices: 0 };

    const bufs = {};
    function buf(name) {
      if (bufs[name]) return bufs[name];
      const a = D[name];
      const b = ctx.createBuffer(1, a.length, sr);
      b.getChannelData(0).set(a);
      return (bufs[name] = b);
    }
    function gainNode(v) { const g = ctx.createGain(); g.gain.value = v; return g; }
    function biquad(type, f, q) {
      const b = ctx.createBiquadFilter();
      b.type = type; b.frequency.value = Math.min(f, sr * 0.45); b.Q.value = q == null ? 0.707 : q;
      return b;
    }
    function panner(p) {
      if (!ctx.createStereoPanner) return gainNode(1);
      const n = ctx.createStereoPanner(); n.pan.value = p; return n;
    }
    function chain() { for (let i = 0; i < arguments.length - 1; i++) arguments[i].connect(arguments[i + 1]); return arguments[arguments.length - 1]; }

    /* ── 마스터 체인 ── */
    const sfxBus = gainNode(0), ambBus = gainNode(0), musBus = gainNode(0);
    const pre = gainNode(1);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -7; comp.knee.value = 6; comp.ratio.value = 12; comp.attack.value = 0.003; comp.release.value = 0.22;
    const trim = gainNode(COMP_TRIM);
    // 소프트 클립: |x|<=0.7은 그대로, 그 위는 둥글게 눌러 0.98을 넘지 못한다(입력 ±2까지 받도록 0.5배 후 통과)
    const half = gainNode(0.5);
    const clip = ctx.createWaveShaper();
    (function () {
      const n = 4097, c = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = ((i / (n - 1)) * 2 - 1) * 2, ax = Math.abs(x);
        const y = ax <= 0.7 ? ax : 0.7 + 0.28 * Math.tanh((ax - 0.7) / 0.28);
        c[i] = x < 0 ? -y : y;
      }
      clip.curve = c;
    })();
    const out = gainNode(1);
    sfxBus.connect(pre); ambBus.connect(pre); musBus.connect(pre);
    chain(pre, comp, trim, half, clip, out, ctx.destination);

    /* ── 공용 합성 도구 ── */
    function ramp(param, pts, t) { // pts: [[지난 시간, 값], ...]
      param.setValueAtTime(pts[0][1], t + pts[0][0]);
      for (let i = 1; i < pts.length; i++) param.exponentialRampToValueAtTime(Math.max(1, pts[i][1]), t + pts[i][0]);
    }
    function envelope(g, t, o) {
      const a = o.a != null ? o.a : 0.004, v = o.vol, dur = o.dur;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + a);
      if (o.sus) { // 유지형: 일정하게 가다가 rel 동안 사라짐
        const rel = Math.min(o.rel || 0.03, dur - a);
        g.gain.setValueAtTime(v, t + dur - rel);
        g.gain.linearRampToValueAtTime(0, t + dur);
      } else { // 뜯는형: 바로 줄어듦
        g.gain.exponentialRampToValueAtTime(Math.max(1e-4, v * 0.003), t + dur);
        g.gain.linearRampToValueAtTime(0, t + dur + 0.012);
      }
    }
    function throughFilters(src, g, filt, t) {
      if (!filt) { src.connect(g); return; }
      const list = Array.isArray(filt) ? filt : [filt];
      for (const fo of list) {
        const b = biquad(fo.type || 'bandpass', fo.f || (fo.pts && fo.pts[0][1]) || 1000, fo.q);
        if (fo.pts) ramp(b.frequency, fo.pts, t);
        else if (fo.f2) { b.frequency.setValueAtTime(fo.f, t); b.frequency.exponentialRampToValueAtTime(fo.f2, t + (fo.glide || 0.1)); }
        src.connect(b);
        if (fo.gain != null) { const gg = gainNode(fo.gain); b.connect(gg); gg.connect(g); } else b.connect(g);
      }
    }
    /* 음정 있는 소리. o: {type, f, f2, glide, pts, dur, vol, a, sus, rel, vib:{rate,depth,delay}, filt} */
    function tone(dest, t, o) {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = o.type || 'square';
      if (o.pts) ramp(osc.frequency, o.pts, t);
      else {
        osc.frequency.setValueAtTime(o.f, t);
        if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || o.dur));
      }
      const end = t + o.dur + 0.03;
      if (o.vib) {
        const l = ctx.createOscillator(), lg = gainNode(o.vib.depth);
        l.frequency.value = o.vib.rate;
        l.connect(lg); lg.connect(osc.frequency);
        l.start(t + (o.vib.delay || 0)); l.stop(end);
      }
      throughFilters(osc, g, o.filt, t);
      envelope(g, t, o);
      g.connect(dest);
      osc.start(t); osc.stop(end);
    }
    /* 잡음 소리. o: {buf, dur, vol, a, sus, rel, type, f, f2, glide, q, rate} */
    function noise(dest, t, o) {
      const src = ctx.createBufferSource(), g = ctx.createGain();
      const b = buf(o.buf || 'white');
      src.buffer = b; src.loop = true;
      if (o.rate) src.playbackRate.value = o.rate;
      throughFilters(src, g, o.type ? { type: o.type, f: o.f, f2: o.f2, glide: o.glide || o.dur, q: o.q } : null, t);
      envelope(g, t, o);
      g.connect(dest);
      src.start(t, rnd() * (b.duration - 0.05)); src.stop(t + o.dur + 0.03);
    }
    /* 칩튠 음 하나: 사각파(얇게) + 삼각파(몸통) */
    function chip(dest, t, f, dur, vol) {
      tone(dest, t, { type: 'square', f, dur: dur * 0.8, vol: vol * 0.3 });
      tone(dest, t, { type: 'triangle', f, dur, vol });
    }

    /* ═════ 효과음 ═════ (t=시작 시각, o=출력 노드, p=음높이 배율) */
    const SFX = {
      step(t, o, p) { // 풀 밟기: 아주 작게 사박
        noise(o, t, { buf: 'pink', dur: 0.1, vol: 0.9, a: 0.015, type: 'bandpass', f: 2600 * p, f2: 1400 * p, q: 0.9 });
        tone(o, t, { type: 'sine', f: 100 * p, f2: 60, dur: 0.06, vol: 0.3 });
      },
      chop(t, o, p) { // 도끼질: 탁
        noise(o, t, { dur: 0.09, vol: 0.9, a: 0.001, type: 'lowpass', f: 2600, f2: 500 });
        tone(o, t, { type: 'triangle', f: 215 * p, f2: 95, dur: 0.12, vol: 0.5 });
        tone(o, t, { type: 'square', f: 900 * p, f2: 300, dur: 0.03, vol: 0.07 });
      },
      treefall(t, o) { // 끼이익 → 쏴아 → 쿵
        tone(o, t, { type: 'sawtooth', pts: [[0, 150], [0.3, 100], [0.52, 72]], dur: 0.52, vol: 0.5, sus: true, a: 0.05, rel: 0.1,
          vib: { rate: 27, depth: 14 }, filt: { type: 'bandpass', f: 750, q: 3 } });
        noise(o, t + 0.1, { buf: 'pink', dur: 0.5, vol: 0.55, a: 0.3, type: 'bandpass', f: 3200, f2: 1400, q: 0.7 });
        tone(o, t + 0.56, { type: 'sine', f: 115, f2: 42, dur: 0.3, vol: 0.42 });
        noise(o, t + 0.56, { buf: 'pink', dur: 0.22, vol: 0.65, a: 0.002, type: 'lowpass', f: 420 });
        noise(o, t + 0.6, { dur: 0.28, vol: 0.2, a: 0.02, type: 'highpass', f: 3000 });
      },
      mine(t, o, p) { // 곡괭이: 깡
        tone(o, t, { type: 'square', f: 1760 * p, dur: 0.06, vol: 0.07 });
        tone(o, t, { type: 'triangle', f: 2640 * p, dur: 0.13, vol: 0.14 });
        tone(o, t, { type: 'sine', f: 3520 * p, dur: 0.2, vol: 0.06 });
        noise(o, t, { dur: 0.03, vol: 0.5, a: 0.001, type: 'highpass', f: 4000 });
        tone(o, t, { type: 'triangle', f: 170, f2: 90, dur: 0.06, vol: 0.3 });
      },
      rockbreak(t, o) { // 바위가 와르르
        noise(o, t, { buf: 'pink', dur: 0.34, vol: 0.8, a: 0.003, type: 'lowpass', f: 1000, f2: 260 });
        for (let i = 0; i < 5; i++) {
          noise(o, t + 0.03 + i * 0.045 + rnd() * 0.02, { dur: 0.035, vol: 0.5 - i * 0.07, a: 0.001, type: 'bandpass', f: 2200 - i * 260, q: 1.5 });
        }
        tone(o, t, { type: 'sine', f: 125, f2: 45, dur: 0.26, vol: 0.36 });
        tone(o, t, { type: 'square', f: 420, f2: 120, dur: 0.08, vol: 0.06 });
      },
      pick(t, o, p) { // 줍기/따기: 뽁
        tone(o, t, { type: 'triangle', f: 520 * p, f2: 900 * p, dur: 0.09, vol: 0.32 });
        tone(o, t, { type: 'square', f: 1040 * p, f2: 1800 * p, dur: 0.05, vol: 0.04 });
        noise(o, t, { buf: 'pink', dur: 0.04, vol: 0.25, type: 'bandpass', f: 3200, q: 1 });
      },
      splash(t, o, p) { // 첨벙
        noise(o, t, { dur: 0.4, vol: 0.75, a: 0.008, type: 'bandpass', f: 800, f2: 2800, glide: 0.12, q: 0.8 });
        noise(o, t, { buf: 'pink', dur: 0.26, vol: 0.9, a: 0.004, type: 'lowpass', f: 650 });
        tone(o, t, { type: 'sine', f: 430 * p, f2: 140, dur: 0.15, vol: 0.34 });
        tone(o, t + 0.19, { type: 'sine', f: 900, f2: 1500, dur: 0.045, vol: 0.09 });
        tone(o, t + 0.28, { type: 'sine', f: 1200, f2: 1900, dur: 0.04, vol: 0.07 });
      },
      cast(t, o) { // 낚싯대 던지기: 휘익 … 퐁
        noise(o, t, { dur: 0.24, vol: 0.5, a: 0.13, type: 'bandpass', f: 500, f2: 3400, q: 1.6 });
        tone(o, t, { type: 'sine', f: 700, f2: 1500, dur: 0.2, vol: 0.05, a: 0.1 });
        tone(o, t + 0.36, { type: 'sine', f: 540, f2: 190, dur: 0.1, vol: 0.26 });
        noise(o, t + 0.36, { dur: 0.06, vol: 0.25, type: 'bandpass', f: 1500, q: 1 });
      },
      bite(t, o) { // 입질: 삐빅!
        chip(o, t, 1318.5, 0.06, 0.2);
        chip(o, t + 0.075, 1760, 0.11, 0.22);
      },
      reel(t, o, p) { // 릴 감기: 따르륵
        for (let i = 0; i < 6; i++) {
          tone(o, t + i * 0.038, { type: 'square', f: (700 + i * 90) * p, dur: 0.024, vol: 0.1 });
          noise(o, t + i * 0.038, { dur: 0.014, vol: 0.4, a: 0.001, type: 'highpass', f: 3000 });
        }
      },
      catch(t, o) { // 잡았다: 짧은 상승 아르페지오
        const n = [523.25, 659.25, 783.99, 1046.5];
        for (let i = 0; i < 4; i++) chip(o, t + i * 0.075, n[i], i === 3 ? 0.45 : 0.16, 0.2);
        tone(o, t + 0.3, { type: 'sine', f: 2093, dur: 0.3, vol: 0.05 });
        tone(o, t + 0.36, { type: 'sine', f: 3136, dur: 0.28, vol: 0.035 });
        noise(o, t, { dur: 0.12, vol: 0.2, a: 0.004, type: 'bandpass', f: 1200, f2: 2600, q: 1 });
      },
      bow(t, o, p) { // 활: 팅 + 바람
        tone(o, t, { type: 'triangle', f: 250 * p, f2: 150 * p, dur: 0.22, vol: 0.34, vib: { rate: 46, depth: 26 } });
        noise(o, t, { dur: 0.17, vol: 0.4, a: 0.012, type: 'bandpass', f: 2600, f2: 900, q: 1 });
        tone(o, t, { type: 'square', f: 620, f2: 200, dur: 0.03, vol: 0.05 });
      },
      hit(t, o, p) { // 맞음: 톡
        tone(o, t, { type: 'square', f: 340 * p, f2: 110, dur: 0.07, vol: 0.1 });
        noise(o, t, { dur: 0.06, vol: 0.8, a: 0.001, type: 'lowpass', f: 1800 });
        tone(o, t, { type: 'triangle', f: 185, f2: 80, dur: 0.1, vol: 0.34 });
      },
      puff(t, o) { // 연기 폭
        noise(o, t, { buf: 'pink', dur: 0.32, vol: 0.8, a: 0.03, type: 'lowpass', f: 1600, f2: 300 });
        tone(o, t, { type: 'sine', f: 270, f2: 120, dur: 0.2, vol: 0.16 });
        tone(o, t + 0.1, { type: 'sine', f: 1568, dur: 0.14, vol: 0.04 });
      },
      craft(t, o) { // 뚝딱 + 딩
        for (let i = 0; i < 2; i++) {
          noise(o, t + i * 0.11, { dur: 0.04, vol: 0.6, a: 0.001, type: 'bandpass', f: 1400, q: 2 });
          tone(o, t + i * 0.11, { type: 'triangle', f: 330 + i * 40, f2: 250, dur: 0.06, vol: 0.34 });
        }
        chip(o, t + 0.24, 987.77, 0.3, 0.2);
        tone(o, t + 0.31, { type: 'sine', f: 1480, dur: 0.32, vol: 0.14 });
      },
      cook(t, o) { // 지글지글 + 보글 + 땡
        noise(o, t, { dur: 0.55, vol: 0.2, a: 0.05, sus: true, rel: 0.3, type: 'highpass', f: 3500 });
        tone(o, t + 0.08, { type: 'sine', f: 380, f2: 620, dur: 0.055, vol: 0.16 });
        tone(o, t + 0.2, { type: 'sine', f: 460, f2: 760, dur: 0.055, vol: 0.16 });
        tone(o, t + 0.33, { type: 'sine', f: 420, f2: 700, dur: 0.055, vol: 0.14 });
        chip(o, t + 0.44, 1318.5, 0.28, 0.13);
      },
      eat(t, o) { // 냠냠 꿀꺽
        for (let i = 0; i < 3; i++) {
          noise(o, t + i * 0.13, { buf: 'pink', dur: 0.075, vol: 0.9, a: 0.004, type: 'bandpass', f: 950, f2: 500, q: 1.2 });
          tone(o, t + i * 0.13, { type: 'square', f: 225, f2: 150, dur: 0.05, vol: 0.07 });
        }
        tone(o, t + 0.41, { type: 'sine', pts: [[0, 240], [0.05, 170], [0.11, 310]], dur: 0.13, vol: 0.2 });
      },
      place(t, o) { // 가구 놓기: 쿵 + 띵
        tone(o, t, { type: 'sine', f: 175, f2: 85, dur: 0.13, vol: 0.5 });
        noise(o, t, { buf: 'pink', dur: 0.08, vol: 0.55, a: 0.002, type: 'lowpass', f: 520 });
        tone(o, t + 0.03, { type: 'triangle', f: 659.25, dur: 0.08, vol: 0.13 });
        tone(o, t + 0.09, { type: 'triangle', f: 880, dur: 0.13, vol: 0.14 });
      },
      pickup(t, o, p) { // 회수/획득: 띠딩
        tone(o, t, { type: 'square', f: 660 * p, f2: 990 * p, dur: 0.06, vol: 0.07 });
        tone(o, t, { type: 'triangle', f: 660 * p, f2: 990 * p, dur: 0.07, vol: 0.22 });
        chip(o, t + 0.07, 1320 * p, 0.13, 0.19);
      },
      build(t, o) { // 집 짓기: 망치질 셋 + 완성 화음
        for (let i = 0; i < 3; i++) {
          noise(o, t + i * 0.14, { dur: 0.045, vol: 0.6, a: 0.001, type: 'bandpass', f: 1000, q: 1.5 });
          tone(o, t + i * 0.14, { type: 'triangle', f: 270, f2: 180, dur: 0.08, vol: 0.4 });
        }
        const n = [523.25, 659.25, 783.99];
        for (let i = 0; i < 3; i++) chip(o, t + 0.46 + i * 0.065, n[i], 0.5, 0.15);
        tone(o, t + 0.46, { type: 'triangle', f: 196, dur: 0.55, vol: 0.2 });
      },
      ui(t, o, p) { // 버튼 틱
        tone(o, t, { type: 'square', f: 880 * p, dur: 0.05, vol: 0.06 });
        tone(o, t, { type: 'triangle', f: 1320 * p, dur: 0.09, vol: 0.15 });
      },
      open(t, o) { // 패널 열기: 올라가는 두 음
        chip(o, t, 587.33, 0.08, 0.17);
        chip(o, t + 0.07, 880, 0.17, 0.18);
        noise(o, t, { buf: 'pink', dur: 0.13, vol: 0.25, a: 0.05, type: 'bandpass', f: 2500, f2: 4200, q: 1 });
      },
      close(t, o) { // 패널 닫기: 내려가는 두 음
        chip(o, t, 880, 0.08, 0.16);
        chip(o, t + 0.07, 587.33, 0.16, 0.17);
        noise(o, t, { buf: 'pink', dur: 0.13, vol: 0.22, a: 0.02, type: 'bandpass', f: 4000, f2: 2000, q: 1 });
      },
      error(t, o) { // 안 돼요: 부드러운 낮은 두 음
        const lp = { type: 'lowpass', f: 900, q: 0.7 };
        tone(o, t, { type: 'square', f: 196, dur: 0.1, vol: 0.07, sus: true, rel: 0.03, filt: lp });
        tone(o, t, { type: 'triangle', f: 196, dur: 0.1, vol: 0.13, sus: true, rel: 0.03 });
        tone(o, t + 0.13, { type: 'square', f: 164.8, dur: 0.16, vol: 0.07, sus: true, rel: 0.06, filt: lp });
        tone(o, t + 0.13, { type: 'triangle', f: 164.8, dur: 0.16, vol: 0.13, sus: true, rel: 0.06 });
      },
      quest(t, o) { // 수첩 달성: 상승 아르페지오 + 반짝이는 화음
        const n = [392, 523.25, 659.25, 783.99, 1046.5];
        for (let i = 0; i < 5; i++) chip(o, t + i * 0.085, n[i], 0.2, 0.19);
        for (let i = 1; i < 5; i++) tone(o, t + 0.48, { type: 'triangle', f: n[i], dur: 0.7, vol: 0.085, a: 0.01 });
        const sp = [2093, 2637, 3136, 4186];
        for (let i = 0; i < 4; i++) tone(o, t + 0.5 + i * 0.055, { type: 'sine', f: sp[i], dur: 0.3, vol: 0.04 });
      },
      sleep(t, o) { // 잘 자요: 내려가는 자장가 세 음
        const n = [659.25, 523.25, 392];
        for (let i = 0; i < 3; i++) {
          tone(o, t + i * 0.27, { type: 'sine', f: n[i], dur: 0.55, vol: 0.2, a: 0.03 });
          tone(o, t + i * 0.27, { type: 'triangle', f: n[i] / 2, dur: 0.5, vol: 0.1, a: 0.03 });
        }
      },
      wake(t, o) { // 좋은 아침: 올라가는 네 음 + 새 지저귐
        const n = [392, 523.25, 659.25, 783.99];
        for (let i = 0; i < 4; i++) chip(o, t + i * 0.11, n[i], i === 3 ? 0.34 : 0.15, 0.17);
        tone(o, t + 0.56, { type: 'sine', pts: [[0, 3000], [0.035, 4300], [0.07, 3500]], dur: 0.075, vol: 0.07 });
        tone(o, t + 0.67, { type: 'sine', pts: [[0, 3200], [0.035, 4500], [0.07, 3700]], dur: 0.075, vol: 0.07 });
      },
      bark(t, o, p) { // 강아지: 멍! (가끔 멍멍)
        const one = (tt, f, v) => {
          tone(o, tt, { type: 'sawtooth', pts: [[0, f * 0.72], [0.028, f * 1.28], [0.085, f], [0.155, f * 0.58]], dur: 0.16, vol: v, sus: true, a: 0.008, rel: 0.075,
            filt: [{ type: 'bandpass', f: 950, f2: 760, glide: 0.14, q: 2.2 }, { type: 'bandpass', f: 1900, f2: 1500, glide: 0.14, q: 3, gain: 0.5 }, { type: 'lowpass', f: 420, gain: 0.35 }] });
          noise(o, tt, { dur: 0.07, vol: 0.5 * v, a: 0.004, type: 'bandpass', f: 1400, q: 0.9 });
        };
        const f = 455 * p;
        one(t, f, 0.75);
        if (rnd() < 0.3) one(t + 0.21, f * 1.07, 0.6);
      },
      meow(t, o, p) { // 고양이: 야~옹
        const f = 640 * p;
        tone(o, t, { type: 'sawtooth', pts: [[0, f * 0.82], [0.1, f * 1.22], [0.28, f * 1.12], [0.5, f * 0.76]], dur: 0.52, vol: 0.6, sus: true, a: 0.07, rel: 0.24,
          vib: { rate: 6.5, depth: 11, delay: 0.16 },
          filt: [{ type: 'bandpass', pts: [[0, 620], [0.14, 1150], [0.5, 680]], q: 3 }, { type: 'bandpass', pts: [[0, 2500], [0.16, 1750], [0.5, 1150]], q: 4, gain: 0.55 }] });
        tone(o, t, { type: 'triangle', pts: [[0, f * 0.82], [0.1, f * 1.22], [0.28, f * 1.12], [0.5, f * 0.76]], dur: 0.5, vol: 0.07, sus: true, a: 0.08, rel: 0.25 });
      },
      purr(t, o) { // 고양이 그르릉: 느린 펄스열
        const lp = { type: 'lowpass', f: 520, q: 0.8 };
        tone(o, t, { type: 'sawtooth', f: 27, f2: 25, dur: 0.46, vol: 0.14, sus: true, a: 0.12, rel: 0.14, filt: lp });
        tone(o, t + 0.5, { type: 'sawtooth', f: 23, f2: 22, dur: 0.5, vol: 0.12, sus: true, a: 0.12, rel: 0.2, filt: lp });
        noise(o, t, { buf: 'brown', dur: 1.0, vol: 0.16, a: 0.15, sus: true, rel: 0.3, type: 'lowpass', f: 380 });
      },
      heart(t, o) { // 하트: 맑은 두 음
        tone(o, t, { type: 'sine', f: 1046.5, dur: 0.3, vol: 0.2 });
        tone(o, t, { type: 'triangle', f: 1046.5, dur: 0.1, vol: 0.08 });
        tone(o, t + 0.1, { type: 'sine', f: 1318.5, dur: 0.42, vol: 0.22 });
        tone(o, t + 0.1, { type: 'triangle', f: 1318.5, dur: 0.12, vol: 0.08 });
        tone(o, t + 0.1, { type: 'sine', f: 2637, dur: 0.22, vol: 0.035 });
      },
      door(t, o) { // 문/천막: 끼익 + 탁
        tone(o, t, { type: 'sawtooth', pts: [[0, 285], [0.09, 345], [0.16, 300]], dur: 0.16, vol: 0.4, sus: true, a: 0.03, rel: 0.05,
          vib: { rate: 31, depth: 9 }, filt: { type: 'bandpass', f: 1200, q: 4 } });
        tone(o, t + 0.17, { type: 'sine', f: 155, f2: 80, dur: 0.11, vol: 0.26 });
        noise(o, t + 0.17, { buf: 'pink', dur: 0.07, vol: 0.4, a: 0.002, type: 'lowpass', f: 600 });
        tone(o, t + 0.26, { type: 'square', f: 1400, dur: 0.016, vol: 0.05 });
        noise(o, t + 0.26, { dur: 0.012, vol: 0.2, a: 0.001, type: 'highpass', f: 2500 });
      },
      fuel(t, o, p) { // 장작 넣기: 툭 … 화르륵
        // 장작이 불 위에 떨어짐
        tone(o, t, { type: 'triangle', f: 170 * p, f2: 85, dur: 0.1, vol: 0.5 });
        noise(o, t, { buf: 'pink', dur: 0.07, vol: 0.7, a: 0.002, type: 'lowpass', f: 900, f2: 350 });
        tone(o, t + 0.045, { type: 'triangle', f: 250 * p, f2: 160, dur: 0.05, vol: 0.16 });
        // 불길이 살아남: 낮은 데서 밝게 번지는 잡음 + 따뜻한 몸통. 불길처럼 빠르게 일렁이게(화르륵) 크기를 흔든다
        const fl = gainNode(0.72), lfo = ctx.createOscillator(), lg = gainNode(0.28);
        lfo.frequency.setValueAtTime(19, t); lfo.frequency.linearRampToValueAtTime(11, t + 0.6);
        lfo.connect(lg); lg.connect(fl.gain); fl.connect(o);
        lfo.start(t); lfo.stop(t + 0.75);
        noise(fl, t + 0.07, { buf: 'pink', dur: 0.56, vol: 0.8, a: 0.13, sus: true, rel: 0.34, type: 'bandpass', f: 380, f2: 1300, glide: 0.3, q: 0.7 });
        noise(fl, t + 0.07, { buf: 'pink', dur: 0.5, vol: 0.55, a: 0.11, sus: true, rel: 0.32, type: 'lowpass', f: 420 });
        tone(o, t + 0.07, { type: 'sine', f: 110, f2: 190, glide: 0.25, dur: 0.4, vol: 0.12, a: 0.1 });
        // 불티 타닥
        for (let i = 0; i < 4; i++) {
          noise(o, t + 0.2 + i * 0.085 + rnd() * 0.04, { dur: 0.014, vol: 0.3 - i * 0.04, a: 0.001, type: 'highpass', f: 2200 + rnd() * 1500 });
        }
      },
      howl(t, o, p) { // 멀리서 들리는 늑대 울음: 낮게 시작해 천천히 올랐다가 길게 내려온다
        // 먼 소리: 전체를 저역 통과 + 점점 어두워지는 메아리 네 겹(되먹임 없이 → 꼬리가 남지 않는다)
        const far = gainNode(1), lp = biquad('lowpass', 950, 0.5), pan = panner((rnd() * 2 - 1) * 0.4);
        chain(far, lp, pan, o);
        for (const [d, g, f] of [[0.083, 0.32, 900], [0.151, 0.24, 750], [0.263, 0.17, 620], [0.397, 0.11, 500]]) {
          const dl = ctx.createDelay(1);
          dl.delayTime.value = d;
          chain(lp, dl, biquad('lowpass', f, 0.5), gainNode(g), pan);
        }
        const pts = [[0, 325 * p], [0.18, 365 * p], [0.5, 505 * p], [0.72, 540 * p], [1.15, 512 * p], [1.65, 440 * p], [2.05, 368 * p]];
        const vib = { rate: 5.3, depth: 5, delay: 0.5 };
        tone(far, t, { type: 'triangle', pts, dur: 2.05, vol: 0.4, sus: true, a: 0.25, rel: 0.95, vib });
        tone(far, t, { type: 'sawtooth', pts, dur: 2.05, vol: 0.13, sus: true, a: 0.3, rel: 1.0, vib });
        noise(far, t + 0.04, { buf: 'pink', dur: 1.85, vol: 0.08, a: 0.4, sus: true, rel: 0.9, type: 'bandpass', f: 520, q: 0.8 }); // 숨소리
      },
      quack(t, o, p) { // 오리: 꽤액 또는 꽥꽥
        const one = (tt, f, len, v) => {
          tone(o, tt, { type: 'sawtooth', pts: [[0, f * 0.86], [0.022, f * 1.14], [len * 0.55, f], [len, f * 0.7]], dur: len, vol: v, sus: true, a: 0.006, rel: len * 0.45,
            vib: { rate: 68, depth: f * 0.07 }, // 거친 떨림
            filt: [{ type: 'bandpass', pts: [[0, 1250], [len, 1000]], q: 3.2 }, { type: 'bandpass', f: 2450, f2: 2000, glide: len, q: 4.5, gain: 0.55 }, { type: 'lowpass', f: 450, gain: 0.12 }] });
          noise(o, tt, { dur: len * 0.5, vol: 0.25 * v, a: 0.004, type: 'bandpass', f: 1500, q: 1 });
        };
        const f = 350 * p;
        if (rnd() < 0.5) one(t, f, 0.25, 0.62);
        else { one(t, f * 1.04, 0.12, 0.62); one(t + 0.165, f * 0.95, 0.14, 0.54); }
      },
      trap(t, o, p) { // 덫: 나무 문이 탁 + 밧줄이 팅
        noise(o, t, { dur: 0.04, vol: 0.9, a: 0.001, type: 'bandpass', f: 1600, q: 1.4 });
        noise(o, t, { buf: 'pink', dur: 0.045, vol: 0.2, a: 0.001, type: 'lowpass', f: 500 });
        tone(o, t, { type: 'triangle', f: 540 * p, f2: 300, dur: 0.05, vol: 0.34 });
        tone(o, t, { type: 'sine', f: 1010 * p, f2: 840, dur: 0.04, vol: 0.3 });
        tone(o, t + 0.035, { type: 'triangle', f: 205 * p, f2: 150 * p, dur: 0.38, vol: 0.26, vib: { rate: 34, depth: 16 } });
        tone(o, t + 0.035, { type: 'sine', f: 410 * p, f2: 300 * p, dur: 0.18, vol: 0.06 });
      },
    };
    const VARY = { step: 0.12, chop: 0.05, mine: 0.04, pick: 0.06, hit: 0.06, bark: 0.07, meow: 0.07, ui: 0.02, splash: 0.05, bow: 0.04, reel: 0.03, pickup: 0.02,
      fuel: 0.04, howl: 0.05, quack: 0.06, trap: 0.04 };

    const lastAt = {};
    const recent = [];
    /* 효과음 재생. when = 컨텍스트 시각. 반환: 실제로 재생했는가 */
    E.sfx = function (name, opts, when) {
      if (typeof name === 'string' && Object.prototype.hasOwnProperty.call(ALIAS, name)) name = ALIAS[name]; // 별칭
      if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(SFX, name)) return false; // 모르는 이름은 무시
      const t = when != null ? when : ctx.currentTime + 0.005;
      const gap = MIN_GAP[name] || 0.04;
      if (lastAt[name] != null && Math.abs(t - lastAt[name]) < gap) return false; // 같은 소리 겹침 방지
      while (recent.length && recent[0] < t - 0.12) recent.shift();
      if (recent.length >= 8 || (name === 'step' && recent.length >= 4)) return false; // 한꺼번에 너무 많으면 버림
      lastAt[name] = t;
      recent.push(t);
      opts = opts || {};
      const v = clamp(num(opts.vol, 1), 0, 1.5) * (LEVEL[name] || 1);
      const p = clamp(num(opts.pitch, 1), 0.5, 2) * (1 + (rnd() * 2 - 1) * (VARY[name] || 0));
      const g = gainNode(v);
      g.connect(sfxBus);
      SFX[name](t, g, p);
      E.voices++;
      return true;
    };

    /* ═════ 환경음 층 ═════ */
    function loopSrc(name, rate) {
      const s = ctx.createBufferSource();
      const b = buf(name);
      s.buffer = b; s.loop = true; s.playbackRate.value = rate || 1;
      s.start(0, rnd() * b.duration * 0.9);
      return s;
    }
    const outLP = biquad('lowpass', 18000, 0.5); // 실내에서 바깥 소리를 먹먹하게
    const outGain = gainNode(1);
    chain(outLP, outGain, ambBus);
    const L = { wave: gainNode(0), air: gainNode(0), bird: gainNode(0), cricket: gainNode(0), rain: gainNode(0), fire: gainNode(0), roof: gainNode(0) };
    L.wave.connect(outLP); L.air.connect(outLP); L.bird.connect(outLP); L.cricket.connect(outLP); L.rain.connect(outLP);
    L.fire.connect(ambBus); L.roof.connect(ambBus);

    // 파도: 느린 LFO 두 개를 더해 모양을 다듬고(밀려왔다 빠짐), 몸통 잡음과 포말 잡음의 크기를 움직인다
    (function () {
      const l1 = ctx.createOscillator(), l2 = ctx.createOscillator();
      l1.frequency.value = 0.105; l2.frequency.value = 0.067;
      const sum = gainNode(1), a1 = gainNode(0.72), a2 = gainNode(0.28);
      l1.connect(a1); a1.connect(sum); l2.connect(a2); a2.connect(sum);
      const curve = (pow, lo) => {
        const n = 257, c = new Float32Array(n);
        for (let i = 0; i < n; i++) c[i] = lo + (1 - lo) * Math.pow(i / (n - 1), pow);
        return c;
      };
      const shBody = ctx.createWaveShaper(); shBody.curve = curve(1.7, 0.14);
      const shFoam = ctx.createWaveShaper(); shFoam.curve = curve(3.2, 0.04);
      sum.connect(shBody); sum.connect(shFoam);
      const body = gainNode(0), foam = gainNode(0);
      shBody.connect(body.gain);
      const dl = ctx.createDelay(2); dl.delayTime.value = 1.1; // 포말은 물마루보다 조금 늦게
      shFoam.connect(dl); dl.connect(foam.gain);
      const lp = biquad('lowpass', 700, 0.6);
      const mod = gainNode(380); sum.connect(mod); mod.connect(lp.frequency); // 밀려올 때 더 밝게
      const body2 = gainNode(0); shBody.connect(body2.gain);
      chain(loopSrc('pink'), lp, body, gainNode(1.5), L.wave); // 쏴아 하는 몸통
      chain(loopSrc('brown'), biquad('highpass', 70, 0.5), biquad('lowpass', 280, 0.5), body2, gainNode(0.9), L.wave); // 낮게 깔리는 무게
      chain(loopSrc('white', 0.9), biquad('bandpass', 2300, 0.5), foam, gainNode(1.0), L.wave); // 포말
      chain(loopSrc('pink', 0.8), biquad('lowpass', 900, 0.5), gainNode(0.1), L.wave); // 멀리 깔린 바다 소리
      l1.start(0); l2.start(0);
    })();

    // 산들바람: 아주 옅은 잡음이 천천히 일렁임
    (function () {
      const g = gainNode(0.6);
      const w1 = ctx.createOscillator(), w2 = ctx.createOscillator();
      w1.frequency.value = 0.053; w2.frequency.value = 0.131;
      const a1 = gainNode(0.25), a2 = gainNode(0.15);
      w1.connect(a1); a1.connect(g.gain); w2.connect(a2); a2.connect(g.gain);
      w1.start(0); w2.start(0);
      chain(loopSrc('pink', 0.9), biquad('bandpass', 520, 0.4), g, L.air);
    })();

    // 풀벌레: 같은 무늬를 두 마리가 살짝 다른 높이·빠르기로
    chain(loopSrc('cricket', 1), panner(-0.45), gainNode(0.5), L.cricket);
    chain(loopSrc('cricket', 0.925), panner(0.5), gainNode(0.3), L.cricket);

    // 모닥불: 낮은 럼블 + 일렁이는 불길 + 타닥
    (function () {
      chain(loopSrc('brown', 0.7), biquad('highpass', 45, 0.5), biquad('lowpass', 170, 0.7), gainNode(0.16), L.fire);
      const flame = gainNode(0.4);
      const f1 = ctx.createOscillator(), f2 = ctx.createOscillator();
      f1.frequency.value = 4.7; f2.frequency.value = 0.31;
      const g1 = gainNode(0.1), g2 = gainNode(0.12);
      f1.connect(g1); g1.connect(flame.gain); f2.connect(g2); g2.connect(flame.gain);
      f1.start(0); f2.start(0);
      chain(loopSrc('pink'), biquad('bandpass', 650, 0.6), flame, L.fire);
      chain(loopSrc('crackle', 1), biquad('highpass', 700, 0.5), gainNode(0.7), L.fire);
      chain(loopSrc('crackle', 0.77), biquad('highpass', 250, 0.5), panner(0.3), gainNode(0.5), L.fire);
    })();

    // 비: 밝은 잡음 + 몸통 + 톡톡 / 지붕(실내 전용): 낮고 둥근 톡톡
    (function () {
      chain(loopSrc('white'), biquad('highpass', 1300, 0.5), biquad('lowpass', 8500, 0.5), gainNode(0.5), L.rain);
      chain(loopSrc('pink', 1.1), biquad('bandpass', 520, 0.4), gainNode(0.45), L.rain);
      chain(loopSrc('patter', 2.2), biquad('highpass', 1800, 0.5), gainNode(0.22), L.rain);
      chain(loopSrc('patter', 1), biquad('lowpass', 1100, 0.6), gainNode(0.7), L.roof);
      chain(loopSrc('patter', 0.63), biquad('lowpass', 700, 0.6), panner(-0.3), gainNode(0.5), L.roof);
    })();

    // 새소리(예약식): 짧은 사인 스윕 몇 개
    function birdPhrase(t) {
      const dest = panner(rand(-0.7, 0.7));
      const g = gainNode(rand(0.4, 1));
      dest.connect(g); g.connect(L.bird);
      const kind = randi(0, 2);
      if (kind === 0) { // 짹 짹 짹
        const f = rand(3000, 4300), n = randi(2, 5), sp = rand(0.1, 0.15);
        for (let i = 0; i < n; i++) tone(dest, t + i * sp, { type: 'sine', pts: [[0, f], [0.03, f * 1.26], [0.075, f * 0.9]], dur: 0.08, vol: 0.5, a: 0.008 });
      } else if (kind === 1) { // 휘-익
        const f = rand(2400, 3000), n = randi(1, 2);
        for (let i = 0; i < n; i++) tone(dest, t + i * 0.38, { type: 'sine', pts: [[0, f], [0.12, f * 1.5], [0.21, f * 1.25]], dur: 0.22, vol: 0.45, a: 0.02, sus: true, rel: 0.08 });
      } else { // 또르르르
        const f = rand(3800, 4600), n = randi(5, 9);
        for (let i = 0; i < n; i++) tone(dest, t + i * 0.052, { type: 'sine', f: i % 2 ? f * 1.18 : f, f2: (i % 2 ? f * 1.18 : f) * 0.93, dur: 0.04, vol: 0.4, a: 0.006 });
      }
    }

    /* ── 장면 → 층별 목표 음량 ── */
    const scene = { night: 0, rain: false, fire: 0, water: 0, indoors: false, title: false, off: true };
    const tgt = { wave: 0, air: 0, bird: 0, cricket: 0, rain: 0, fire: 0, roof: 0, og: 1, lp: 18000 };
    let lastWater = 0.15; // 마지막 바깥 물 거리(실내에서도 먹먹한 파도가 이어지게)
    const cur = {};
    function setParam(param, key, v, instant, tau) {
      if (cur[key] != null && Math.abs(cur[key] - v) < 1e-4) return;
      cur[key] = v;
      const now = ctx.currentTime;
      if (instant) { param.cancelScheduledValues(0); param.setValueAtTime(v, now); } else param.setTargetAtTime(v, now, tau);
    }
    /* s가 null이면 환경음 끔(검수용). instant면 페이드 없이 바로 */
    E.setScene = function (s, instant) {
      if (!s) scene.off = true;
      else {
        scene.off = false;
        scene.night = clamp(num(s.night, 0), 0, 1);
        scene.rain = !!s.rain;
        scene.fire = clamp(num(s.fire, 0), 0, 1);
        scene.indoors = !!s.indoors;
        scene.water = clamp(num(s.water, 0), 0, 1);
        if (!scene.indoors) lastWater = scene.water;
        else scene.water = Math.max(scene.water, lastWater); // main은 실내에서 water=0을 보낸다 → 들어오기 직전 값 유지
        scene.title = !!s.title;
      }
      const n = scene.night, on = scene.off ? 0 : 1;
      const dusk = clamp((n - 0.35) / 0.5, 0, 1);
      tgt.wave = on * (0.05 + 0.95 * Math.pow(scene.water, 1.3)) * 0.2 * (scene.water > 0.001 ? 1 : 0);
      tgt.air = on * (scene.rain ? 0.6 : 1) * 0.065;
      tgt.bird = on * Math.pow(1 - n, 1.5) * (scene.rain ? 0.2 : 1) * 0.15;
      tgt.cricket = on * dusk * dusk * (3 - 2 * dusk) * (scene.rain ? 0.3 : 1) * 0.12;
      tgt.rain = on * (scene.rain ? 0.34 : 0);
      tgt.fire = on * Math.pow(scene.fire, 0.8) * 0.45;
      tgt.roof = on * (scene.rain && scene.indoors ? 0.3 : 0);
      tgt.og = scene.indoors ? 0.5 : 1;
      tgt.lp = Math.min(scene.indoors ? 850 : 18000, sr * 0.45);
      const tau = 0.35; // 약 1초에 걸쳐 목표값으로
      for (const k in L) setParam(L[k].gain, k, tgt[k], instant, tau);
      setParam(outGain.gain, 'og', tgt.og, instant, tau);
      setParam(outLP.frequency, 'lp', tgt.lp, instant, 0.25);
    };

    /* ═════ 음악 ═════ */
    const vol = { sfx: 0, music: 0 };
    // 뜯는 음색 묶음: 약한 로우패스 + 옅은 메아리
    const pluckBus = gainNode(1);
    const pluckLP = biquad('lowpass', 2600, 0.5);
    const echo = ctx.createDelay(1); echo.delayTime.value = 0.36;
    const echoFb = gainNode(0.3), echoWet = gainNode(0.24);
    chain(pluckBus, pluckLP, musBus);
    chain(pluckLP, echo, echoWet, musBus);
    chain(echo, echoFb, echo);
    const padBus = biquad('lowpass', 850, 0.5);
    padBus.connect(musBus);

    function pluck(t, midi, vel, pan) {
      const pd = pluckData(sr, midi);
      const key = 'p' + midi;
      if (!bufs[key]) { const b = ctx.createBuffer(1, pd.data.length, sr); b.getChannelData(0).set(pd.data); bufs[key] = b; }
      const s = ctx.createBufferSource();
      s.buffer = bufs[key]; s.playbackRate.value = pd.rate;
      const g = gainNode(vel);
      if (pan) chain(s, g, panner(pan), pluckBus); else chain(s, g, pluckBus);
      s.start(t);
      E.notes++;
      if (E.log) E.log.push([Math.round(t * 1000) / 1000, midi, Math.round(vel * 100) / 100]);
    }
    function pad(t, notes, dur, night) {
      const g = ctx.createGain();
      const v = night ? 0.05 : 0.04;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + Math.min(2.4, dur * 0.4));
      g.gain.setValueAtTime(v, t + dur - 0.2);
      g.gain.linearRampToValueAtTime(0, t + dur + 2.4);
      g.connect(padBus);
      for (const m of notes) {
        const f = mtof(m);
        const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = f;
        const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 1.003;
        const g2 = gainNode(0.4);
        o1.connect(g); o2.connect(g2); g2.connect(g);
        o1.start(t); o2.start(t); o1.stop(t + dur + 2.5); o2.stop(t + dur + 2.5);
      }
    }

    const queue = []; // 예약 대기 [{t, fn}] 시각순
    function at(t, fn) {
      let i = queue.length;
      while (i > 0 && queue[i - 1].t > t) i--;
      queue.splice(i, 0, { t, fn });
    }
    const mus = { sec: null, bar: 0, melNext: 0, motif: null, lastProg: null, first: true };
    const melNote = (tonic, i) => tonic + 12 * Math.floor(i / 5) + SC[((i % 5) + 5) % 5];
    function landOn(i, ch, lo, hi) { // 가장 가까운 화음 구성음으로
      for (let d = 0; d < 4; d++) {
        for (const c of d ? [i - d, i + d] : [i]) {
          if (c >= lo && c <= hi && ch.land.indexOf(((c % 5) + 5) % 5) >= 0) return c;
        }
      }
      return clamp(i, lo, hi);
    }
    function newSection(t0) {
      const night = scene.night > 0.55;
      const list = night ? PROG_NIGHT : PROG_DAY;
      let prog = pick(list);
      if (prog === mus.lastProg) prog = list[(list.indexOf(prog) + 1) % list.length];
      mus.lastProg = prog;
      const chordBars = night ? 2 : rnd() < 0.3 ? 1 : 2; // 한 진행 = 4마디 또는 8마디
      mus.sec = {
        t0, night, prog, chordBars, bars: chordBars * 4,
        step: 60 / (night ? 50 : 66) / 2, // 8분음 길이(초)
        melody: mus.first || rnd() < 0.88, // 가끔은 선율 없이 쉬어 간다
        tonic: night ? 55 : 67, lo: night ? -1 : -2, hi: night ? 5 : 6,
      };
      mus.bar = 0;
      mus.melNext = mus.first ? 4 : clamp(mus.melNext, 0, 12);
      mus.first = false;
      at(t0, (t) => pluckLP.frequency.setTargetAtTime(night ? 1700 : 2600, t, 1.2));
    }
    function chordAt(s, step) { return CH[s.prog[Math.floor(step / (s.chordBars * 8)) % s.prog.length]]; }
    function genPhrase(s, start) {
      const night = s.night;
      let notes;
      if (mus.motif && rnd() < 0.35) { // 앞 프레이즈를 살짝 옮겨 되풀이(귀에 남게)
        const sh = pick([0, 0, 1, -1, 2]);
        notes = mus.motif.map((n) => ({ d: n.d, i: clamp(n.i + sh, s.lo, s.hi), len: n.len }));
      } else {
        const n = night ? randi(3, 5) : randi(3, 6);
        const lens = night ? [2, 2, 2, 3, 4] : [1, 1, 2, 2, 2, 3, 4];
        let i = landOn(2 + randi(-2, 2), chordAt(s, start), s.lo, s.hi), d = 0;
        notes = [];
        for (let k = 0; k < n; k++) {
          const len = pick(lens);
          notes.push({ d, i, len });
          d += len;
          let mv = pick([-1, -1, -1, 1, 1, 1, -2, 2, 0, 3, -3]);
          if (i + mv > s.hi || i + mv < s.lo) mv = -mv;
          i = clamp(i + mv, s.lo, s.hi);
        }
      }
      mus.motif = notes;
      const endStep = s.bars * 8;
      let total = 0;
      notes.forEach((n, k) => {
        const st = start + n.d;
        total = n.d + n.len;
        if (st >= endStep) return; // 구간 끝을 넘는 음은 버림
        const last = k === notes.length - 1;
        const i = last ? landOn(n.i, chordAt(s, st), s.lo, s.hi) : n.i;
        const vel = (k === 0 ? 0.62 : rand(0.4, 0.56)) * (night ? 0.9 : 1);
        const tt = s.t0 + st * s.step + rand(-0.012, 0.012);
        const pan = rand(-0.25, 0.25);
        at(tt, (t) => pluck(t, melNote(s.tonic, i), vel, pan));
        if (last && rnd() < 0.3) at(tt + 0.02, (t) => pluck(t, melNote(s.tonic, landOn(i - 2, chordAt(s, st), s.lo - 3, s.hi)), vel * 0.5, -pan)); // 끝음에 옅은 화음
      });
      mus.melNext = start + total + 2 + (night ? randi(8, 18) : randi(6, 16)); // 프레이즈 사이 쉼을 길게
    }
    function planBar() {
      const s = mus.sec, b = mus.bar, bt = s.t0 + b * 8 * s.step;
      if (b % s.chordBars === 0) {
        const ch = CH[s.prog[(b / s.chordBars) % s.prog.length]];
        const dur = s.chordBars * 8 * s.step;
        at(bt, (t) => pad(t, ch.pad, dur, s.night));
        at(bt + 0.01, (t) => pluck(t, ch.bass, 0.5, 0));
        if (!s.melody || rnd() < 0.55) { // 느린 아르페지오(선율이 쉬는 구간에서는 항상)
          at(bt + 2 * s.step, (t) => pluck(t, ch.pad[1], 0.3, -0.2));
          at(bt + 4 * s.step, (t) => pluck(t, ch.pad[2], 0.32, 0.2));
          if (rnd() < 0.4) at(bt + 6 * s.step, (t) => pluck(t, ch.pad[1] + 12, 0.24, 0));
        }
      }
      if (s.melody) {
        let guard = 0;
        while (mus.melNext < (b + 1) * 8 && guard++ < 4) genPhrase(s, Math.max(mus.melNext, b * 8));
      }
      mus.bar++;
      if (mus.bar >= s.bars) {
        const gap = rnd() < 0.2 ? 8 * s.step : 0; // 가끔 한 마디 통째로 쉼
        mus.melNext -= s.bars * 8;
        newSection(s.t0 + s.bars * 8 * s.step + gap);
      }
    }

    /* 음량. instant면 즉시(오프라인 렌더용) */
    E.setVolume = function (sfx, music, instant) {
      vol.sfx = clamp(num(sfx, vol.sfx), 0, 1);
      vol.music = clamp(num(music, vol.music), 0, 1);
      setParam(sfxBus.gain, 'vs', volCurve(vol.sfx) * SFX_GAIN, instant, 0.05);
      setParam(ambBus.gain, 'va', volCurve(vol.sfx) * AMB_GAIN, instant, 0.15);
      setParam(musBus.gain, 'vm', volCurve(vol.music) * MUS_GAIN, instant, 0.15);
    };

    /* 스케줄러: 시각 h(=지금+lookahead)까지 필요한 소리를 예약한다 */
    let birdNext = -1;
    E.advance = function (h) {
      const now = ctx.currentTime;
      // 새소리
      if (tgt.bird > 0.004) {
        if (birdNext < now) birdNext = now + rand(0.4, 2.5);
        let guard = 0;
        while (birdNext < h && guard++ < 200) {
          birdPhrase(birdNext);
          birdNext += rand(2.2, 7) / (0.45 + 0.55 * clamp(tgt.bird / 0.15, 0, 1));
        }
      } else birdNext = -1;
      // 음악: 볼륨 0이면 예약 중단
      if (vol.music > 0.001) {
        if (!mus.sec || mus.sec.t0 + mus.bar * 8 * mus.sec.step < now - 0.3) { // 처음이거나 오래 멈췄다 돌아옴
          queue.length = 0; mus.first = true; mus.motif = null;
          newSection(now + (live ? 0.5 : 0.25));
        }
        let guard = 0;
        while (mus.sec.t0 + mus.bar * 8 * mus.sec.step < h && guard++ < 400) planBar();
      } else if (mus.sec) { mus.sec = null; queue.length = 0; }
      // 때가 된 예약 실행(너무 늦은 것은 버림)
      while (queue.length && queue[0].t < h) {
        const ev = queue.shift();
        if (ev.t > now - 0.06) ev.fn(Math.max(ev.t, now + 0.004));
      }
    };

    /* 탭 숨김용 음소거 */
    E.setMute = function (m) {
      const now = ctx.currentTime;
      out.gain.cancelScheduledValues(now);
      out.gain.setValueAtTime(out.gain.value, now);
      out.gain.linearRampToValueAtTime(m ? 0 : 1, now + (m ? 0.04 : 0.4));
    };
    /* 검수용: 최종 출력에 분석기를 단다 */
    E.tap = function () { const a = ctx.createAnalyser(); a.fftSize = 2048; out.connect(a); return a; };

    E.setScene(null, true);
    return E;
  }

  /* ═════════ 실시간 쪽: G.audio ═════════ */
  let ctx = null, E = null, dead = !AC, inited = false, volSet = false;
  const want = { sfx: 0.8, music: 0.6, scene: null };
  const hidden = () => typeof document !== 'undefined' && !!document.hidden;
  const safe = (fn) => function () { try { return fn.apply(null, arguments); } catch (e) { /* 소리 문제로 게임이 멈추면 안 된다 */ } };
  function resume() {
    try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* 무시 */ }
  }

  function init() {
    if (inited) return;
    inited = true;
    if (G.bus && G.bus.on) {
      G.bus.on('sfx', safe((d) => {
        if (!E || !d || ctx.state !== 'running' || hidden()) return; // 멈춘 컨텍스트에 쌓아 두면 나중에 한꺼번에 터진다
        E.sfx(d.name, d);
      }));
    }
    document.addEventListener('visibilitychange', safe(() => {
      if (!E) return;
      if (hidden()) {
        E.setMute(true);
        setTimeout(safe(() => { if (hidden() && ctx.state === 'running') { const p = ctx.suspend(); if (p && p.catch) p.catch(() => {}); } }), 200);
      } else {
        if (ctx.state !== 'running') resume();
        E.setMute(false);
      }
    }));
  }

  /* 첫 사용자 제스처에서 호출. 여러 번 불려도 안전 */
  function unlock() {
    if (dead) return;
    if (!E) {
      try {
        ctx = new AC();
        E = build(ctx, (Date.now() & 0x7fffffff) || 1, true);
        if (!volSet && G.state && G.state.settings) { want.sfx = num(G.state.settings.sfx, want.sfx); want.music = num(G.state.settings.music, want.music); }
        E.setVolume(want.sfx, want.music, true);
        if (want.scene) E.setScene(want.scene); // 0에서 부드럽게 올라온다
        if (hidden()) E.setMute(true);
      } catch (e) {
        dead = true; E = null;
        try { if (ctx && ctx.close) ctx.close(); } catch (e2) { /* 무시 */ }
        ctx = null;
        return;
      }
    }
    if (ctx.state !== 'running' && !hidden()) resume();
  }

  function setVolume(sfx, music) {
    volSet = true;
    want.sfx = clamp(num(sfx, want.sfx), 0, 1);
    want.music = clamp(num(music, want.music), 0, 1);
    if (E) E.setVolume(want.sfx, want.music);
  }
  function setScene(s) {
    if (!s || typeof s !== 'object') return;
    want.scene = s;
    if (E) E.setScene(s);
  }
  function update() {
    if (!E || ctx.state !== 'running') return;
    E.advance(ctx.currentTime + 0.35); // lookahead
  }

  /* ───────── 검수용 ───────── */
  function stats(bufL, bufR, sr) {
    const n = bufL.length;
    let peak = 0, sum = 0, clipped = 0, zc = 0, prev = 0, dc = 0;
    let l3 = 0, l30 = 0, sl = 0, sm = 0, sh = 0;
    const a3 = 1 - Math.exp((-2 * Math.PI * 300) / sr), a30 = 1 - Math.exp((-2 * Math.PI * 3000) / sr);
    const mono = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const l = bufL[i], r = bufR[i], m = (l + r) * 0.5;
      mono[i] = m;
      const p = Math.max(Math.abs(l), Math.abs(r));
      if (p > peak) peak = p;
      if (p >= 0.999) clipped++;
      sum += (l * l + r * r) * 0.5;
      dc += m;
      if ((m >= 0) !== (prev >= 0)) zc++;
      prev = m;
      l3 += a3 * (m - l3); l30 += a30 * (m - l30);
      sl += l3 * l3; sm += (l30 - l3) * (l30 - l3); sh += (m - l30) * (m - l30);
    }
    const th = Math.max(0.0015, peak * 0.02);
    let first = -1, last = -1;
    for (let i = 0; i < n; i++) if (Math.abs(mono[i]) > th) { if (first < 0) first = i; last = i; }
    const r4 = (v) => Math.round(v * 1e5) / 1e5;
    return {
      peak: r4(peak), rms: r4(Math.sqrt(sum / n)), clipped, dc: r4(dc / n),
      start: first < 0 ? null : r4(first / sr), end: last < 0 ? null : r4(last / sr), dur: first < 0 ? 0 : r4((last - first) / sr),
      zcr: Math.round((zc / n) * sr), low: r4(Math.sqrt(sl / n)), mid: r4(Math.sqrt(sm / n)), high: r4(Math.sqrt(sh / n)),
      mono,
    };
  }
  /* 같은 합성 코드를 OfflineAudioContext로 렌더링해 통계를 돌려준다.
   * scene: 장면 객체(null이면 환경음 없음) / sfxList: ['chop', {name:'pick', t:0.5, vol:1}, ...]
   * opts: {sfx 0..1(기본 0.8), music 0..1(기본 0), seed, sampleRate, samples:true면 mono 샘플 포함, log:true면 음표 기록 [시각, midi, 세기], timeline:[{t, scene, sfx, music}]} */
  function debugRender(seconds, scene, sfxList, opts) {
    opts = opts || {};
    if (!OAC) return Promise.reject(new Error('OfflineAudioContext를 쓸 수 없어요'));
    let oc, e, played = 0;
    try {
      const sr = opts.sampleRate || 44100;
      oc = new OAC(2, Math.ceil(seconds * sr), sr);
      e = build(oc, opts.seed || 7, false);
      if (opts.log) e.log = [];
      e.setVolume(num(opts.sfx, 0.8), num(opts.music, 0), true);
      e.setScene(scene || null, true);
      (sfxList || []).forEach((s, i) => {
        const o = typeof s === 'string' ? { name: s } : s && typeof s === 'object' ? s : { name: null };
        if (e.sfx(o.name, o, o.t != null ? o.t : 0.02 + i * 0.001)) played++;
      });
      e.advance(seconds);
      // 렌더 도중 장면·볼륨을 바꿔 보기(부드러운 전환 검수): timeline: [{t, scene, sfx, music}]
      (opts.timeline || []).forEach((ev) => {
        if (!oc.suspend) return;
        oc.suspend(ev.t).then(() => {
          if ('scene' in ev) e.setScene(ev.scene, false);
          if (ev.sfx != null || ev.music != null) e.setVolume(ev.sfx, ev.music, false);
          oc.resume();
        });
      });
    } catch (err) { return Promise.reject(err); }
    return new Promise((res, rej) => {
      const done = (b) => {
        const st = stats(b.getChannelData(0), b.getChannelData(1), b.sampleRate);
        st.sr = b.sampleRate; st.notes = e.notes; st.played = played;
        if (e.log) st.log = e.log;
        if (!opts.samples) delete st.mono;
        res(st);
      };
      const p = oc.startRendering();
      if (p && p.then) p.then(done, rej); else oc.oncomplete = (ev) => done(ev.renderedBuffer);
    });
  }

  G.audio = {
    init: safe(init),
    unlock: safe(unlock),
    setVolume: safe(setVolume),
    setScene: safe(setScene),
    update: safe(update),
    /* 검수·디버그용 */
    _debugRender: debugRender,
    _names: NAMES.slice(),
    _alias: Object.assign({}, ALIAS),
    _state: () => ({ supported: !dead, created: !!E, state: ctx ? ctx.state : 'none', time: ctx ? ctx.currentTime : 0, notes: E ? E.notes : 0, voices: E ? E.voices : 0, vol: { sfx: want.sfx, music: want.music } }),
    _tap: () => (E ? E.tap() : null),
    _pluck: (midi, sr) => pluckData(sr || 44100, midi),
  };
})();
