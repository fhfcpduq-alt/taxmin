/* 모닥불 섬 — core.js
 * 공통 뼈대: 네임스페이스 G, 팔레트, 유틸, 이벤트 버스, 스프라이트 레지스트리,
 * 입력, 화면(view), 게임 상태(state)·세이브, 인벤토리·제작·아늑함·수첩(퀘스트)·시간 규칙.
 * 다른 모든 파일(sector)은 이 파일의 API만 믿고 작성한다. 이 파일은 core 담당만 수정한다.
 */
(function () {
  'use strict';
  const G = (window.G = window.G || {});
  G.VERSION = 1;
  G.TILE = 16;
  G.SAVE_KEY = 'campfire-island-save-v1';

  /* ───────── 팔레트 (모든 도트는 이 색만 쓴다) ───────── */
  G.PAL = {
    outline: '#2a2233', ink: '#1b1a26', night: '#232946',
    white: '#fff6e6', cream: '#f3e2bd', khaki: '#d6c08a', tan: '#b89a66',
    brown: '#8a5a3c', dbrown: '#5e3b2c', bark: '#4a2f27',
    red: '#d9574a', dred: '#a23b3b', orange: '#f08a3c', yellow: '#f7c64b', lyellow: '#fbe8a0',
    lgreen: '#a8d672', green: '#6fb04a', mgreen: '#4c8f45', dgreen: '#2f6a40', pine: '#1f4b3a', dpine: '#16352e',
    foam: '#d8f3ee', aqua: '#6fd3c7', sea: '#3fa9c2', dsea: '#2b7fa6', deep: '#235a8a', abyss: '#1b3f6b',
    sand: '#ecd9a3', dsand: '#d6bb7e', wetsand: '#c2a36c',
    lstone: '#cfd1d6', stone: '#a7a9b0', dstone: '#7b7d8a', ddstone: '#565765',
    pink: '#f2a0a8', purple: '#8d6cb0', blue: '#5b8fd6', lblue: '#a9d3f5',
    skin: '#f6c9a0', skin2: '#e0a47a',
    ember: '#ff6b3a', glow: '#ffd27a',
  };

  /* 지형 종류 */
  G.T = { DEEP: 0, SEA: 1, SAND: 2, GRASS: 3, FOREST: 4, ROCK: 5, POND: 6, FLOOR: 7, WALL: 8, VOID: 9 };

  /* ───────── 유틸 ───────── */
  const U = (G.util = {
    clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
    lerp: (a, b, t) => a + (b - a) * t,
    rand: (a, b) => a + Math.random() * (b - a),
    randi: (a, b) => Math.floor(a + Math.random() * (b - a + 1)), // a..b 포함
    choice: (arr) => arr[Math.floor(Math.random() * arr.length)],
    dist: (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by),
    // 시드 고정 난수 (맵 생성용)
    mulberry32(seed) {
      let a = seed >>> 0;
      return function () {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    // 좌표 해시 0..1 (타일 무늬 변주용)
    hash2(x, y, seed) {
      let h = (x * 374761393 + y * 668265263 + (seed || 0) * 1274126177) >>> 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    },
    // 가중치 뽑기: [{w:숫자, ...}]
    weighted(list) {
      let sum = 0;
      for (const it of list) sum += it.w;
      let r = Math.random() * sum;
      for (const it of list) { r -= it.w; if (r <= 0) return it; }
      return list[list.length - 1];
    },
  });

  /* ───────── 이벤트 버스 ───────── */
  const handlers = {};
  G.bus = {
    on(evt, fn) { (handlers[evt] = handlers[evt] || []).push(fn); return fn; },
    off(evt, fn) { const l = handlers[evt]; if (l) { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } },
    emit(evt, data) {
      const l = handlers[evt];
      if (!l) return;
      for (const fn of l.slice()) {
        try { fn(data); } catch (e) { console.error('[bus:' + evt + ']', e); }
      }
    },
  };
  /* 자주 쓰는 단축 */
  G.toast = (text, icon) => G.bus.emit('toast', { text, icon: icon || null });
  G.sfx = (name, opts) => G.bus.emit('sfx', Object.assign({ name }, opts || {}));

  /* ───────── 스프라이트 레지스트리 ─────────
   * 스프라이트 = 가로로 프레임이 나열된 캔버스 한 장.
   * 앵커(ax, ay): draw(ctx,name,x,y) 할 때 (x,y)에 놓이는 프레임 내부 좌표.
   */
  const SPR = {};
  const warned = {};
  const iconCache = {};
  G.sprites = {
    map: SPR,
    /** 새 캔버스 [canvas, ctx] */
    canvas(w, h) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const x = c.getContext('2d');
      x.imageSmoothingEnabled = false;
      return [c, x];
    },
    /** 등록. opts: {fw 프레임폭(기본 전체폭), fh, anchor:'tl'|'bc'|'c'|[ax,ay]} */
    define(name, canvas, opts) {
      opts = opts || {};
      const fw = opts.fw || canvas.width;
      const fh = opts.fh || canvas.height;
      let ax = 0, ay = 0;
      const a = opts.anchor || 'tl';
      if (a === 'bc') { ax = Math.floor(fw / 2); ay = fh; }
      else if (a === 'c') { ax = Math.floor(fw / 2); ay = Math.floor(fh / 2); }
      else if (a === 'bl') { ax = 0; ay = fh; }
      else if (Array.isArray(a)) { ax = a[0]; ay = a[1]; }
      SPR[name] = { name, canvas, fw, fh, frames: Math.max(1, Math.floor(canvas.width / fw)), ax, ay };
      delete iconCache[name];
      return SPR[name];
    },
    /** 문자 격자로 스프라이트 만들기.
     * frames: [ ['..aa..', ...], [...] ] (프레임 배열) 또는 한 프레임(문자열 배열)
     * legend: { 'a': '#rrggbb' 또는 G.PAL 키 }  ('.'과 ' '은 투명)
     */
    grid(name, frames, legend, opts) {
      if (typeof frames[0] === 'string') frames = [frames];
      const fh = frames[0].length;
      const fw = frames[0][0].length;
      const [c, x] = G.sprites.canvas(fw * frames.length, fh);
      frames.forEach((rows, f) => {
        for (let j = 0; j < rows.length; j++) {
          const row = rows[j];
          for (let i = 0; i < row.length; i++) {
            const ch = row[i];
            if (ch === '.' || ch === ' ') continue;
            const col = legend[ch];
            if (!col) continue;
            x.fillStyle = G.PAL[col] || col;
            x.fillRect(f * fw + i, j, 1, 1);
          }
        }
      });
      return G.sprites.define(name, c, Object.assign({ fw, fh }, opts || {}));
    },
    has(name) { return !!SPR[name]; },
    get(name) { return SPR[name] || null; },
    /** 그리기. (x,y)=앵커 위치(월드/화면 px). frame은 자동으로 프레임 수로 나눈 나머지. flip=좌우반전 */
    draw(ctx, name, x, y, frame, flip, alpha) {
      const s = SPR[name];
      x = Math.round(x); y = Math.round(y);
      if (!s) {
        if (!warned[name]) { warned[name] = 1; console.warn('[sprites] 없음:', name); }
        ctx.fillStyle = '#ff00ff';
        ctx.fillRect(x - 6, y - 12, 12, 12);
        return;
      }
      const f = ((frame | 0) % s.frames + s.frames) % s.frames;
      const pa = ctx.globalAlpha;
      if (alpha != null) ctx.globalAlpha = pa * alpha;
      if (flip) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(-1, 1);
        ctx.drawImage(s.canvas, f * s.fw, 0, s.fw, s.fh, -(s.fw - s.ax), -s.ay, s.fw, s.fh);
        ctx.restore();
      } else {
        ctx.drawImage(s.canvas, f * s.fw, 0, s.fw, s.fh, x - s.ax, y - s.ay, s.fw, s.fh);
      }
      ctx.globalAlpha = pa;
    },
    /** 누락된 스프라이트 이름 목록 (검수용) */
    missing() { return Object.keys(warned); },
    /** DOM <img>용 아이콘 dataURL. 아이템 id를 넣으면 i_<id> → f_<id> → <id> 순으로 찾는다. 16×16 칸에 맞춰 축소 후 scale배 확대 */
    iconURL(id, scale) {
      scale = scale || 2;
      const key = id + '@' + scale;
      if (iconCache[key]) return iconCache[key];
      const s = SPR['i_' + id] || SPR['f_' + id] || SPR[id];
      const [c, x] = G.sprites.canvas(16 * scale, 16 * scale);
      if (s) {
        const k = Math.min(1, 16 / s.fw, 16 / s.fh);
        const w = Math.max(1, Math.round(s.fw * k)), h = Math.max(1, Math.round(s.fh * k));
        const [t, tx] = G.sprites.canvas(16, 16);
        tx.drawImage(s.canvas, 0, 0, s.fw, s.fh, Math.floor((16 - w) / 2), 16 - h - Math.floor((16 - h) / 2), w, h);
        x.drawImage(t, 0, 0, 16, 16, 0, 0, 16 * scale, 16 * scale);
      } else {
        x.fillStyle = '#ff00ff'; x.fillRect(4 * scale, 4 * scale, 8 * scale, 8 * scale);
      }
      return (iconCache[key] = c.toDataURL());
    },
  };

  /* ───────── 화면(view) ─────────
   * 저해상도 버퍼(buf)에 그린 뒤 정수배(scale)로 확대해서 #game 캔버스에 뿌린다.
   */
  const V = (G.view = { w: 320, h: 180, scale: 3, buf: null, ctx: null, screen: null, sctx: null,
    /* UI가 화면 아래/위를 가릴 때(꾸미기 트레이 등) 가려지는 높이(버퍼 px). 월드 카메라는 이만큼을 뺀 영역의 가운데를 본다 */
    inset: { top: 0, bottom: 0 } });
  G.view.init = function (screenCanvas) {
    V.screen = screenCanvas;
    V.sctx = screenCanvas.getContext('2d');
    const [b, bx] = G.sprites.canvas(320, 180);
    V.buf = b; V.ctx = bx;
    V.resize();
    window.addEventListener('resize', V.resize);
  };
  G.view.resize = function () {
    const cw = Math.max(200, window.innerWidth), ch = Math.max(200, window.innerHeight);
    const scale = U.clamp(Math.round(Math.min(cw, ch) / 190), 2, 6);
    V.scale = scale;
    V.w = Math.ceil(cw / scale);
    V.h = Math.ceil(ch / scale);
    V.buf.width = V.w; V.buf.height = V.h;
    V.ctx.imageSmoothingEnabled = false;
    V.screen.width = V.w * scale; V.screen.height = V.h * scale;
    V.screen.style.width = V.w * scale + 'px';
    V.screen.style.height = V.h * scale + 'px';
    V.sctx.imageSmoothingEnabled = false;
    G.bus.emit('resize', V);
  };
  G.view.present = function () {
    V.sctx.drawImage(V.buf, 0, 0, V.w, V.h, 0, 0, V.w * V.scale, V.h * V.scale);
  };
  /** 브라우저 좌표(clientX/Y) → 월드 px */
  G.view.toWorld = function (clientX, clientY) {
    const r = V.screen.getBoundingClientRect();
    const cam = (G.world && G.world.cam) || { x: 0, y: 0 };
    return { x: (clientX - r.left) / V.scale + cam.x, y: (clientY - r.top) / V.scale + cam.y };
  };

  /* ───────── 입력 ─────────
   * 액션: act(상호작용) tool(활 쏘기) inv craft build journal cancel
   */
  const KEYMAP = {
    Space: 'act', KeyE: 'act', KeyZ: 'act',
    KeyF: 'tool', KeyX: 'tool',
    KeyI: 'inv', Tab: 'inv', KeyC: 'craft', KeyB: 'build', KeyJ: 'journal',
    Escape: 'cancel',
  };
  const MOVE = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  const held = {}, just = {}, mv = {};
  const stick = { x: 0, y: 0 };
  G.input = {
    /** 이동 방향 {x,y} (길이 0..1) */
    axis() {
      let x = (mv.right ? 1 : 0) - (mv.left ? 1 : 0);
      let y = (mv.down ? 1 : 0) - (mv.up ? 1 : 0);
      if (x || y) { const l = Math.hypot(x, y); return { x: x / l, y: y / l }; }
      return { x: stick.x, y: stick.y };
    },
    /** 이번 프레임에 눌렸나 (한 번만 true) */
    hit(a) { return !!just[a]; },
    /** 누르고 있나 */
    held(a) { return !!held[a]; },
    /** hit을 소비(다른 곳에서 중복 처리 방지) */
    consume(a) { just[a] = false; },
    /** 터치 UI용 */
    setStick(x, y) { stick.x = x; stick.y = y; },
    press(a) { if (!held[a]) just[a] = true; held[a] = true; },
    release(a) { held[a] = false; },
    endFrame() { for (const k in just) just[k] = false; },
    clear() { for (const k in held) held[k] = false; for (const k in mv) mv[k] = false; stick.x = stick.y = 0; },
  };
  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    if (MOVE[e.code]) { mv[MOVE[e.code]] = true; e.preventDefault(); return; }
    const a = KEYMAP[e.code];
    if (a) { if (!e.repeat) G.input.press(a); e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => {
    if (MOVE[e.code]) { mv[MOVE[e.code]] = false; return; }
    const a = KEYMAP[e.code];
    if (a) G.input.release(a);
  });
  window.addEventListener('blur', () => G.input.clear());

  /* ───────── 모드 ─────────
   * title: 타이틀 화면 / play: 조작 가능 / panel: UI 패널 열림(시간 정지)
   * build: 꾸미기 모드 / fishing: 낚시 미니게임 / cut: 전환 연출(잠자기 등)
   */
  G.mode = 'title';
  G.setMode = function (m) {
    if (G.mode === m) return;
    const prev = G.mode;
    G.mode = m;
    G.bus.emit('mode', { mode: m, prev });
  };

  /* ───────── 게임 상태 ───────── */
  G.state = null;
  G.newState = function (opts) {
    opts = opts || {};
    return {
      v: G.VERSION,
      seed: opts.seed != null ? opts.seed : (Math.random() * 2 ** 31) | 0,
      player: { name: opts.playerName || '캠퍼', look: opts.look | 0, x: null, y: null, dir: 'down', map: 'island', hunger: 80, energy: 100 },
      pet: { kind: opts.petKind === 'cat' ? 'cat' : 'dog', variant: opts.petVariant | 0, name: opts.petName || (opts.petKind === 'cat' ? '나비' : '보리'), x: null, y: null, affection: 0, pettedToday: 0 },
      time: { day: 1, minutes: 8 * 60, weather: 'clear' },
      inv: { axe: 1, branch: 2, berry: 3 },
      placed: { island: [], home: [{ id: 'sleeping_bag', tx: 1, ty: 2 }] },
      home: { tier: 0, tx: null, ty: null, floor: 0, wall: 0 },
      res: {}, // 월드 섹터 전용: 채집해서 사라진 자원 { 'tx,ty': 다시 자라는 날 }
      crateDay: 2, // 다음 표류 상자가 떠내려오는 날
      stats: {}, // 누적 통계 (G.stat 로 올림)
      quests: {}, // 완료한 수첩 항목 { id: true }
      fishdex: {}, // { fishId: {n: 마릿수, best: 최대 cm} }
      blueprints: {}, // 찾은 설계도 { id: true }
      fuelBank: {}, // 거둬들인 불 가구의 남은 연료 { furnId: [분, ...] }
      flags: {}, // 한 번만 보여 주는 안내 등 { key: true }
      settings: Object.assign({ sfx: 0.8, music: 0.6, peace: false }, G.readSettings() || {}), // peace: 평화 모드(늑대 없음)
      savedAt: 0,
    };
  };

  /* 세이브/로드 (localStorage + 메모리 사본. 저장소를 못 써도 게임은 진행) */
  let memSave = null;
  const validSave = (s) => !!(s && s.v === G.VERSION && s.player && s.pet && s.time && s.inv && s.placed && s.home);
  G.validSave = validSave;
  /** 저장 상태: local=이 브라우저에 영구 저장됨, cloud=클라우드 저장 사용 가능 */
  G.saveInfo = { local: false, cloud: false };
  /** 저장. 반환값 true = 창을 닫아도 남는 곳(브라우저 저장소 또는 클라우드)에 저장됨. false = 이번 접속 동안만 유지 */
  G.save = function () {
    if (!G.state) return false;
    G.state.savedAt = Date.now();
    const json = JSON.stringify(G.state);
    memSave = json;
    let ok = false;
    try { localStorage.setItem(G.SAVE_KEY, json); ok = true; } catch (e) { /* 메모리 사본만 유지 */ }
    G.saveInfo.local = ok;
    G.bus.emit('saved', G.state);
    return ok || G.saveInfo.cloud;
  };
  /* 음량 설정은 세이브와 따로 기기에 기억한다(타이틀·새 게임에도 적용) */
  G.SETTINGS_KEY = 'campfire-island-settings-v1';
  G.readSettings = function () {
    try {
      const s = JSON.parse(localStorage.getItem(G.SETTINGS_KEY) || 'null');
      if (s && typeof s.sfx === 'number' && typeof s.music === 'number') return { sfx: U.clamp(s.sfx, 0, 1), music: U.clamp(s.music, 0, 1), peace: !!s.peace };
    } catch (e) { /* 무시 */ }
    return null;
  };
  G.writeSettings = function (s) {
    try { localStorage.setItem(G.SETTINGS_KEY, JSON.stringify({ sfx: s.sfx, music: s.music, peace: !!s.peace })); } catch (e) { /* 무시 */ }
  };
  G.readSave = function () {
    let raw = null;
    try { raw = localStorage.getItem(G.SAVE_KEY); } catch (e) { /* 저장소 사용 불가 */ }
    for (const r of [raw, memSave]) {
      if (!r) continue;
      try { const s = JSON.parse(r); if (validSave(s)) return G.migrate(s); } catch (e) { /* 깨진 저장 */ }
    }
    return null;
  };
  /** 다른 곳(클라우드 등)에서 가져온 저장을 이 기기의 저장으로 받아들임 (진행 중인 G.state는 건드리지 않음) */
  G.adoptSave = function (s) {
    if (!validSave(s)) return false;
    G.migrate(s);
    const json = JSON.stringify(s);
    memSave = json;
    try { localStorage.setItem(G.SAVE_KEY, json); } catch (e) { /* 무시 */ }
    return true;
  };
  G.clearSave = function () {
    memSave = null;
    try { localStorage.removeItem(G.SAVE_KEY); } catch (e) { /* 무시 */ }
    G.bus.emit('save:cleared');
  };

  /* ───────── 인벤토리 (칸 제한 없음) ───────── */
  G.inv = {
    /** id가 '@fish' 처럼 @로 시작하면 그 분류(cat) 전체 합계 */
    count(id) {
      if (id[0] === '@') {
        const cat = id.slice(1);
        let s = 0;
        for (const k in G.state.inv) if (G.ITEMS[k] && G.ITEMS[k].cat === cat) s += G.state.inv[k] | 0;
        return s;
      }
      return (G.state.inv[id] | 0);
    },
    has(id, n) { return G.inv.count(id) >= (n || 1); },
    add(id, n, silent) {
      n = n == null ? 1 : n;
      if (n <= 0) return;
      G.state.inv[id] = G.inv.count(id) + n;
      G.bus.emit('inv', { id, n });
      if (!silent) G.bus.emit('item:get', { id, n });
      G.quests.check();
    },
    remove(id, n) {
      n = n == null ? 1 : n;
      if (G.inv.count(id) < n) return false;
      if (id[0] === '@') {
        // 분류 차감: 흔한 것(rarity 낮은 것)부터 쓴다
        const cat = id.slice(1);
        const ids = Object.keys(G.state.inv).filter((k) => G.ITEMS[k] && G.ITEMS[k].cat === cat)
          .sort((a, b) => (G.ITEMS[a].rarity || 0) - (G.ITEMS[b].rarity || 0));
        for (const k of ids) {
          const take = Math.min(n, G.state.inv[k]);
          if (take > 0) { G.inv.remove(k, take); n -= take; }
          if (n <= 0) break;
        }
        return true;
      }
      const left = G.inv.count(id) - n;
      if (left <= 0) delete G.state.inv[id]; else G.state.inv[id] = left;
      G.bus.emit('inv', { id, n: -n });
      return true;
    },
    hasAll(cost) { for (const k in cost) if (G.inv.count(k) < cost[k]) return false; return true; },
    removeAll(cost) { if (!G.inv.hasAll(cost)) return false; for (const k in cost) G.inv.remove(k, cost[k]); return true; },
    /** [{id, n, def}] 분류순 정렬 */
    list() {
      const order = { tool: 0, food: 1, fish: 2, mat: 3, furn: 4, misc: 5 };
      return Object.keys(G.state.inv)
        .filter((id) => G.state.inv[id] > 0 && G.ITEMS[id])
        .map((id) => ({ id, n: G.state.inv[id], def: G.ITEMS[id] }))
        .sort((a, b) => (order[a.def.cat] - order[b.def.cat]) || a.def.name.localeCompare(b.def.name, 'ko'));
    },
  };

  /* 통계 올리기 → 수첩 자동 점검 */
  G.stat = function (key, n) {
    G.state.stats[key] = (G.state.stats[key] || 0) + (n == null ? 1 : n);
    G.quests.check();
  };

  /* ───────── 아늑함 점수 ─────────
   * 놓은 가구의 cozy 합. 같은 가구는 2개까지만 온전히 치고 3개째부터는 1/4.
   */
  G.cozy = function () {
    const seen = {};
    let sum = 0;
    for (const mapId of ['island', 'home']) {
      for (const o of G.state.placed[mapId] || []) {
        const d = G.FURN[o.id];
        if (!d) continue;
        seen[o.id] = (seen[o.id] || 0) + 1;
        sum += seen[o.id] <= 2 ? d.cozy : d.cozy / 4;
      }
    }
    sum += G.HOMES[G.state.home.tier].cozy;
    return Math.floor(sum);
  };

  /* ───────── 제작 ───────── */
  G.craft = {
    /** 해금 여부 */
    unlocked(r) {
      if (!r.need) return true;
      if (r.need.cozy && G.cozy() < r.need.cozy) return false;
      if (r.need.home != null && G.state.home.tier < r.need.home) return false;
      if (r.need.quest && !G.state.quests[r.need.quest]) return false;
      if (r.need.blueprint && !G.state.blueprints[r.need.blueprint]) return false;
      return true;
    },
    /** 작업대/불 근처인가. station 없으면 true. 'fire'는 불이 켜진 모닥불·벽난로·화덕만 */
    nearStation(r) {
      if (!r.station) return true;
      if (r.station === 'fire') return !!G.fire.nearest(4.5, true);
      if (!G.world || !G.world.nearFurn) return false;
      const p = G.state.player;
      return G.world.nearFurn(r.station, p.x, p.y, 4.5);
    },
    /** 만들 수 없는 이유(문자열) 또는 null */
    why(r) {
      if (!G.craft.unlocked(r)) {
        if (r.need.cozy && G.cozy() < r.need.cozy) return '아늑함 ' + r.need.cozy + ' 필요';
        if (r.need.home != null && G.state.home.tier < r.need.home) return G.HOMES[r.need.home].name + ' 필요';
        if (r.need.blueprint) return '설계도가 필요해요 (섬 어딘가의 유리병 편지)';
        return '아직 만들 수 없어요';
      }
      if (r.tool && !G.inv.has(r.tool)) return G.ITEMS[r.tool].name + ' 필요';
      if (!G.craft.nearStation(r)) {
        if (r.station === 'fire') return G.fire.nearest(4.5, false) ? '불이 꺼져 있어요. 장작을 넣어 주세요' : '모닥불 근처에서 만들 수 있어요';
        return G.FURN[r.station].name + ' 근처에서 만들 수 있어요';
      }
      if (!G.inv.hasAll(r.cost)) return '재료가 부족해요';
      return null;
    },
    can(r) { return G.craft.why(r) === null; },
    make(r) {
      if (!G.craft.can(r)) return false;
      G.inv.removeAll(r.cost);
      G.inv.add(r.out, r.n || 1);
      G.stat(r.tab === 'cook' ? 'cook' : 'craft');
      G.stat('made_' + r.out);
      G.sfx(r.tab === 'cook' ? 'cook' : 'craft');
      return true;
    },
  };

  /* ───────── 집(쉼터) 업그레이드 ───────── */
  G.home = {
    next() { return G.HOMES[G.state.home.tier + 1] || null; },
    why() {
      const h = G.home.next();
      if (!h) return '더 지을 수 있는 집이 없어요';
      if (G.cozy() < h.needCozy) return '아늑함 ' + h.needCozy + ' 필요';
      if (!G.inv.hasAll(h.cost)) return '재료가 부족해요';
      return null;
    },
    upgrade() {
      if (G.home.why()) return false;
      const h = G.home.next();
      G.inv.removeAll(h.cost);
      G.state.home.tier += 1;
      G.sfx('build');
      G.bus.emit('home:upgrade', { tier: G.state.home.tier });
      G.quests.check();
      return true;
    },
  };

  /* ───────── 먹기 / 반려동물 먹이 ───────── */
  G.eat = function (id) {
    const d = G.ITEMS[id];
    if (!d || !d.food || !G.inv.has(id)) return false;
    const p = G.state.player;
    G.inv.remove(id, 1);
    p.hunger = U.clamp(p.hunger + (d.food.hunger || 0), 0, 100);
    p.energy = U.clamp(p.energy + (d.food.energy || 0), 0, 100);
    G.stat('eat');
    G.sfx('eat');
    G.bus.emit('eat', { id });
    return true;
  };
  G.feedPet = function (id) {
    const d = G.ITEMS[id];
    if (!d || !d.pet || !G.inv.has(id)) return false;
    G.inv.remove(id, 1);
    G.state.pet.affection += d.pet;
    G.stat('petfeed');
    G.sfx(G.state.pet.kind === 'cat' ? 'meow' : 'bark');
    G.bus.emit('pet:fed', { id });
    return true;
  };
  /** 친밀도 단계 0..3 */
  G.petLevel = function () {
    const a = G.state.pet.affection;
    return a >= 100 ? 3 : a >= 50 ? 2 : a >= 20 ? 1 : 0;
  };
  G.PET_LEVEL_NAMES = ['아직 서먹한 사이', '친해지는 중', '단짝', '가족'];

  /* ───────── 수첩(퀘스트) ───────── */
  G.quests = {
    /** 목표 달성도 {cur, max} */
    progress(q) {
      const g = q.goal, s = G.state;
      let cur = 0;
      if (g.type === 'stat') cur = s.stats[g.key] || 0;
      else if (g.type === 'have') cur = G.inv.count(g.item);
      else if (g.type === 'placed') cur = ['island', 'home'].reduce((a, m) => a + (s.placed[m] || []).filter((o) => o.id === g.furn).length, 0);
      else if (g.type === 'home') cur = s.home.tier;
      else if (g.type === 'cozy') cur = G.cozy();
      else if (g.type === 'fishdex') cur = Object.keys(s.fishdex).length;
      else if (g.type === 'affection') cur = s.pet.affection;
      else if (g.type === 'blueprint') cur = Object.keys(s.blueprints || {}).length;
      const max = g.n || 1;
      return { cur: Math.min(cur, max), max };
    },
    /** 지금 진행 중인(아직 안 끝난) 항목들: 앞에서부터 최대 n개 */
    active(n) {
      const out = [];
      for (const q of G.QUESTS) {
        if (G.state.quests[q.id]) continue;
        out.push(q);
        if (out.length >= (n || 3)) break;
      }
      return out;
    },
    _busy: false,
    check() {
      if (!G.state || G.quests._busy || !G.QUESTS) return;
      G.quests._busy = true;
      try {
        // 순서대로 열리는 방식: 진행 중인 3개만 검사
        let again = true;
        while (again) {
          again = false;
          for (const q of G.quests.active(3)) {
            const p = G.quests.progress(q);
            if (p.cur >= p.max) {
              G.state.quests[q.id] = true;
              if (q.reward) for (const k in q.reward) G.inv.add(k, q.reward[k], true);
              G.bus.emit('quest:done', q);
              G.sfx('quest');
              again = true;
            }
          }
        }
      } finally { G.quests._busy = false; }
    },
  };

  /* ───────── 시간 ─────────
   * minutes: 자정 기준 분(0..1440). 실제 1초 = 게임 1.5분 (하루 16분).
   */
  G.time = {
    RATE: 1.5,
    hour() { return G.state.time.minutes / 60; },
    /** '오전 8:30' */
    label() {
      const m = Math.floor(G.state.time.minutes) % 1440;
      const h = Math.floor(m / 60), mm = Math.floor((m % 60) / 10) * 10;
      const ap = h < 12 ? '오전' : '오후';
      const h12 = h % 12 === 0 ? 12 : h % 12;
      return ap + ' ' + h12 + ':' + (mm < 10 ? '0' + mm : mm);
    },
    isNight() { const h = G.time.hour(); return h >= 20 || h < 5.5; },
    /** 어두움 0(낮)..1(한밤) */
    darkness() {
      const h = G.time.hour();
      if (h >= 6.5 && h < 18) return 0;
      if (h >= 18 && h < 20.5) return (h - 18) / 2.5;
      if (h >= 20.5 || h < 4.5) return 1;
      return 1 - (h - 4.5) / 2; // 4.5~6.5 새벽
    },
    /** 노을 정도 0..1 (17~20시) */
    sunset() {
      const h = G.time.hour();
      if (h < 16.5 || h > 20) return 0;
      return h < 18.5 ? (h - 16.5) / 2 : 1 - (h - 18.5) / 1.5;
    },
    /** 게임 시간 진행. 자정을 넘기면 day는 그대로(잠을 자야 다음 날) — 새벽 2시가 되면 'time:late' */
    advance(realDt) {
      const t = G.state.time;
      const before = t.minutes;
      t.minutes += realDt * G.time.RATE;
      G.fire.burn(realDt * G.time.RATE);
      G.smoke.tick(realDt * G.time.RATE);
      if (t.minutes >= 1440) t.minutes -= 1440;
      const lateBefore = before >= 120 && before < 300;
      const lateNow = t.minutes >= 120 && t.minutes < 300;
      if (lateNow && !lateBefore) G.bus.emit('time:late');
    },
    /** 낮잠: 같은 날 안에서 시간을 건너뛴다. 자는 동안 불은 1/4 속도로 타고, 훈제는 그대로 진행된다 */
    nap(minutes) {
      const t = G.state.time;
      const m = Math.max(0, Math.min(minutes, 1439 - t.minutes));
      t.minutes += m;
      G.fire.burn(m * 0.25);
      G.smoke.tick(m);
      return m;
    },
    /** 다음 날 아침으로 (잠자기/기절). wake: 일어나는 시각(분) */
    nextDay(wake) {
      const t = G.state.time;
      // 자정 전에 잤으면 날짜 +1, 자정 넘어(새벽)에 잤으면 이미 달력상 다음 날이지만 게임 day는 한 번만 올린다
      t.day += 1;
      t.minutes = wake || 7 * 60;
      const r = Math.random();
      t.weather = r < 0.6 ? 'clear' : r < 0.82 ? 'cloudy' : 'rain';
      if (t.day <= 2) t.weather = 'clear';
      G.state.pet.pettedToday = 0;
      G.fire.burn(120); // 자는 동안 불은 2시간어치만 탄다
      G.smoke.tick(600);
      G.traps.roll();
      G.bus.emit('day:new', { day: t.day, weather: t.weather });
      G.quests.check();
    },
  };


  /* ═════════ 2차 확장 규칙: 불(장작) · 덫 · 훈제소 · 설계도 ═════════ */

  /** 게임플레이가 `ui:open` 을 보내기 직전에 "지금 다루는 가구(obj)"를 넣어 둔다 (요리: 불, 훈제: 훈제소) */
  G.target = null;
  /** 놓인 가구 전부 순회 fn(obj, mapId) */
  G.eachPlaced = function (fn) {
    if (!G.state) return;
    for (const m of ['island', 'home']) for (const o of (G.state.placed[m] || [])) fn(o, m);
  };
  /** 드롭 표를 굴려 [{id, n}] */
  G.rollDrops = function (drops) {
    const out = [];
    for (const d of drops || []) {
      if (d.p != null && Math.random() > d.p) continue;
      const n = U.randi(d.min, d.max);
      if (n > 0) out.push({ id: d.id, n });
    }
    return out;
  };
  /** 옛 저장에 새 필드를 채운다 */
  G.migrate = function (s) {
    if (!s.blueprints) s.blueprints = {};
    if (!s.fuelBank) s.fuelBank = {};
    if (!s.flags) s.flags = {};
    if (!s.settings) s.settings = { sfx: 0.8, music: 0.6 };
    if (s.settings.peace == null) s.settings.peace = false;
    for (const m of ['island', 'home']) {
      for (const o of (s.placed[m] || [])) {
        const d = G.FURN[o.id];
        if (!d) continue;
        if (d.kind === 'fire' && typeof o.fuel !== 'number') o.fuel = 12 * 60;
        if (d.kind === 'smoker' && !Array.isArray(o.slots)) o.slots = [];
        if (d.kind === 'trap' && o.catch === undefined) o.catch = null;
      }
    }
    return s;
  };

  /* ───── 불: 모닥불·벽난로·돌 화덕은 장작이 있어야 탄다 ─────
   * obj.fuel = 남은 불 시간(게임 분). 처음 놓을 때 12시간. 나무 1개 = 4시간, 나뭇가지 1개 = 1시간, 최대 16시간.
   * 장작 더미(firewood_rack)가 2칸 안에 있으면 절반 속도로 탄다. 돌 화덕도 절반 속도(둘 다면 1/4).
   * 거둬들이면 남은 연료를 state.fuelBank[id]에 맡겨 두었다가 다시 놓을 때 돌려준다(거뒀다 놓아 연료를 채우는 꼼수 방지).
   * 남은 시간이 1시간 아래로 내려가는 순간 `fire:low {obj,map}`.
   * 꺼진 불: 빛·요리·불멍 불가. 스프라이트는 f_<id>_out.
   */
  G.fire = {
    MAX: 16 * 60, START: 12 * 60, LOW: 60, FUEL: { wood: 240, branch: 60 },
    isFire(o) { const d = o && G.FURN[o.id]; return !!d && d.kind === 'fire'; },
    isLit(o) { return G.fire.isFire(o) && (typeof o.fuel !== 'number' || o.fuel > 0); },
    /** 남은 시간(시간 단위, 소수) */
    hours(o) { return Math.max(0, typeof o.fuel === 'number' ? o.fuel : G.fire.START) / 60; },
    /** 0..1 */
    ratio(o) { return U.clamp(G.fire.hours(o) * 60 / G.fire.MAX, 0, 1); },
    /** 지금 넣을 수 있는 땔감 아이템 id (나무 우선) 또는 null */
    fuelItem() { return G.inv.has('wood') ? 'wood' : G.inv.has('branch') ? 'branch' : null; },
    /** 장작 넣기. 반환: 'ok' | 'full' | 'none' */
    add(o) {
      if (!G.fire.isFire(o)) return 'none';
      if (typeof o.fuel !== 'number') o.fuel = G.fire.START;
      if (o.fuel > G.fire.MAX - 30) return 'full';
      const id = G.fire.fuelItem();
      if (!id) return 'none';
      const was = o.fuel > 0;
      G.inv.remove(id, 1);
      o.fuel = Math.min(G.fire.MAX, Math.max(0, o.fuel) + G.fire.FUEL[id]);
      G.stat('fuel');
      G.sfx('fuel');
      G.bus.emit('fire:fed', { obj: o, relit: !was });
      return 'ok';
    },
    burn(minutes) {
      if (!G.state || !(minutes > 0)) return;
      for (const m of ['island', 'home']) {
        const list = G.state.placed[m] || [];
        let racks = null;
        for (const o of list) {
          if (!G.fire.isFire(o)) continue;
          if (typeof o.fuel !== 'number') o.fuel = G.fire.START;
          if (o.fuel <= 0) continue;
          if (!racks) racks = list.filter((r) => r.id === 'firewood_rack');
          const d = G.FURN[o.id];
          const near = racks.some((r) => r.tx >= o.tx - 2 && r.tx <= o.tx + d.w + 1 && r.ty >= o.ty - 2 && r.ty <= o.ty + d.h + 1);
          const was = o.fuel;
          o.fuel -= minutes * (near ? 0.5 : 1) * (o.id === 'stone_oven' ? 0.5 : 1);
          if (o.fuel <= 0) { o.fuel = 0; G.bus.emit('fire:out', { obj: o, map: m }); }
          else if (was > G.fire.LOW && o.fuel <= G.fire.LOW) G.bus.emit('fire:low', { obj: o, map: m });
        }
      }
    },
    /** 플레이어가 있는 맵에서 반경(칸) 안의 가장 가까운 불. litOnly면 켜진 불만 */
    nearest(radiusTiles, litOnly) {
      if (!G.state) return null;
      const p = G.state.player;
      if (p.x == null) return null;
      let best = null, bd = (radiusTiles || 4.5) * 16;
      for (const o of (G.state.placed[p.map] || [])) {
        if (!G.fire.isFire(o) || (litOnly && !G.fire.isLit(o))) continue;
        const d = G.FURN[o.id];
        const dist = Math.hypot((o.tx + d.w / 2) * 16 - p.x, (o.ty + d.h / 2) * 16 - (p.y - 6));
        if (dist <= bd) { bd = dist; best = o; }
      }
      return best;
    },
  };

  /* ───── 덫: 다음 날 아침 작은 동물이 들어와 있다 ─────
   * obj.catch = null | 'rabbit' | 'pheasant' | 'duck'. 캠프(문)에서 8칸 이상 떨어져야 잘 잡힌다.
   */
  G.traps = {
    /** 캠프(집 문)에서 8칸 이상 떨어졌나 — 가까우면 동물이 잘 안 온다 */
    far(o) { const h = G.state.home; return h.tx == null || Math.hypot(o.tx - h.tx, o.ty - h.ty) >= 8; },
    roll() {
      const h = G.state.home;
      for (const o of (G.state.placed.island || [])) {
        const d = G.FURN[o.id];
        if (!d || d.kind !== 'trap' || o.catch) continue;
        if (Math.random() < (G.traps.far(o) ? 0.6 : 0.15)) {
          const r = Math.random();
          o.catch = r < 0.55 ? 'rabbit' : r < 0.85 ? 'pheasant' : 'duck';
        }
      }
    },
    /** 덫 살펴보기. 반환: 얻은 것 [{id,n}] (비어 있으면 null) */
    collect(o) {
      if (!o || !o.catch) return null;
      const a = G.ANIMALS[o.catch];
      const got = G.rollDrops(a ? a.drops : []);
      o.catch = null;
      for (const g of got) G.inv.add(g.id, g.n);
      G.stat('trap');
      G.sfx('pickup');
      return got;
    },
  };

  /* ───── 훈제소: obj.slots = [{in, out, left(분), total}] 최대 4칸 ───── */
  G.smoke = {
    SLOTS: 4,
    slots(o) { return o.slots || (o.slots = []); },
    /** 이 아이템을 훈제할 수 있나 → 규칙 {out, min} 또는 null */
    rule(itemId) {
      const d = G.ITEMS[itemId];
      if (!d) return null;
      if (d.cat === 'fish') return G.SMOKE['@fish'];
      return G.SMOKE[itemId] || null;
    },
    /** 가방에서 훈제할 수 있는 것 [{id, n, def}] */
    candidates() { return G.inv.list().filter((it) => !!G.smoke.rule(it.id)); },
    put(o, itemId) {
      const rule = G.smoke.rule(itemId);
      const sl = G.smoke.slots(o);
      if (!rule || sl.length >= G.smoke.SLOTS || !G.inv.has(itemId)) return false;
      G.inv.remove(itemId, 1);
      sl.push({ in: itemId, out: rule.out, left: rule.min, total: rule.min });
      G.sfx('cook');
      G.bus.emit('smoke:change', o);
      return true;
    },
    ready(o) { return G.smoke.slots(o).filter((s) => s.left <= 0).length; },
    active(o) { return G.smoke.slots(o).some((s) => s.left > 0); },
    /** 다 된 것 꺼내기. 반환: 꺼낸 개수 */
    take(o) {
      const sl = G.smoke.slots(o);
      let n = 0;
      for (let i = sl.length - 1; i >= 0; i--) {
        if (sl[i].left <= 0) { G.inv.add(sl[i].out, 1); sl.splice(i, 1); n++; G.stat('smoke'); }
      }
      if (n) { G.sfx('pickup'); G.bus.emit('smoke:change', o); }
      return n;
    },
    tick(minutes) {
      if (!G.state || !(minutes > 0)) return;
      for (const o of (G.state.placed.island || [])) {
        if (!o.slots || !o.slots.length) continue;
        let done = false;
        for (const s of o.slots) {
          if (s.left > 0) { s.left -= minutes; if (s.left <= 0) { s.left = 0; done = true; } }
        }
        if (done) G.bus.emit('smoke:done', o);
      }
    },
  };

  /* ───── 설계도(유리병 편지) ───── */
  G.blueprints = {
    count() { return Object.keys(G.state.blueprints || {}).length; },
    has(id) { return !!(G.state.blueprints && G.state.blueprints[id]); },
    /** 유리병을 주웠을 때. 다음 설계도를 얻고 반환(다 모았으면 null) */
    find() {
      const b = (G.BLUEPRINTS || []).find((x) => !G.state.blueprints[x.id]);
      if (!b) return null;
      G.state.blueprints[b.id] = true;
      G.stat('blueprint');
      G.sfx('quest');
      G.bus.emit('blueprint:found', b);
      return b;
    },
  };

  /** 가구의 지금 모습: {sprite, frame(null이면 애니메이션), lit(빛·불티 여부), smoke(연기 파티클)} — 월드가 그릴 때 쓴다 */
  G.furnLook = function (o) {
    const d = G.FURN[o.id];
    if (!d) return { sprite: 'f_' + o.id, frame: 0, lit: false, smoke: false };
    if (d.kind === 'fire') {
      const lit = G.fire.isLit(o);
      return { sprite: lit ? d.sprite : d.sprite + '_out', frame: lit ? null : 0, lit, smoke: false };
    }
    if (d.kind === 'trap') return { sprite: d.sprite, frame: o.catch ? 1 : 0, lit: true, smoke: false };
    if (d.kind === 'smoker') { const a = G.smoke.active(o); return { sprite: d.sprite, frame: a ? null : 0, lit: true, smoke: a }; }
    if (d.kind === 'hide') return { sprite: d.sprite, frame: G.game && G.game.hiddenIn === o ? 1 : 0, lit: true, smoke: false };
    return { sprite: d.sprite, frame: null, lit: true, smoke: false };
  };

  // 놓을 때 상태 필드 초기화 / 거둘 때 안에 든 것 돌려주기
  G.bus.on('placed', (o) => {
    const d = o && G.FURN[o.id];
    if (!d) return;
    if (d.kind === 'fire') {
      const bank = G.state.fuelBank && G.state.fuelBank[o.id];
      o.fuel = bank && bank.length ? bank.pop() : G.fire.START;
    }
    if (d.kind === 'smoker') o.slots = [];
    if (d.kind === 'trap') o.catch = null;
  });
  G.bus.on('unplaced', (o) => {
    const d = o && G.FURN[o.id];
    if (!d) return;
    if (d.kind === 'fire') {
      const fb = G.state.fuelBank || (G.state.fuelBank = {});
      (fb[o.id] || (fb[o.id] = [])).push(Math.max(0, typeof o.fuel === 'number' ? Math.round(o.fuel) : G.fire.START));
    }
    if (d.kind === 'smoker' && o.slots) { for (const s of o.slots) G.inv.add(s.left <= 0 ? s.out : s.in, 1); o.slots = []; }
    if (d.kind === 'trap' && o.catch) G.traps.collect(o);
  });

  /* 디버그 훅 (검수/자동 테스트용) */
  G.debug = {};
})();
