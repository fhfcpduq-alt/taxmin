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
    titleCam.t = 0;
  }
  const titleCam = { t: 0 };

  function beginPlay(isNew) {
    call(G.world, 'init', G.state);
    call(G.game, 'init', G.state);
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

  function sendScene() {
    if (!G.audio || !G.audio.setScene || !G.state) return;
    const p = G.state.player;
    const title = G.mode === 'title';
    const indoors = !title && p.map === 'home';
    let fire = 0, water = title ? 0.7 : 0;
    if (!title && G.world && p.x != null) {
      if (G.world.nearestOfKind) {
        const f = G.world.nearestOfKind('fire', p.x, p.y);
        if (f) fire = U.clamp(1 - f.dist / 90, 0, 1);
      }
      if (!indoors && G.world.waterDist) {
        const d = G.world.waterDist(p.x, p.y);
        water = U.clamp(1 - d / 110, 0.12, 1);
      }
    }
    G.audio.setScene({ night: G.time.darkness(), rain: G.state.time.weather === 'rain', fire, water, indoors, title });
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
    // 새 버전 배포로 페이지가 다시 열려도 진행 상황 유지
    const hot = window.claude && window.claude.hot;
    if (hot && hot.snapshot) {
      try { hot.snapshot(() => (G.mode !== 'title' && G.state ? { state: G.state } : {})); } catch (e) { /* 무시 */ }
    }
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
