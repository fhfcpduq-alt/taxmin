/* 모닥불 섬 — main.js
 * 부팅, 프레임 루프, 새 게임/이어하기, 자동 저장, 환경음 장면 전달.
 */
(function () {
  'use strict';
  const G = window.G;
  const U = G.util;
  const call = (obj, fn, a, b) => { if (obj && typeof obj[fn] === 'function') return obj[fn](a, b); };

  let last = 0, sceneT = 0, saveT = 0, running = false;

  /* 타이틀 배경용 임시 상태로 월드를 띄운다 */
  function bootTitle() {
    G.state = G.newState({ seed: (G.world && G.world.DEFAULT_SEED) || 7 });
    G.mode = 'title';
    call(G.world, 'init', G.state);
    if (G.audio) call(G.audio, 'setVolume', G.state.settings.sfx, G.state.settings.music);
    titleCam.t = 0;
  }
  const titleCam = { t: 0 };

  function beginPlay(isNew) {
    const ds = G.readSettings();
    G.migrate(G.state);
    if (ds) Object.assign(G.state.settings, ds);
    call(G.world, 'init', G.state);
    call(G.game, 'init', G.state);
    if (G.refreshBottleHint) G.refreshBottleHint();
    if (G.audio && G.state.settings) call(G.audio, 'setVolume', G.state.settings.sfx, G.state.settings.music);
    G.setMode('play');
    G.bus.emit('game:started', { isNew: !!isNew });
    G.quests.check();
    if (isNew) G.save();
  }

  /** 새 게임 */
  G.start = function (opts) {
    opts = opts || {};
    if (opts.seed == null) opts.seed = (G.world && G.world.DEFAULT_SEED) || 7;
    const keep = G.state && G.state.settings;
    G.state = G.newState(opts);
    if (keep) G.state.settings = keep;
    beginPlay(true);
  };
  /** 이어하기 */
  G.hasSave = function () { return !!G.readSave(); };
  G.continue = function () {
    const s = G.readSave();
    if (!s) return false;
    G.state = s;
    beginPlay(false);
    return true;
  };
  /** 타이틀로 돌아가기(처음부터 다시) */
  G.toTitle = function () {
    bootTitle();
    G.bus.emit('mode', { mode: 'title', prev: 'play' });
  };
  G.debug.start = function (opts) { G.start(Object.assign({ petKind: 'dog', petName: '보리' }, opts || {})); };

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;

    try {
      if (G.mode === 'title') {
        // 섬 위를 천천히 훑는 카메라
        titleCam.t += dt;
        if (G.world && G.world.map && G.world.setCameraTarget) {
          const m = G.world.map;
          const cx = m.w * 8 + Math.cos(titleCam.t * 0.07) * m.w * 3.2;
          const cy = m.h * 8 + Math.sin(titleCam.t * 0.09) * m.h * 2.6;
          G.world.setCameraTarget(cx, cy, titleCam.t < 0.1);
        }
      } else {
        call(G.game, 'update', dt);
      }
      call(G.world, 'update', dt);
      call(G.ui, 'update', dt);
      call(G.audio, 'update', dt);

      const ctx = G.view.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = G.PAL.abyss;
      ctx.fillRect(0, 0, G.view.w, G.view.h);
      call(G.world, 'render', ctx);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      if (G.mode !== 'title') call(G.game, 'renderOverlay', ctx);
      call(G.ui, 'renderOverlay', ctx);
      G.view.present();
    } catch (e) {
      console.error('[frame]', e);
    }
    G.input.endFrame();

    // 환경음 장면 (0.25초마다)
    sceneT -= dt;
    if (sceneT <= 0) {
      sceneT = 0.25;
      sendScene();
    }
    // 자동 저장 (조작 중 60초마다)
    if (G.mode === 'play') {
      saveT += dt;
      if (saveT > 60) { saveT = 0; G.save(); }
    }
  }

  let lastSettings = '';
  function sendScene() {
    if (G.state && G.state.settings) {
      // 음량이 바뀌면 기기에 기억
      const k = G.state.settings.sfx + '/' + G.state.settings.music;
      if (k !== lastSettings) { if (lastSettings) G.writeSettings(G.state.settings); lastSettings = k; }
    }
    if (!G.audio || !G.audio.setScene || !G.state) return;
    const p = G.state.player;
    const title = G.mode === 'title';
    const indoors = !title && p.map === 'home';
    let fire = 0, water = title ? 0.7 : 0;
    if (!title && G.world && p.x != null) {
      // 타닥 소리는 켜진 불에서만 난다
      for (const o of (G.state.placed[p.map] || [])) {
        if (!G.fire.isLit(o)) continue;
        const d = G.FURN[o.id];
        const dist = Math.hypot((o.tx + d.w / 2) * 16 - p.x, (o.ty + d.h / 2) * 16 - (p.y - 6));
        fire = Math.max(fire, U.clamp(1 - dist / 90, 0, 1));
      }
      if (!indoors && G.world.waterDist) {
        const d = G.world.waterDist(p.x, p.y);
        water = U.clamp(1 - d / 110, 0.12, 1);
      }
    }
    G.audio.setScene({ night: G.time.darkness(), rain: G.state.time.weather === 'rain', fire, water, indoors, title });
  }

  // 밤사이 유리병이 떠밀려 오면 아침에 알려 준다 (월드가 `bottle:arrived` 를 보냄)
  // 방향 단서: 텐트 문에서 본 8방위. 수첩의 유리병 목표 설명도 지금 놓여 있는 병 쪽으로 바꿔 준다.
  function bottleDir(b) {
    const d = G.world && G.world.homeDoor ? G.world.homeDoor() : null;
    if (!d || !b) return '';
    const dx = b.tx - d.tx, dy = b.ty - d.ty;
    const ns = dy < -Math.abs(dx) * 0.4 ? '북' : dy > Math.abs(dx) * 0.4 ? '남' : '';
    const ew = dx < -Math.abs(dy) * 0.4 ? '서' : dx > Math.abs(dy) * 0.4 ? '동' : '';
    return (ns + ew) + '쪽';
  }
  const BOTTLE_DESC = {};
  function refreshBottleHint() {
    try {
      const list = G.debug && G.debug.world && G.debug.world.bottles ? G.debug.world.bottles() : [];
      const d = G.world.homeDoor();
      let best = null, bd = 1e9;
      for (const b of list) { const k = Math.hypot(b.tx - d.tx, b.ty - d.ty); if (k < bd) { bd = k; best = b; } }
      for (const q of G.QUESTS) {
        if (!q.goal || q.goal.type !== 'blueprint') continue;
        if (!(q.id in BOTTLE_DESC)) BOTTLE_DESC[q.id] = q.desc;
        q.desc = best ? '텐트에서 ' + bottleDir(best) + ' 섬 끝자락에 유리병이 반짝여요.' : (G.blueprints.count() >= 4 ? BOTTLE_DESC[q.id] : '다음 유리병은 며칠 뒤 아침에 떠밀려 와요.');
      }
    } catch (e) { /* 단서 없이 진행 */ }
  }
  let lastBottleToast = -1e9;
  G.bus.on('bottle:arrived', (b) => {
    refreshBottleHint();
    if (G.mode === 'title' || performance.now() - lastBottleToast < 1500) return;
    lastBottleToast = performance.now();
    G.toast('밤사이 유리병이 떠밀려 왔어요. 텐트에서 ' + bottleDir(b) + ' 섬 끝자락을 살펴봐요.');
  });
  G.bus.on('blueprint:found', () => setTimeout(refreshBottleHint, 0));
  G.bus.on('day:new', () => setTimeout(refreshBottleHint, 0));
  G.refreshBottleHint = refreshBottleHint;

  /* ───────── 클라우드 저장 ─────────
   * 로그인한 사람마다 자기만 볼 수 있는 저장 칸(data/users/<id>/save)에 진행 상황을 올려 둔다.
   * 이 기기 저장(localStorage)이 기본이고, 클라우드는 다른 기기·브라우저에서 이어하기 위한 사본.
   * 쓸 수 없는 환경이면 조용히 건너뛴다.
   */
  const cloud = { ref: null, ready: false, busy: false, dirty: false, last: 0, timer: 0 };
  async function initCloud() {
    try {
      if (!window.claude || !window.claude.use) return;
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      if (!db || !user) return;
      const uid = await user.id();
      if (!uid) return;
      cloud.ref = db.doc('data/users/' + uid + '/save');
      // 확정된 답(fromCache 아님)을 받을 때까지 최대 3번 읽는다. 못 받으면 클라우드에 쓰지 않는다.
      let snap = null;
      for (let i = 0; i < 3; i++) {
        snap = await cloud.ref.get();
        if (!snap.metadata || !snap.metadata.fromCache) break;
        snap = null;
        await new Promise((r) => setTimeout(r, 3000));
      }
      if (!snap) return;
      const local = G.readSave();
      let remote = null;
      if (snap.exists) {
        try { const d = snap.data(); remote = d && typeof d.json === 'string' ? JSON.parse(d.json) : null; } catch (e) { remote = null; }
        if (!G.validSave(remote)) remote = null;
      }
      if (remote && (!local || (remote.savedAt || 0) > (local.savedAt || 0))) {
        // 다른 기기에서 더 최근에 저장한 캠프 → 타이틀에 있을 때만 받아들인다
        if (G.mode === 'title') { G.adoptSave(remote); G.bus.emit('save:restored', remote); }
      } else if (local) {
        cloud.dirty = true;
      }
      cloud.ready = true;
      G.saveInfo.cloud = true;
      G.bus.on('saved', () => { cloud.dirty = true; pushCloud(); });
      G.bus.on('save:cleared', () => {
        cloud.dirty = false;
        if (cloud.ref) cloud.ref.delete().catch(() => {});
      });
      pushCloud();
    } catch (e) { /* 클라우드 없이 진행 */ }
  }
  function pushCloud() {
    if (!cloud.ready || !cloud.dirty || cloud.busy) return;
    const wait = 20000 - (Date.now() - cloud.last);
    if (wait > 0) {
      if (!cloud.timer) cloud.timer = setTimeout(() => { cloud.timer = 0; pushCloud(); }, wait);
      return;
    }
    const s = G.readSave();
    if (!s) { cloud.dirty = false; return; }
    cloud.busy = true; cloud.dirty = false; cloud.last = Date.now();
    cloud.ref.set({ json: JSON.stringify(s), savedAt: s.savedAt || 0, day: s.time.day })
      .catch((e) => { if (e && (e.code === 'invalid_argument' || e.code === 'revoked' || e.code === 'not_granted')) { cloud.ready = false; G.saveInfo.cloud = false; } })
      .then(() => { cloud.busy = false; if (cloud.dirty) pushCloud(); });
  }

  function unlockAudio() {
    call(G.audio, 'unlock');
  }

  function boot() {
    G.view.init(document.getElementById('game'));
    call(G.audio, 'init');
    bootTitle();
    call(G.ui, 'init');
    ['pointerdown', 'keydown', 'touchend'].forEach((ev) => window.addEventListener(ev, unlockAudio, { passive: true }));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && G.mode !== 'title') G.save();
    });
    G.bus.on('day:new', () => { saveT = 0; });
    const markMode = () => { document.body.setAttribute('data-mode', G.mode); };
    G.bus.on('mode', markMode); markMode();
    // 새 버전 배포로 페이지가 다시 열려도 하던 자리에서 이어서
    const hot = window.claude && window.claude.hot;
    if (hot) {
      const resume = (d) => {
        if (d && G.validSave(d.state) && G.mode === 'title') { G.state = d.state; beginPlay(false); }
      };
      try {
        if (hot.snapshot) hot.snapshot(() => (G.mode !== 'title' && G.state ? { state: G.state } : {}));
        if (hot.ready) hot.ready(resume); else if (hot.data) resume(hot.data);
      } catch (e) { /* 무시 */ }
    }
    initCloud();
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
