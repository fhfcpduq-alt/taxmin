/* 모닥불 섬 — game.js (게임플레이 섹터)
 * 플레이어 이동·행동, 채집, 낚시, 활 사냥, 동물·반려동물 AI, 생존 수치, 앉기/불멍, 잠자기, 집 드나들기.
 * 규칙(인벤토리·제작·시간·수첩)은 core.js 것을 그대로 호출한다. 여기에는 런타임 상태만 둔다.
 * G.world / G.ui 가 없거나 일부 함수가 없어도 죽지 않게 방어한다.
 */
(function () {
  'use strict';
  const G = window.G;
  const U = G.util;
  const PAL = G.PAL;
  const TILE = G.TILE || 16;

  /* ───────── 상수 ───────── */
  const R_PLAYER = 5;         // 플레이어 충돌 반경(px)
  const R_PET = 4;
  const R_ANIMAL = 4;
  const SPEED = 62;           // 걷는 속도(px/s)
  const HUNGER_PER_MIN = 55 / 1080; // 06~24시(1080분) 동안 약 55 감소
  const BOW_RANGE = 110;
  const BOW_RELOAD = 0.6;
  const ARROW_SPEED = 230;
  const FIRE_RANGE = 3 * TILE; // 불멍 판정(모닥불 3칸)
  const PET_MAX_PER_DAY = 5;
  const SIT_UP = 7;           // 앉은 모습을 의자 바닥선에서 이만큼 올려 그린다(의자 앞면이 보이게)
  const RETRIEVE_MAX = 6;     // 사냥감 물어 오기 제한 시간(초). 넘으면 바로 지급
  const ALERT_RANGE = 9 * 16; // 강아지가 동물 기척을 알아채는 거리
  const ALERT_CD = 25, WATER_CD = 40;
  // 2차 확장
  const WOLF_LIGHT = 7 * TILE;   // 늑대는 켜진 불빛 가구에서 이만큼 안으로 못 들어온다
  const WOLF_LAMP = 4 * TILE;    // 손 랜턴을 든 플레이어에게는 이만큼
  const WOLF_TOUCH = 20;         // 이 거리 안에 닿으면 깜짝 놀람
  const WOLF_ALERT = 10 * TILE;  // 반려동물이 늑대를 알아채는 거리
  const WOLF_SCARE = 10;         // 놀랐을 때 줄어드는 기력
  const WOLF_SPARE = 20;         // 늑대 때문에 기력이 이 값 아래로 내려가지는 않는다(이미 이 값 이하면 그대로)
  const TRACK_GAP = 14, TRACK_LIFE = 25, TRACK_MAX = 80;
  const TRACK_FRAME = { rabbit: 0, wolf: 0, deer: 1, boar: 1 }; // 0 발바닥 / 1 발굽
  const HIDE_NEAR = 2 * TILE, HIDE_FAR = 5 * TILE; // 숨어 있으면 동물이 이 고리 안으로 다가온다
  const BIG = { boar: 1, deer: 1, wolf: 1 };       // 몸집 큰 동물(그림자·화살 판정)
  const DIRV = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

  const NODE_HINT = {
    tree_pine: '나무 베기', tree_broad: '나무 베기', tree_palm: '코코넛 따기',
    rock: '바위 깨기', ore: '철광석 캐기', bush_berry: '산딸기 따기', mushroom: '버섯 따기',
    flower: '들꽃 꺾기', tallgrass: '풀 뜯기', branch: '나뭇가지 줍기', pebble: '조약돌 줍기',
    driftwood: '유목 줍기', shell: '조개껍데기 줍기', crate: '상자 열기', bottle: '유리병 줍기',
  };
  const GIFTS = {
    dog: [{ id: 'branch', w: 30 }, { id: 'stone', w: 26 }, { id: 'shell', w: 20 }, { id: 'mushroom', w: 19 }, { id: 'iron', w: 5 }],
    cat: [{ id: 'feather', w: 28 }, { id: 'flower', w: 28 }, { id: 'horse_mackerel', w: 20 }, { id: 'shell', w: 24 }],
  };

  /* ───────── 런타임 상태 (세이브에 넣지 않는다) ───────── */
  let ready = false;
  let P = null;        // 플레이어
  let pet = null;      // 반려동물
  let animals = [];
  let arrows = [];
  let F = null;        // 낚시 진행 상태
  let clock = 0;       // 애니메이션용 누적 시간
  let lastHint;        // 마지막으로 알린 힌트 문구(undefined = 아직 안 알림)
  let curTarget = null;
  let spawnT = 0;
  let pendingLate = false;
  let collapsing = false;
  let cutGuard = 0;    // 연출(cut)이 끝나지 않을 때를 대비한 안전 타이머
  let forcedFish = null;
  let toastCd = {};    // 같은 안내를 연달아 띄우지 않기
  let warnedTired = false, warnedHungry = false;
  let unstuckT = 0;
  let pendingUnstuck = false;
  let noSpawn = false;  // 검수용: 동물 리스폰 끄기
  let hidden = null;   // 사냥 은신처에 숨은 상태 {obj, rx, ry, t}
  let tracks = [];     // 발자국 [{x, y, f, t}]
  let floats = [];     // 머리 위로 떠오르는 아이콘 [{spr, x, y, t, delay, dur}]
  let wolfCd = 20;     // 늑대가 다시 나타날 수 있을 때까지(초)
  let wolfT = 0;       // 늑대 등장 점검 주기
  let wasDark = false; // 지난 점검 때 밤이었나(밤이 막 시작되면 한동안은 조용하다)
  let wolfAlertCd = 0; // 반려동물의 늑대 경고 간격
  let quackCd = 0;
  const trapSeen = new WeakSet(); // 반려동물이 이미 알려 준 덫

  /* ───────── 월드 어댑터 (없으면 무난한 기본값) ───────── */
  const hasW = (n) => !!(G.world && typeof G.world[n] === 'function');
  const wx = {
    cur() { return (G.world && G.world.cur) || (G.state && G.state.player.map) || 'island'; },
    tile(tx, ty) { return hasW('tile') ? G.world.tile(tx, ty) : G.T.GRASS; },
    isWater(tx, ty) { return hasW('isWater') ? !!G.world.isWater(tx, ty) : false; },
    waterKind(tx, ty) { return hasW('waterKind') ? G.world.waterKind(tx, ty) : null; },
    blocked(cx, cy, r) { return hasW('blocked') ? !!G.world.blocked(cx, cy, r) : false; },
    move(ent, dx, dy, r) {
      if (hasW('move')) return G.world.move(ent, dx, dy, r) || { hitX: false, hitY: false };
      ent.x += dx; ent.y += dy;
      return { hitX: false, hitY: false };
    },
    nodeAt(tx, ty) { return hasW('nodeAt') ? G.world.nodeAt(tx, ty) || null : null; },
    placedAt(tx, ty) { return hasW('placedAt') ? G.world.placedAt(tx, ty) || null : null; },
    homeDoor() { return hasW('homeDoor') ? G.world.homeDoor() : null; },
    homeExit() { return hasW('homeExit') ? G.world.homeExit() : null; },
    fire(x, y) { // 가장 가까운 '켜진' 불까지 거리(px) 또는 Infinity — 꺼진 불은 불 곁으로 치지 않는다
      if (hasW('furnOfKind')) {
        let best = Infinity;
        for (const f of G.world.furnOfKind('fire') || []) {
          if (!isLit(f.obj)) continue;
          const d = Math.hypot(f.cx - x, f.cy - y);
          if (d < best) best = d;
        }
        return best;
      }
      if (!hasW('nearestOfKind')) return Infinity;
      const f = G.world.nearestOfKind('fire', x, y);
      return f && typeof f.dist === 'number' && isLit(f.obj) ? f.dist : Infinity;
    },
    fx(type, x, y, opts) { if (G.world && G.world.fx && typeof G.world.fx.spawn === 'function') G.world.fx.spawn(type, x, y, opts); },
    shake(a) { if (hasW('shake')) G.world.shake(a); },
    cam() { return (G.world && G.world.cam) || { x: 0, y: 0 }; },
  };
  const onIsland = () => wx.cur() === 'island';
  const isLit = (obj) => (G.fire && typeof G.fire.isLit === 'function' ? G.fire.isLit(obj) : true);
  const lookOf = (obj) => (typeof G.furnLook === 'function' ? G.furnLook(obj) : { lit: true });

  /* ───────── 작은 도우미 ───────── */
  const tileOf = (v) => Math.floor(v / TILE);
  const isActive = (m) => m === 'play' || m === 'fishing' || m === 'build';
  function josa(word, a, b) { // 받침 있으면 a, 없으면 b
    const c = word.charCodeAt(word.length - 1);
    if (c < 0xac00 || c > 0xd7a3) return b;
    return (c - 0xac00) % 28 ? a : b;
  }
  function toastOnce(key, text, cd) {
    if (toastCd[key] > 0) return;
    toastCd[key] = cd || 2.5;
    G.toast(text);
  }
  function setHint(text) {
    text = text || null;
    if (text === lastHint) return;
    lastHint = text;
    G.bus.emit('hint', text ? { text, key: 'act' } : null);
  }
  function burst(type, x, y, n, spread) {
    for (let i = 0; i < n; i++) wx.fx(type, x + U.rand(-spread, spread), y + U.rand(-spread, spread));
  }
  function addEnergy(v) {
    const p = G.state.player;
    p.energy = U.clamp(p.energy + v, 0, 100);
  }
  /** 드롭 표를 굴려 [{id, n}] 로 */
  function rollDrops(drops) {
    const out = [];
    for (const d of drops || []) {
      if (d.p != null && Math.random() > d.p) continue;
      const n = U.randi(d.min, d.max);
      if (n > 0) out.push({ id: d.id, n });
    }
    return out;
  }
  function giveItems(items) { for (const it of items) G.inv.add(it.id, it.n); }
  function giveDrops(drops) { giveItems(rollDrops(drops)); }
  /** (x,y) 근처에서 반경 r 충돌 상자가 안 막히는 자리 찾기 */
  function freeSpotNear(x, y, r) {
    if (!wx.blocked(x, y - r, r)) return { x, y };
    for (let ring = 1; ring <= 5; ring++) {
      const d = ring * 8;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + Math.PI / 2; // 아래쪽부터
        const nx = Math.round(x + Math.cos(a) * d), ny = Math.round(y + Math.sin(a) * d);
        if (!wx.blocked(nx, ny - r, r)) return { x: nx, y: ny };
      }
    }
    return { x, y };
  }
  function ask(text, yes, no, onYes) {
    if (G.ui) G.bus.emit('ui:confirm', { text, yes, no, onYes, onNo: null });
    else onYes(); // UI가 없으면(테스트) 바로 진행
  }
  function fade(text, mid) {
    if (G.ui && typeof G.ui.fade === 'function') {
      cutGuard = 8;
      try { G.ui.fade(text || '', mid); return; } catch (e) { console.error('[game] fade', e); }
    }
    mid();
  }

  /* ═════════ 초기화 ═════════ */
  function init(state) {
    const sp = state.player, st = state.pet;
    if (sp.x == null || sp.y == null) { sp.x = 100; sp.y = 100; }
    if (st.x == null || st.y == null) { st.x = sp.x - 16; st.y = sp.y + 4; }
    if (!DIRV[sp.dir]) sp.dir = 'down';
    if (G.world && G.world.cur && G.world.cur !== sp.map && hasW('setMap')) G.world.setMap(sp.map);

    P = {
      x: sp.x, y: sp.y, dir: sp.dir,
      moving: false, walkT: 0, stepT: 0,
      action: null,     // {kind, t, dur, ...}
      hitstop: 0,
      sit: null,        // {obj, rx, ry, acc, fxT, fire}
      bowCd: 0,
      repeat: false,    // act를 누른 채 채집 반복
      doorPush: 0,
      show: null,       // 잡은 물고기 들어 보이기 {id, t}
    };
    pet = {
      x: st.x, y: st.y, dir: 'down', state: 'follow',
      anim: 0, rest: 0, stuck: 0, happy: 0, sleepFx: 0,
      gift: null, giftT: nextGiftDelay(), fetch: null, moving: false, run: false,
      ret: null,                 // 사냥감 물어 오기 {x, y, items, t, phase}
      alert: null, alertCd: 4, waterCd: 8, chasing: false,
    };
    animals = []; arrows = []; F = null;
    clock = 0; lastHint = undefined; curTarget = null;
    pendingLate = false; collapsing = false; cutGuard = 0;
    toastCd = {}; warnedTired = false; warnedHungry = false;
    spawnT = 0; pendingUnstuck = false;
    hidden = null; tracks = []; floats = [];
    noSpawn = false;
    wolfCd = U.rand(10, 30); wolfT = 0; wasDark = false; wolfAlertCd = 0; quackCd = 0;
    ready = true;

    if (onIsland()) populate(true);
    snapCamera();
  }

  function snapCamera() {
    if (hasW('setCameraTarget')) G.world.setCameraTarget(P.x, P.y - 8, true);
  }

  /* ═════════ 메인 업데이트 ═════════ */
  function update(dt) {
    if (!ready || !G.state) return;
    const mode = G.mode;
    const active = isActive(mode);
    clock += dt;
    for (const k in toastCd) if (toastCd[k] > 0) toastCd[k] -= dt;

    // 낚시 중에 다른 모드로 바뀌면(패널 등) 낚시는 조용히 접는다
    if (F && mode !== 'fishing') F = null;

    if (mode === 'cut') {
      // 전환 연출이 끝나지 않는 사고 대비
      if (cutGuard > 0) { cutGuard -= dt; if (cutGuard <= 0) G.setMode('play'); }
    } else cutGuard = 0;

    if (active) {
      tickSurvival(dt);
      if (pendingLate) { pendingLate = false; collapse('late'); }
      else if (G.state.player.energy <= 0) collapse('tired');
    }

    if (G.mode === 'play') updatePlay(dt);
    else if (G.mode === 'build') updateBuild(dt);
    else if (G.mode === 'fishing') updateFishing(dt);
    else { P.moving = false; setHint(null); }

    if (P.show) { P.show.t += dt; if (P.show.t > 1.3) P.show = null; }
    for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += dt; if (f.t > f.delay + f.dur) floats.splice(i, 1); }

    updatePet(dt, isActive(G.mode));
    if (isActive(G.mode) && onIsland()) {
      updateAnimals(dt);
      updateArrows(dt);
    }
    if (pendingUnstuck) { pendingUnstuck = false; unstuck(); }

    syncState();
    if (hasW('setCameraTarget')) G.world.setCameraTarget(P.x, P.y - 8);
  }

  function syncState() {
    const sp = G.state.player, st = G.state.pet;
    // 앉아 있을 때는 의자 속(막힌 칸)이 아니라 일어설 자리를 저장한다
    // 은신처에 숨어 있을 때도 마찬가지(숨은 상태 자체는 저장하지 않는다)
    const rest = P.sit || hidden;
    sp.x = rest ? rest.rx : P.x;
    sp.y = rest ? rest.ry : P.y;
    sp.dir = P.dir;
    sp.map = wx.cur();
    st.x = pet.x; st.y = pet.y;
  }

  /* ───────── 시간·생존 수치 ───────── */
  function tickSurvival(dt) {
    const p = G.state.player;
    G.time.advance(dt);
    p.hunger = U.clamp(p.hunger - HUNGER_PER_MIN * G.time.RATE * dt, 0, 100);
    if (p.hunger <= 0) addEnergy(-0.15 * dt); // 배가 고프면 기력이 서서히 준다
    if (p.hunger < 15) {
      if (!warnedHungry) { warnedHungry = true; G.toast('배가 고파요. 뭘 좀 먹어야겠어요.'); }
    } else if (p.hunger > 30) warnedHungry = false;
    if (p.energy < 12) {
      if (!warnedTired && p.energy > 0) { warnedTired = true; G.toast('기운이 없어요. 앉아서 쉬거나 뭘 좀 먹어요.'); }
    } else if (p.energy > 25) warnedTired = false;
  }

  /* ═════════ 조작(play) ═════════ */
  function updatePlay(dt) {
    P.bowCd = Math.max(0, P.bowCd - dt);
    if (!G.input.held('act')) P.repeat = false;

    // 진행 중인 동작(휘두르기 등)
    if (P.action) {
      P.moving = false;
      updateAction(dt);
      setHint(null);
      return;
    }

    // 앉아 있는 동안
    if (P.sit) {
      updateSit(dt);
      return;
    }
    // 은신처에 숨어 있는 동안
    if (hidden) {
      updateHidden(dt);
      return;
    }

    const res = movePlayer(dt);
    curTarget = findTarget();
    setHint(curTarget ? curTarget.text : null);

    // 문 앞에서 계속 밀면 자동으로 드나든다
    if (res && res.auto) { P.doorPush += dt; if (P.doorPush > 0.28) { P.doorPush = 0; res.auto(); return; } }
    else P.doorPush = 0;

    if (G.input.hit('act')) {
      if (curTarget) { G.input.consume('act'); doAct(curTarget, true); }
    } else if (P.repeat && G.input.held('act') && curTarget && curTarget.kind === 'node' && curTarget.ok) {
      doAct(curTarget, false);
    }
    if (G.input.hit('tool')) {
      G.input.consume('tool');
      shootBow();
    }
  }

  /* 꾸미기 모드: 이동만. act/tool은 UI가 쓴다 */
  function updateBuild(dt) {
    P.action = null;
    if (hidden && wx.placedAt(hidden.obj.tx, hidden.obj.ty) !== hidden.obj && hasW('placedAt')) leaveHide(); // 은신처를 거둬 갔다
    if (P.sit || hidden) { const a = G.input.axis(); if (Math.hypot(a.x, a.y) > 0.3) { standUp(); leaveHide(); } else return; }
    movePlayer(dt);
    curTarget = null;
    setHint(null);
  }

  /* ───────── 이동 ───────── */
  function movePlayer(dt) {
    const a = G.input.axis();
    let mag = Math.hypot(a.x, a.y);
    if (mag < 0.15) { P.moving = false; P.walkT = 0; return null; }
    if (mag > 1) { a.x /= mag; a.y /= mag; mag = 1; }
    const hunger = G.state.player.hunger;
    const sp = SPEED * (hunger <= 0 ? 0.62 : hunger < 15 ? 0.85 : 1);

    // 방향: 더 크게 기운 축. 대각선이면 지금 방향을 유지
    const ax = Math.abs(a.x), ay = Math.abs(a.y);
    const hDir = a.x < 0 ? 'left' : 'right', vDir = a.y < 0 ? 'up' : 'down';
    if (ax > ay + 0.12) P.dir = hDir;
    else if (ay > ax + 0.12) P.dir = vDir;
    else if (P.dir !== hDir && P.dir !== vDir) P.dir = hDir;

    const ox = P.x, oy = P.y;
    const res = wx.move(P, a.x * sp * dt, a.y * sp * dt, R_PLAYER);
    P.moving = true;
    P.walkT += dt;
    const moved = Math.hypot(P.x - ox, P.y - oy);
    if (moved > 0.01) {
      P.stepT -= dt;
      if (P.stepT <= 0) { P.stepT = 0.34; G.sfx('step'); }
    }

    // 문/출구를 향해 밀고 있나
    let auto = null;
    if (res && res.hitY) {
      if (onIsland() && a.y < -0.5 && nearDoor()) auto = () => enterHome();
      else if (!onIsland() && a.y > 0.5 && onExitMat()) auto = () => exitHome();
    }
    return { auto };
  }

  function bodyTile() { return { tx: tileOf(P.x), ty: tileOf(P.y - R_PLAYER) }; }

  function nearDoor() {
    const d = wx.homeDoor();
    if (!d) return false;
    const b = bodyTile();
    const dcx = d.tx * TILE + TILE / 2;
    return Math.abs(P.x - dcx) <= 12 && (b.ty === d.ty || b.ty === d.ty - 1);
  }
  function onExitMat() {
    const e = wx.homeExit();
    if (!e) return false;
    const b = bodyTile();
    return b.tx === e.tx && b.ty >= e.ty - 0 && b.ty <= e.ty;
  }

  /* ───────── 앞의 대상 찾기 (act 자동 선택) ─────────
   * 우선순위: 반려동물 → 가구 → 문·출구 → 자원 노드 → 맨손 동물(게) → 물(낚시)
   */
  function findTarget() {
    const d = DIRV[P.dir];
    const cx = P.x, cy = P.y - R_PLAYER;
    const fx = cx + d.x * 10, fy = cy + d.y * 10; // 앞쪽 탐지점
    const b = bodyTile();
    const ft = { tx: b.tx + d.x, ty: b.ty + d.y };
    const island = onIsland();

    // 반려동물 후보 — 선물을 물고 있으면 더 넉넉하게
    let petT = null, petD = 1e9, petWide = false;
    if (pet && pet.state !== 'fetch' && pet.state !== 'retrieve') {
      const pd = U.dist(fx, fy, pet.x, pet.y - 5);
      const pc = U.dist(cx, cy, pet.x, pet.y - 5);
      if (pd < 15) { petT = true; petD = pd; }
      else if (pet.gift && pc < 26) { petT = true; petWide = true; }
      if (petT) petT = { kind: 'pet', text: pet.gift ? '선물 받기' : '쓰다듬기' };
    }
    // 반려동물이 우선이지만, 다른 대상이 탐지점에 확실히 더 가까우면(반려동물이 옆에 비켜 있으면) 그쪽을 고른다
    const other = findOther(d, cx, cy, fx, fy, b, ft, island);
    if (petT && (!other || (!petWide && petD <= other.d + 2))) return petT;
    return other || petT;
  }

  function findOther(d, cx, cy, fx, fy, b, ft, island) {
    const tcd = (t) => U.dist(fx, fy, t.tx * TILE + TILE / 2, t.ty * TILE + TILE / 2);

    // 2) 가구
    const probes = [ft, { tx: tileOf(cx + d.x * 13), ty: tileOf(cy + d.y * 13) }, b];
    for (const t of probes) {
      const obj = wx.placedAt(t.tx, t.ty);
      const def = obj && G.FURN[obj.id];
      if (!def) continue;
      const dd = tcd(t);
      if (def.kind === 'fire') return { kind: 'fire', obj, d: dd, text: isLit(obj) ? '요리하기' : '장작 넣기' };
      if (def.kind === 'seat') {
        const sx = (obj.tx + seatCol(obj, def)) * TILE + TILE / 2, sy = (obj.ty + 1) * TILE;
        const fire = wx.fire(sx, sy - 8) <= FIRE_RANGE + 4;
        return { kind: 'seat', obj, d: dd, text: fire ? '불멍하기' : '앉기' };
      }
      if (def.kind === 'trap') return { kind: 'trap', obj, d: dd, text: obj.catch ? '덫 확인하기' : '덫 살펴보기' };
      if (def.kind === 'smoker') return { kind: 'smoker', obj, d: dd, text: G.smoke && G.smoke.ready(obj) > 0 ? '훈제 꺼내기' : '훈제소 열기' };
      if (def.kind === 'hide') return { kind: 'hide', obj, d: dd, text: '숨기' };
      if (def.kind === 'bed') return { kind: 'bed', obj, d: dd, text: isBedtime() ? '잠자기' : '낮잠 자기' };
      if (def.kind === 'nap') return { kind: 'nap', obj, d: dd, text: '낮잠 자기' };
      if (def.kind === 'station') return { kind: 'station', obj, d: dd, text: '만들기' };
    }

    // 3) 문·출구
    if (island) {
      if (P.dir === 'up' && nearDoor()) return { kind: 'door', d: 6, text: '들어가기' };
    } else {
      const e = wx.homeExit();
      if (e && ((b.tx === e.tx && b.ty === e.ty) || (P.dir === 'down' && ft.tx === e.tx && ft.ty === e.ty))) {
        return { kind: 'exit', d: 6, text: '나가기' };
      }
    }

    // 4) 자원 노드 — 앞 칸과 발밑은 무조건, 옆 칸은 가까울 때만
    if (island) {
      const px = d.y, py = d.x; // 옆 방향
      const cand = [
        [ft.tx, ft.ty, 1], [b.tx, b.ty, 1],
        [ft.tx + px, ft.ty + py, 0], [ft.tx - px, ft.ty - py, 0],
        [b.tx + px, b.ty + py, 0], [b.tx - px, b.ty - py, 0],
      ];
      let best = null, bestD = 1e9;
      for (const c of cand) {
        const n = wx.nodeAt(c[0], c[1]);
        if (!n || n.empty || !G.NODES[n.type]) continue;
        const dd = U.dist(fx, fy, n.tx * TILE + TILE / 2, n.ty * TILE + TILE / 2);
        if (!c[2] && dd > 13) continue;
        if (dd < bestD) { bestD = dd; best = n; }
      }
      if (best) {
        const def = G.NODES[best.type];
        if (def.tool && !G.inv.has(def.tool)) {
          const tn = G.ITEMS[def.tool].name;
          return { kind: 'node', node: best, def, ok: false, d: bestD, text: tn + josa(tn, '이', '가') + ' 필요해요' };
        }
        return { kind: 'node', node: best, def, ok: true, d: bestD, text: NODE_HINT[best.type] || def.name + ' 줍기' };
      }

      // 5) 맨손으로 잡는 동물(게)
      let crab = null, cd = 17;
      for (const a of animals) {
        if (!a.def.hand) continue;
        const dd = U.dist(fx, fy, a.x, a.y - 4);
        if (dd < cd) { cd = dd; crab = a; }
      }
      if (crab) return { kind: 'grab', animal: crab, d: cd, text: crab.def.name + ' 잡기' };

      // 6) 물 — 낚싯대가 있을 때만
      if (G.inv.has('rod')) {
        const ws = [ft, { tx: tileOf(cx + d.x * 12), ty: tileOf(cy + d.y * 12) }, { tx: tileOf(cx + d.x * 20), ty: tileOf(cy + d.y * 20) }];
        for (const t of ws) if (wx.isWater(t.tx, t.ty)) return { kind: 'water', tx: t.tx, ty: t.ty, d: 14, text: '낚시하기' };
      }
    }
    return null;
  }

  function isBedtime() { const h = G.time.hour(); return h >= 18 || h < 6; }

  function facePoint(x, y) {
    const dx = x - P.x, dy = y - (P.y - R_PLAYER);
    if (Math.abs(dx) > Math.abs(dy)) P.dir = dx < 0 ? 'left' : 'right';
    else P.dir = dy < 0 ? 'up' : 'down';
  }

  /* ───────── 행동 실행 ───────── */
  function doAct(t, fresh) {
    switch (t.kind) {
      case 'pet': petThePet(); break;
      case 'fire': useFire(t.obj); break;
      case 'trap': checkTrap(t.obj); break;
      case 'smoker': G.target = t.obj; G.sfx('open'); G.bus.emit('ui:open', 'smoke'); break;
      case 'hide': enterHide(t.obj); break;
      case 'station': G.sfx('open'); G.bus.emit('ui:open', 'craft'); break; // 작업대 → 제작 패널(UI가 지원)
      case 'seat': sitOn(t.obj); break;
      case 'bed': useBed(); break;
      case 'nap': useNap(); break;
      case 'door': enterHome(); break;
      case 'exit': exitHome(); break;
      case 'node':
        if (!t.ok) { G.sfx('error'); toastOnce('needtool', t.text, 1.5); break; }
        startNodeAction(t.node, t.def);
        if (fresh) P.repeat = true;
        break;
      case 'grab': startGrab(t.animal); break;
      case 'water': startFishing(t); break;
    }
  }

  /* ───────── 채집·벌목·채광 ───────── */
  function startNodeAction(node, def) {
    facePoint(node.tx * TILE + TILE / 2, node.ty * TILE + TILE / 2);
    if (def.tool) P.action = { kind: 'swing', tool: def.tool, node, def, t: 0, dur: 0.4, at: 0.2, done: false };
    else P.action = { kind: 'pick', tool: null, node, def, t: 0, dur: 0.26, at: 0.11, done: false };
  }

  function strikeNode(node, def) {
    if (wx.nodeAt(node.tx, node.ty) !== node || node.empty) return; // 그새 사라졌다
    const nx = node.tx * TILE + TILE / 2, ny = node.ty * TILE + TILE / 2;
    if (node.hp == null) node.hp = def.hp;
    node.hp -= 1;
    if (hasW('hitNode')) G.world.hitNode(node);
    const isTree = def.tool === 'axe', isRock = def.tool === 'pickaxe';
    addEnergy(isTree ? -1.2 : isRock ? -1.5 : -0.3);
    if (isTree) { G.sfx('chop'); wx.shake(1); P.hitstop = 0.05; }
    else if (isRock) { G.sfx('mine'); wx.shake(1.5); P.hitstop = 0.06; }

    if (node.hp > 0) return;
    // 수확
    if (hasW('harvestNode')) G.world.harvestNode(node);
    // (잎·나무 조각·먼지 파티클은 월드의 hitNode/harvestNode가 낸다)
    if (isTree) { G.sfx('treefall'); wx.shake(2.5); }
    else if (isRock) { G.sfx('rockbreak'); wx.shake(2.5); }
    else if (node.type === 'crate') { G.sfx('pickup'); burst('sparkle', nx, ny - 6, 4, 6); }
    else if (def.special === 'blueprint') { G.sfx('pickup'); burst('sparkle', nx, ny - 6, 4, 6); }
    else G.sfx('pick');
    if (def.special === 'blueprint') {
      // 유리병 편지: 드롭 대신 설계도. 찾았다는 알림은 UI가 `blueprint:found` 배너로 띄운다
      const b = G.blueprints && G.blueprints.find();
      if (b) floatIcon('fx_sparkle', P.x, P.y - 28, 0);
      else G.toast('병 속 편지는 이미 다 읽은 내용이에요.');
    } else giveDrops(def.drops);
    if (def.stat) G.stat(def.stat);
  }

  /* ───────── 불: 꺼졌으면 장작 넣기, 켜져 있으면 요리 ───────── */
  function useAnim() { P.action = { kind: 'use', t: 0, dur: 0.3, at: 0.1, done: true }; }
  function furnCenter(obj) {
    const def = G.FURN[obj.id] || { w: 1, h: 1 };
    return { x: (obj.tx + def.w / 2) * TILE, y: (obj.ty + def.h / 2) * TILE };
  }
  function useFire(obj) {
    if (isLit(obj)) {
      G.target = obj; // UI 요리 패널이 이 불의 남은 시간·장작 넣기를 보여 준다
      G.sfx('open');
      G.bus.emit('ui:open', 'cook');
      return;
    }
    const c = furnCenter(obj);
    facePoint(c.x, c.y);
    const r = G.fire.add(obj);
    if (r === 'ok') {
      useAnim();
      G.toast('불을 다시 피웠어요');
      burst('ember', c.x, c.y - 4, 4, 4);
      wx.fx('puff', c.x, c.y - 6);
    } else if (r === 'none') {
      G.sfx('error');
      toastOnce('nofuel', '나무나 나뭇가지가 필요해요', 2);
    }
  }

  /* ───────── 덫 ───────── */
  function checkTrap(obj) {
    const c = furnCenter(obj);
    facePoint(c.x, c.y);
    if (!obj.catch) {
      // 텐트에서 너무 가까우면 잘 안 잡힌다는 것을 알려 준다
      const near = G.traps && typeof G.traps.far === 'function' && !G.traps.far(obj);
      if (near) toastOnce('trapnear', '텐트와 너무 가까워요. 멀찍이 옮기면 잘 잡혀요.', 2);
      else toastOnce('trapempty', '아직 비어 있어요. 내일 아침에 다시 봐요.', 2);
      return;
    }
    const a = G.ANIMALS[obj.catch];
    const name = a ? a.name : '작은 동물';
    const got = G.traps.collect(obj) || [];
    useAnim();
    G.sfx('trap');
    burst('sparkle', c.x, c.y - 8, 3, 6);
    wx.fx('puff', c.x, c.y - 6);
    got.forEach((g, i) => floatIcon('i_' + g.id, c.x - 8, c.y - 20, i * 0.28));
    const list = got.map((g) => (G.ITEMS[g.id] ? G.ITEMS[g.id].name : g.id) + ' ' + g.n).join(', ');
    G.toast('덫에 ' + name + josa(name, '이', '가') + ' 걸렸어요!' + (list ? ' ' + list : ''));
    petHappy(1.0, false);
  }
  /** 아이콘이 잠깐 떠올랐다 사라지는 연출 */
  function floatIcon(spr, x, y, delay) {
    if (!S.has(spr)) return;
    floats.push({ spr, x, y, t: 0, delay: delay || 0, dur: 1.1 });
    if (floats.length > 12) floats.shift();
  }

  /* ───────── 게 맨손 포획 ───────── */
  function startGrab(a) {
    facePoint(a.x, a.y - 4);
    P.action = { kind: 'grab', animal: a, t: 0, dur: 0.26, at: 0.11, done: false };
  }
  function grabAnimal(a) {
    const i = animals.indexOf(a);
    if (i < 0) return;
    if (U.dist(P.x, P.y - R_PLAYER, a.x, a.y - 4) > 30) { toastOnce('crabmiss', '앗, 잽싸게 달아났어요.', 2); return; }
    animals.splice(i, 1);
    burst('puff', a.x, a.y - 4, 1, 0);
    G.sfx('pick');
    addEnergy(-0.3);
    giveDrops(a.def.drops);
    G.stat('forage');
    G.stat('crab');
  }

  /* ───────── 동작 진행 ───────── */
  function updateAction(dt) {
    const a = P.action;
    if (P.hitstop > 0) { P.hitstop -= dt; return; } // 타격 순간 살짝 멈칫
    a.t += dt;
    if (!a.done && a.t >= a.at) {
      a.done = true;
      if (a.kind === 'swing' || a.kind === 'pick') strikeNode(a.node, a.def);
      else if (a.kind === 'grab') grabAnimal(a.animal);
      else if (a.kind === 'bow') releaseArrow();
    }
    if (a.t >= a.dur) P.action = null;
  }

  /* ───────── 활 사냥 ───────── */
  function shootBow() {
    if (!G.inv.has('bow')) { toastOnce('nobow', '활이 있으면 사냥할 수 있어요.', 4); return; }
    if (!onIsland() || P.bowCd > 0 || P.action) return;
    const ox = P.x, oy = P.y - 9;
    let best = null, bs = 1e9;
    if (hidden) {
      // 숨은 채로는 방향과 상관없이 가장 가까운 동물을 겨눈다
      for (const a of animals) {
        if (a.gone) continue;
        const dist = Math.hypot(a.x - ox, a.y - 6 - oy);
        if (dist > BOW_RANGE + 14 || dist < 4) continue;
        if (dist < bs) { bs = dist; best = a; }
      }
      if (best) facePoint(best.x, best.y - 4);
      P.action = { kind: 'bow', t: 0, dur: 0.3, at: 0.1, done: false, target: best, free: true };
      P.bowCd = BOW_RELOAD;
      return;
    }
    // 바라보는 쪽 부채꼴 안의 가장 가까운 동물로 살짝 조준
    const d = DIRV[P.dir];
    for (const a of animals) {
      if (a.gone) continue;
      const vx = a.x - ox, vy = a.y - 6 - oy;
      const dist = Math.hypot(vx, vy);
      if (dist > BOW_RANGE + 14 || dist < 4) continue;
      const cos = (vx * d.x + vy * d.y) / dist;
      if (cos < 0.8) continue;
      const score = dist * (1.6 - cos);
      if (score < bs) { bs = score; best = a; }
    }
    P.action = { kind: 'bow', t: 0, dur: 0.3, at: 0.1, done: false, target: best };
    P.bowCd = BOW_RELOAD;
  }
  function releaseArrow() {
    const d = DIRV[P.dir];
    const ox = P.x + d.x * 7, oy = P.y - 1 + d.y * 5; // 화살은 '바닥 좌표'로 날고, 그릴 때 8px 띄운다
    let ang = Math.atan2(d.y, d.x);
    const t = P.action && P.action.target;
    if (t && animals.indexOf(t) >= 0 && P.action.free) {
      ang = Math.atan2(t.y - oy, t.x - ox); // 은신처에서는 곧장 겨눈다
    } else if (t && animals.indexOf(t) >= 0) {
      const want = Math.atan2(t.y - oy, t.x - ox);
      let diff = Math.atan2(Math.sin(want - ang), Math.cos(want - ang));
      diff = U.clamp(diff, -0.62, 0.62);
      ang += diff;
    }
    arrows.push({ x: ox, y: oy, ang, left: BOW_RANGE, target: t || null });
    G.sfx('bow');
  }
  function updateArrows(dt) {
    for (let i = arrows.length - 1; i >= 0; i--) {
      const ar = arrows[i];
      // 표적 쪽으로 아주 살짝 휜다
      if (ar.target && animals.indexOf(ar.target) >= 0) {
        const want = Math.atan2(ar.target.y - ar.y, ar.target.x - ar.x);
        const diff = Math.atan2(Math.sin(want - ar.ang), Math.cos(want - ar.ang));
        if (Math.abs(diff) < 1.1) ar.ang += U.clamp(diff, -2.6 * dt, 2.6 * dt);
      }
      const step = ARROW_SPEED * dt;
      ar.x += Math.cos(ar.ang) * step;
      ar.y += Math.sin(ar.ang) * step;
      ar.left -= step;
      let dead = ar.left <= 0;
      // 동물에 맞았나
      for (const a of animals) {
        if (a.gone) continue; // 달아나는 늑대는 그냥 지나간다
        const r = BIG[a.kind] ? 11 : 8;
        if (U.dist(ar.x, ar.y, a.x, a.y - 2) < r) { hitAnimal(a, ar); dead = true; break; }
      }
      // 나무·바위에 막힘
      if (!dead) {
        const n = wx.nodeAt(tileOf(ar.x), tileOf(ar.y));
        if (n && G.NODES[n.type] && G.NODES[n.type].solid) { dead = true; wx.fx('chip', ar.x, ar.y - 8); }
      }
      if (dead) arrows.splice(i, 1);
    }
  }
  function hitAnimal(a, ar) {
    a.hp -= 1;
    G.sfx('hit');
    wx.shake(1);
    if (a.hp > 0) {
      // 놀라서 달아난다
      a.state = 'flee'; a.t = 3; a.hop = 0.25;
      a.fleeAng = ar.ang + U.rand(-0.5, 0.5);
      return;
    }
    if (a.def.hostile) {
      // 늑대는 쓰러지지 않는다: 가죽을 떨구고 멀리 달아나 한동안 안 나타난다
      const items = rollDrops(a.def.drops);
      burst('puff', a.x, a.y - 5, 1, 0);
      if (canRetrieve()) startRetrieve(a.x, a.y, items);
      else giveItems(items);
      wolfLeave(a, true, ar.ang + U.rand(-0.4, 0.4));
      wolfCd = Math.max(wolfCd, U.rand(120, 180));
      G.stat('hunt');
      G.stat('hunt_' + a.kind);
      return;
    }
    const i = animals.indexOf(a);
    if (i >= 0) animals.splice(i, 1);
    burst('puff', a.x, a.y - 5, 1, 0);
    burst('sparkle', a.x, a.y - 6, 2, 5);
    G.sfx('puff');
    const items = rollDrops(a.def.drops);
    // 친해진 반려동물은 사냥감을 물어다 준다. 안 되는 상황이면 바로 받는다
    if (canRetrieve()) startRetrieve(a.x, a.y, items);
    else giveItems(items);
    G.stat('hunt');
    G.stat('hunt_' + a.kind);
  }

  /* ═════════ 앉기 / 불멍 ═════════ */
  /** 여러 칸짜리 의자(통나무 벤치·그네)에서 플레이어가 다가간 쪽 칸(0..w-1) */
  function seatCol(obj, def) {
    def = def || G.FURN[obj.id];
    if (!def || def.w <= 1) return 0;
    return U.clamp(Math.floor((P.x - obj.tx * TILE) / TILE), 0, def.w - 1);
  }
  /** 앉을 자리(px). 그네는 발판이 기둥 사이 가운데에 매달려 있어서 가운데 쪽으로 모으고 조금 더 높인다 */
  function seatPos(obj, def) {
    def = def || G.FURN[obj.id];
    const col = seatCol(obj, def);
    const base = (obj.ty + (def ? def.h : 1)) * TILE;
    if (obj.id === 'swing') return { x: obj.tx * TILE + (col ? 20 : 12), y: base - SIT_UP - 3 };
    return { x: (obj.tx + col) * TILE + TILE / 2, y: base - SIT_UP };
  }
  function sitOn(obj) {
    const def = G.FURN[obj.id];
    const sp = seatPos(obj, def);
    const sx = sp.x, sy = sp.y;
    P.sit = { obj, rx: P.x, ry: P.y, acc: 0, fxT: U.rand(1.5, 3), fire: false, t: 0, swing: obj.id === 'swing' };
    P.x = sx; P.y = sy; P.dir = 'down';
    P.moving = false;
    G.sfx('place');
  }
  function standUp() {
    if (!P.sit) return;
    const s = P.sit;
    P.sit = null;
    const spot = freeSpotNear(s.rx, s.ry, R_PLAYER);
    P.x = spot.x; P.y = spot.y;
  }
  function updateSit(dt) {
    const s = P.sit;
    s.t += dt;
    // 의자가 치워졌으면 일어난다
    if (wx.placedAt(s.obj.tx, s.obj.ty) !== s.obj && hasW('placedAt')) { standUp(); return; }
    const a = G.input.axis();
    if (s.t > 0.25 && (Math.hypot(a.x, a.y) > 0.3 || G.input.hit('act') || G.input.hit('cancel'))) {
      G.input.consume('act'); G.input.consume('cancel');
      standUp();
      return;
    }
    s.fire = wx.fire(P.x, P.y - 5) <= FIRE_RANGE + 4;
    addEnergy((s.fire ? 3 : 1.5) * dt);
    s.acc += dt;
    while (s.acc >= 1) { s.acc -= 1; G.stat('sit', 1); if (s.fire) G.stat('firegaze', 1); }
    if (s.fire) {
      s.fxT -= dt;
      if (s.fxT <= 0) {
        s.fxT = U.rand(3, 6);
        wx.fx(Math.random() < 0.5 ? 'heart' : 'note', P.x + U.rand(-3, 3), P.y - 24);
      }
    }
    setHint('일어나기');
  }

  /* ═════════ 사냥 은신처 ═════════
   * 들어가면 플레이어는 보이지 않고(가구가 눈만 보이는 프레임으로 바뀜 — core의 G.furnLook),
   * 동물이 알아채지 못한 채 은신처 둘레 2~5칸으로 어슬렁거리며 다가온다. 숨은 채 tool로 활을 쏠 수 있다.
   */
  function enterHide(obj) {
    if (hidden || !obj) return;
    standUp();
    hidden = { obj, rx: P.x, ry: P.y, t: 0 };
    const c = furnCenter(obj);
    facePoint(c.x, c.y);
    P.x = c.x; P.y = (obj.ty + 1) * TILE - 4;
    P.moving = false; P.action = null;
    wx.fx('leaf', c.x, c.y - 6);
    G.sfx('place');
  }
  function leaveHide() {
    if (!hidden) return;
    const h = hidden;
    hidden = null;
    const spot = freeSpotNear(h.rx, h.ry, R_PLAYER); // 들어가기 전에 서 있던 은신처 앞자리
    P.x = spot.x; P.y = spot.y;
    P.action = null;
    wx.fx('leaf', h.obj.tx * TILE + 8, h.obj.ty * TILE + 4);
  }
  function updateHidden(dt) {
    const h = hidden;
    h.t += dt;
    P.moving = false;
    // 은신처가 치워졌으면 나온다
    if (wx.placedAt(h.obj.tx, h.obj.ty) !== h.obj && hasW('placedAt')) { leaveHide(); return; }
    const a = G.input.axis();
    if (h.t > 0.25 && (Math.hypot(a.x, a.y) > 0.3 || G.input.hit('act') || G.input.hit('cancel'))) {
      G.input.consume('act'); G.input.consume('cancel');
      leaveHide();
      return;
    }
    if (G.input.hit('tool')) { G.input.consume('tool'); shootBow(); }
    setHint('나오기');
  }

  /* ═════════ 잠자기 / 낮잠 / 기절 ═════════ */
  function useBed() {
    if (isBedtime()) {
      ask('오늘 하루를 마무리하고 잘까요?', '잘래요', '아직이요', doSleep);
    } else {
      ask('아직 잘 시간이 아니에요. 저녁 6시부터 잘 수 있어요.\n잠깐 낮잠을 잘까요?', '낮잠 자기', '괜찮아요', doNap);
    }
  }
  function useNap() {
    const h = G.time.hour();
    if (h >= 22 || h < 6) { toastOnce('napnight', '밤이 깊었어요. 집에 들어가서 푹 자요.', 3); return; }
    ask('해먹에 누워 낮잠을 잘까요?', '낮잠 자기', '괜찮아요', doNap);
  }
  function doSleep() {
    G.sfx('sleep');
    const day = G.state.time.day + 1;
    fade(day + '일째 아침', () => {
      G.time.nextDay(7 * 60);
      G.state.player.energy = 100;
      warnedTired = false;
      pet.state = 'sit'; pet.rest = 0;
      G.stat('sleep');
      syncState();
      G.save();
      G.sfx('wake');
    });
  }
  function doNap() {
    G.sfx('sleep');
    fade('쿨쿨…', () => {
      // 시간은 core가 넘긴다(자는 동안 불은 천천히 타고 훈제는 그대로 진행)
      if (G.time && typeof G.time.nap === 'function') G.time.nap(120);
      else { const t = G.state.time; t.minutes = Math.min(t.minutes + 120, 1439); }
      addEnergy(40);
      warnedTired = false;
      G.stat('nap');
      G.sfx('wake');
    });
  }
  /** 기력 0(tired) 또는 새벽 2시(late): 집 안 침낭 옆에서 아침 8시에 깬다. 잃는 건 없다 */
  function collapse(reason) {
    if (collapsing) return;
    collapsing = true;
    endFishing();
    P.action = null;
    standUp();
    leaveHide();
    G.sfx('sleep');
    const text = reason === 'late' ? '밤이 깊어 스르르 잠들었어요…' : '기운이 다해 깜빡 잠들었어요…';
    fade(text, () => {
      try {
        moveToMap('home');
        placeByBed();
        G.time.nextDay(8 * 60);
        const p = G.state.player;
        p.energy = 60;
        if (p.hunger < 15) p.hunger = 15; // 깨어나자마자 또 쓰러지지 않게
        warnedTired = false;
        syncState();
        G.save();
        G.sfx('wake');
        G.toast('눈을 떠 보니 집 안이에요. 푹 쉬었어요.');
      } finally { collapsing = false; }
    });
  }
  function placeByBed() {
    const list = (G.state.placed && G.state.placed.home) || [];
    const bed = list.find((o) => G.FURN[o.id] && G.FURN[o.id].kind === 'bed');
    let x, y;
    if (bed) {
      const def = G.FURN[bed.id];
      const cy = (bed.ty + def.h) * TILE - 3;
      const cands = [
        { x: (bed.tx + def.w) * TILE + 8, y: cy }, { x: bed.tx * TILE - 8, y: cy },
        { x: bed.tx * TILE + 8, y: (bed.ty + def.h) * TILE + 12 },
      ];
      const ok = cands.find((c) => !wx.blocked(c.x, c.y - R_PLAYER, R_PLAYER));
      if (ok) { x = ok.x; y = ok.y; }
    }
    if (x == null) {
      const e = wx.homeExit();
      if (e) { x = e.tx * TILE + 8; y = e.ty * TILE - 4; } else { x = P.x; y = P.y; }
    }
    const s = freeSpotNear(x, y, R_PLAYER);
    P.x = s.x; P.y = s.y; P.dir = 'down';
    petToPlayer(false);
    snapCamera();
  }

  /* ═════════ 집 드나들기 ═════════ */
  function moveToMap(id) {
    finishRetrieve(false); // 물어 오던 중이면 바로 받는다
    if (hasW('setMap') && wx.cur() !== id) G.world.setMap(id);
    G.state.player.map = wx.cur();
    arrows.length = 0;
    P.sit = null; P.action = null; P.doorPush = 0;
    hidden = null;
    // 집에 들어가면 늑대는 흥미를 잃고 떠난다(나오자마자 마주치지 않게)
    if (id !== 'island' && animals.some((a) => a.def.hostile)) {
      animals = animals.filter((a) => !a.def.hostile);
      wolfCd = Math.max(wolfCd, 30);
    }
  }
  function enterHome() {
    if (!hasW('setMap') || !wx.homeExit) return;
    P.moving = false;
    G.sfx('door');
    fade('', () => {
      moveToMap('home');
      const e = wx.homeExit();
      if (e) { P.x = e.tx * TILE + 8; P.y = e.ty * TILE - 3; }
      const s = freeSpotNear(P.x, P.y, R_PLAYER);
      P.x = s.x; P.y = s.y; P.dir = 'up';
      petToPlayer(false);
      syncState();
      snapCamera();
    });
  }
  function exitHome() {
    if (!hasW('setMap')) return;
    P.moving = false;
    G.sfx('door');
    fade('', () => {
      moveToMap('island');
      const d = wx.homeDoor();
      if (d) { P.x = d.tx * TILE + 8; P.y = d.ty * TILE + 12; }
      const s = freeSpotNear(P.x, P.y, R_PLAYER);
      P.x = s.x; P.y = s.y; P.dir = 'down';
      petToPlayer(false);
      syncState();
      snapCamera();
    });
  }
  /** 막힌 곳에 끼었으면(집이 커졌거나 가구가 놓였거나) 빈자리로 옮긴다 */
  function unstuck() {
    if (!P || P.sit || hidden) return;
    if (wx.blocked(P.x, P.y - R_PLAYER, R_PLAYER)) {
      const s = freeSpotNear(P.x, P.y, R_PLAYER);
      P.x = s.x; P.y = s.y;
    }
    if (pet && wx.blocked(pet.x, pet.y - R_PET, R_PET)) petToPlayer(false);
  }

  /* ═════════ 낚시 ═════════ */
  // 낚싯대: 손 위치(hx,hy)와 각도. 스프라이트는 손잡이(왼쪽 아래)→끝(오른쪽 위) 방향
  const ROD = { side: { hx: 5, hy: -10, a: 0 }, up: { hx: 5, hy: -12, a: -0.55 }, down: { hx: -5, hy: -9, a: 1.9 } };
  const ROD_VEC = { x: 13, y: -13 }; // 손잡이에서 끝까지
  function rodTip() {
    const side = P.dir === 'left' || P.dir === 'right';
    const r = ROD[side ? 'side' : P.dir];
    const c = Math.cos(r.a), sn = Math.sin(r.a);
    const vx = ROD_VEC.x * c - ROD_VEC.y * sn, vy = ROD_VEC.x * sn + ROD_VEC.y * c;
    const m = P.dir === 'left' ? -1 : 1;
    return { x: P.x + m * (r.hx + vx), y: P.y + r.hy + vy };
  }
  function startFishing(t) {
    const d = DIRV[P.dir];
    let tx = t.tx, ty = t.ty;
    // 찌는 가능하면 한 칸 더 멀리
    if (wx.isWater(tx + d.x, ty + d.y)) { tx += d.x; ty += d.y; }
    F = {
      phase: 'cast', t: 0,
      bx: tx * TILE + TILE / 2 + U.rand(-2, 2), by: ty * TILE + TILE / 2 + U.rand(-2, 2),
      kind: wx.waterKind(t.tx, t.ty) || 'sea',
      wait: 0, fish: null, sh: U.rand(0, 6.28),
      pos: 0.5, vel: 0, zc: 0.5, zh: 0.18, zt: 0.5, zHold: 0, zSpeed: 0.3, prog: 0.35, grace: 0.8, reelSfx: 0,
      missed: 0,
    };
    P.moving = false; P.action = null;
    G.setMode('fishing');
    G.sfx('cast');
  }
  function endFishing() {
    if (!F) return;
    F = null;
    if (G.mode === 'fishing') G.setMode('play');
  }
  function waitTime(short) {
    let w = short ? U.rand(1.5, 3.2) : U.rand(2, 6);
    if (G.state.pet.kind === 'cat' && G.petLevel() >= 2) w *= 0.7; // 고양이가 물고기를 불러 준다
    return w;
  }
  function rollFish(kind) {
    if (forcedFish && G.FISH[forcedFish]) { const id = forcedFish; forcedFish = null; return id; }
    const night = G.time.isNight(), rain = G.state.time.weather === 'rain';
    let list = [];
    for (const id in G.FISH) {
      const f = G.FISH[id];
      if (f.where !== kind) continue;
      if (f.time === 'day' && night) continue;
      if (f.time === 'night' && !night) continue;
      list.push({ id, w: f.w * (rain && f.rain ? f.rain : 1), diff: f.diff });
    }
    if ((G.state.stats.fish | 0) < 2) { // 처음 몇 마리는 쉬운 물고기
      const easy = list.filter((f) => f.diff <= 2);
      if (easy.length) list = easy;
    }
    if (!list.length) return 'horse_mackerel';
    return U.weighted(list).id;
  }
  function beginReel() {
    const def = G.FISH[F.fish];
    const d = def.diff;
    const ease = (G.state.stats.fish | 0) < 3 ? 1.25 : 1;
    F.phase = 'reel'; F.t = 0;
    F.zh = ((0.40 - 0.045 * d) * ease) / 2;
    F.zSpeed = 0.2 + 0.1 * d;
    F.zHoldBase = Math.max(0.5, 1.7 - 0.22 * d);
    F.drain = 0.09 + 0.022 * d;
    F.zc = 0.5; F.zt = 0.5; F.zHold = 0.9;
    F.pos = 0.5; F.vel = 0; F.prog = 0.35; F.grace = 0.9;
    G.sfx('reel');
  }
  function updateFishing(dt) {
    if (!F) { G.setMode('play'); return; }
    P.moving = false;
    F.t += dt;
    if (G.input.hit('cancel')) { G.input.consume('cancel'); endFishing(); setHint(null); return; }
    const act = G.input.hit('act');
    if (act) G.input.consume('act');
    const ax = G.input.axis();
    const wantsMove = Math.hypot(ax.x, ax.y) > 0.5;

    if (F.phase === 'cast') {
      setHint(null);
      if (F.t >= 0.45) {
        F.phase = 'wait'; F.t = 0; F.wait = waitTime(false);
        wx.fx('splash', F.bx, F.by);
        G.sfx('splash');
      }
    } else if (F.phase === 'wait') {
      setHint('낚싯대 거두기');
      if ((act && F.t > 0.3) || (wantsMove && F.t > 0.5)) { endFishing(); setHint(null); return; }
      F.wait -= dt;
      if (F.wait <= 0) {
        F.phase = 'bite'; F.t = 0;
        F.fish = rollFish(F.kind);
        F.window = (G.state.stats.fish | 0) < 3 ? 1.3 : 0.9;
        wx.fx('splash', F.bx, F.by);
        G.sfx('bite');
      }
    } else if (F.phase === 'bite') {
      setHint('지금이에요!');
      if (act) beginReel();
      else if (F.t > F.window) {
        // 놓쳐도 괜찮아요 — 그대로 다시 기다린다
        F.phase = 'wait'; F.t = 0; F.wait = waitTime(true); F.fish = null; F.missed += 1;
        toastOnce('fishmiss', '앗, 놓쳤어요. 조금만 더 기다려 봐요.', 4);
      }
    } else if (F.phase === 'reel') {
      setHint('꾹 눌러 당기기');
      const held = G.input.held('act');
      // 표시(찌)는 누르면 오르고 떼면 내려간다
      const targetV = held ? 0.95 : -0.75;
      F.vel += (targetV - F.vel) * Math.min(1, dt * 9);
      F.pos += F.vel * dt;
      if (F.pos < 0) { F.pos = 0; F.vel = 0; }
      if (F.pos > 1) { F.pos = 1; F.vel = 0; }
      // 초록 칸은 목표를 바꿔 가며 움직인다
      F.zHold -= dt;
      if (F.zHold <= 0) {
        F.zHold = F.zHoldBase * U.rand(0.7, 1.3);
        F.zt = U.rand(F.zh, 1 - F.zh);
      }
      const dz = F.zt - F.zc;
      F.zc += U.clamp(dz, -F.zSpeed * dt, F.zSpeed * dt);
      const inside = Math.abs(F.pos - F.zc) <= F.zh + 0.02;
      F.grace -= dt;
      if (inside) F.prog += 0.42 * dt;
      else if (F.grace <= 0) F.prog -= F.drain * dt;
      if (held) { F.reelSfx -= dt; if (F.reelSfx <= 0) { F.reelSfx = 0.24; G.sfx('reel'); } }
      F.inside = inside;
      if (F.prog >= 1) { catchFish(); return; }
      if (F.prog <= 0) {
        // 달아나도 벌칙 없음 — 다시 기다린다
        F.phase = 'wait'; F.t = 0; F.wait = waitTime(true); F.fish = null;
        wx.fx('splash', F.bx, F.by);
        G.sfx('splash');
        toastOnce('fishaway', '물고기가 달아났어요. 괜찮아요, 또 올 거예요.', 4);
      }
    }
  }
  function catchFish() {
    const id = F.fish, def = G.FISH[id];
    const r = Math.pow(Math.random(), 1.7); // 작은 쪽이 더 흔하다
    const size = Math.round((def.size[0] + (def.size[1] - def.size[0]) * r) * 10) / 10;
    const dex = G.state.fishdex;
    const prev = dex[id];
    const isNew = !prev;
    const isBest = !!prev && size > prev.best;
    dex[id] = { n: (prev ? prev.n : 0) + 1, best: Math.max(prev ? prev.best : 0, size) };
    burst('splash', F.bx, F.by, 2, 3);
    G.sfx('splash');
    G.sfx('catch');
    P.show = { id, t: 0 };
    endFishing();
    setHint(null);
    addEnergy(-0.5);
    G.inv.add(id, 1);
    G.stat('fish');
    G.bus.emit('fish:caught', { id, size, isNew, isBest });
    petHappy(1.2, false);
  }

  /* ═════════ 동물 ═════════ */
  function spawnDist() { return Math.max(G.view.w, G.view.h) / 2 + 48; }
  function animalCap(kind) {
    const d = G.ANIMALS[kind];
    if (d.hostile) return 0; // 늑대는 따로 관리한다(spawnWolf)
    return G.time.isNight() ? Math.ceil(d.max / 2) : d.max;
  }
  function makeAnimal(kind, x, y) {
    const def = G.ANIMALS[kind];
    const a = {
      kind, def, x, y, hp: def.hp, face: Math.random() < 0.5 ? -1 : 1,
      state: 'idle', t: U.rand(0.5, 3), ang: 0, fleeAng: 0, anim: U.rand(0, 3), hop: 0, stuck: 0,
      near: !!pet && U.dist(x, y, pet.x, pet.y) < ALERT_RANGE, // 이미 범위 안에서 생겼으면 '새로 들어온' 게 아니다
      trk: U.rand(0, TRACK_GAP), trkSide: 1,
    };
    if (def.hostile) {
      // 늑대 전용 상태: prowl(어슬렁) / stalk(따라옴) / flee(화살에 놀람) / leave(떠남)
      a.state = 'prowl'; a.walk = false; a.t = U.rand(0.4, 1.2);
      a.hx = x; a.hy = y;           // 돌아갈 자리(나타난 곳)
      a.side = Math.random() < 0.5 ? -1 : 1; a.paceT = U.rand(2, 4); a.pause = 0;
      a.howlT = U.rand(1.5, 4); a.mv = false; a.fast = false; a.gone = false;
      a.detour = 0; a.detAng = 0; a.rest = 0; a.sniff = 0; a.free = false;
      a.blinkT = U.rand(3, 5); a.blinkOn = 0; // 눈 깜빡임
      a.bored = 0; a.boredAt = U.rand(12, 20); a.ignore = 0; // 불빛 경계에서 한참 서성이면 한동안 숲으로 돌아간다
    }
    animals.push(a);
    return a;
  }
  /** (x,y)에서 tiles칸 안에 연못이 있나 */
  function nearPond(x, y, tiles) {
    if (!hasW('waterKind')) return true;
    const cx = tileOf(x), cy = tileOf(y);
    for (let ty = cy - tiles; ty <= cy + tiles; ty++) for (let tx = cx - tiles; tx <= cx + tiles; tx++) {
      if (G.world.waterKind(tx, ty) === 'pond') return true;
    }
    return false;
  }
  function spawnAnimal(kind, initial) {
    const def = G.ANIMALS[kind];
    if (!def || !hasW('spawnPoint')) return null;
    const dist = initial ? 110 : spawnDist();
    // 오리는 연못가에만: 월드가 4번째 인자로 골라 준다. 못 고르면(null) 이번에는 건너뛴다
    const pt = def.nearPond
      ? G.world.spawnPoint(def.habitat, { x: P.x, y: P.y }, dist, { nearPond: true })
      : G.world.spawnPoint(def.habitat, { x: P.x, y: P.y }, dist);
    if (!pt || typeof pt.x !== 'number') return null;
    if (def.nearPond && !nearPond(pt.x, pt.y, 3)) return null; // 월드가 인자를 모르는 옛 버전이면 연못가가 아닐 수 있다
    return makeAnimal(kind, pt.x, pt.y);
  }
  function populate(initial) {
    for (const kind in G.ANIMALS) {
      const cap = animalCap(kind);
      let n = animals.filter((a) => a.kind === kind).length;
      let tries = 0;
      while (n < cap && tries++ < cap + 2) { if (spawnAnimal(kind, initial)) n++; }
    }
  }
  function inHabitat(a, x, y) {
    const t = wx.tile(tileOf(x), tileOf(y));
    let ok = false;
    for (const k of a.def.habitat) if (G.T[k] === t) { ok = true; break; }
    if (ok && a.def.nearPond && !nearPond(x, y, 4)) ok = false; // 오리는 연못에서 멀리 가지 않는다
    return ok;
  }

  /* ───────── 발자국 ─────────
   * 사슴·멧돼지(발굽) / 토끼·늑대(발바닥)가 약 14px 움직일 때마다 하나씩. 25초에 걸쳐 흐려지고 최대 80개.
   */
  function leaveTrack(a, moved) {
    const f = TRACK_FRAME[a.kind];
    if (f == null || !(moved > 0)) return;
    a.trk += moved;
    if (a.trk < TRACK_GAP) return;
    a.trk = 0;
    a.trkSide = -a.trkSide;
    const x = Math.round(a.x + a.trkSide), y = Math.round(a.y - 1);
    if (wx.isWater(tileOf(x), tileOf(y))) return; // 물에는 안 남는다
    tracks.push({ x, y, f, t: 0 });
    if (tracks.length > TRACK_MAX) tracks.splice(0, tracks.length - TRACK_MAX); // 오래된 것부터
  }
  function updateTracks(dt) {
    let n = 0;
    for (const t of tracks) { t.t += dt; if (t.t >= TRACK_LIFE) n++; }
    if (n) tracks = tracks.filter((t) => t.t < TRACK_LIFE);
  }

  /* ───────── 숨어 있을 때: 은신처 둘레로 다가오게 ───────── */
  function lureAngle(a) {
    if (!hidden || a.def.hand || a.def.hostile) return null;
    const c = furnCenter(hidden.obj);
    const d = U.dist(a.x, a.y, c.x, c.y);
    if (d > 14 * TILE || Math.random() > 0.75) return null;
    if (d > HIDE_FAR) {
      // 고리(2~5칸) 안의 한 점을 향해
      const ang = Math.atan2(a.y - c.y, a.x - c.x) + U.rand(-0.9, 0.9), r = U.rand(HIDE_NEAR + 6, HIDE_FAR - 10);
      return Math.atan2(c.y + Math.sin(ang) * r - a.y, c.x + Math.cos(ang) * r - a.x);
    }
    if (d < HIDE_NEAR) return Math.atan2(a.y - c.y, a.x - c.x) + U.rand(-0.7, 0.7); // 너무 붙었으면 조금 물러난다
    // 고리 안에서는 은신처를 끼고 맴돈다
    return Math.atan2(a.y - c.y, a.x - c.x) + (Math.random() < 0.5 ? 1 : -1) * U.rand(1.2, 1.9);
  }

  function updateAnimals(dt) {
    // 리스폰/밤에 수 줄이기 (화면 밖에서만)
    spawnT -= dt;
    if (spawnT <= 0 && !noSpawn) {
      spawnT = 5;
      const far = spawnDist();
      for (const kind in G.ANIMALS) {
        if (G.ANIMALS[kind].hostile) continue;
        const cap = animalCap(kind);
        const mine = animals.filter((a) => a.kind === kind);
        if (mine.length < cap) spawnAnimal(kind, false);
        else if (mine.length > cap) {
          const gone = mine.find((a) => U.dist(a.x, a.y, P.x, P.y) > far);
          if (gone) animals.splice(animals.indexOf(gone), 1);
        }
      }
    }
    updateTracks(dt);
    updateWolfSpawn(dt);
    if (quackCd > 0) quackCd -= dt;
    const px = P.x, py = P.y - R_PLAYER;
    const hid = !!hidden; // 숨어 있으면 동물이 알아채지 못한다
    for (let i = animals.length - 1; i >= 0; i--) {
      const a = animals[i];
      const def = a.def;
      a.anim += dt;
      if (a.hop > 0) a.hop -= dt;
      const sx0 = a.x, sy0 = a.y;
      if (def.hostile) {
        if (updateWolf(a, dt) === false) { animals.splice(i, 1); continue; }
        leaveTrack(a, Math.hypot(a.x - sx0, a.y - sy0));
        continue;
      }
      const dp = U.dist(a.x, a.y, px, py);
      // 가만히 있거나 앉아 있으면 덜 놀란다
      const sense = def.sense * (P.sit ? 0.45 : P.moving ? 1 : 0.8);
      if (!hid && a.state !== 'flee' && dp < sense) {
        a.state = 'flee'; a.t = 1.2;
        a.fleeAng = Math.atan2(a.y - py, a.x - px) + U.rand(-0.4, 0.4);
        a.hop = 0.2;
        if (a.kind === 'duck' && quackCd <= 0) { quackCd = 4; G.sfx('quack', { vol: 0.6 }); }
      }
      if (a.state === 'flee') {
        a.t -= dt;
        if (!hid && dp < def.sense * 1.6) {
          // 플레이어 반대쪽으로 방향을 계속 고친다
          const want = Math.atan2(a.y - py, a.x - px);
          const diff = Math.atan2(Math.sin(want - a.fleeAng), Math.cos(want - a.fleeAng));
          a.fleeAng += U.clamp(diff, -3 * dt, 3 * dt);
          if (a.t < 0.6) a.t = 0.6;
        }
        const ox = a.x;
        const res = wx.move(a, Math.cos(a.fleeAng) * def.flee * dt, Math.sin(a.fleeAng) * def.flee * dt, R_ANIMAL);
        const vx = a.x - ox;
        if (Math.abs(vx) > 0.05) a.face = vx < 0 ? -1 : 1;
        if (res.hitX && res.hitY) a.fleeAng += Math.PI / 2 * (Math.random() < 0.5 ? -1 : 1);
        else if (res.hitX || res.hitY) a.fleeAng += (Math.random() < 0.5 ? -1 : 1) * 1.2 * dt * 8;
        if (a.t <= 0 && (hid || dp > def.sense * 1.6)) { a.state = 'idle'; a.t = U.rand(1, 3); }
      } else if (a.state === 'idle') {
        a.t -= dt;
        if (a.t <= 0) {
          // 서식지 안쪽으로 향하는 방향을 고른다
          const lure = lureAngle(a);
          for (let k = 0; k < 5; k++) {
            let ang = U.rand(0, Math.PI * 2);
            if (a.kind === 'crab') ang = (Math.random() < 0.5 ? 0 : Math.PI) + U.rand(-0.35, 0.35); // 게는 옆걸음
            if (lure != null && k < 2) ang = lure + (k ? U.rand(-0.6, 0.6) : 0);
            if (inHabitat(a, a.x + Math.cos(ang) * 20, a.y - 4 + Math.sin(ang) * 20)) { a.ang = ang; a.state = 'walk'; a.t = U.rand(0.8, 2.6); break; }
          }
          if (a.state === 'idle') a.t = U.rand(0.5, 1.5);
        }
      } else { // walk
        a.t -= dt;
        const nx = a.x + Math.cos(a.ang) * 10, ny = a.y - 4 + Math.sin(a.ang) * 10;
        if (a.t <= 0 || !inHabitat(a, nx, ny)) { a.state = 'idle'; a.t = hid ? U.rand(0.6, 2) : U.rand(1, 4); continue; }
        const ox = a.x;
        const res = wx.move(a, Math.cos(a.ang) * def.speed * dt, Math.sin(a.ang) * def.speed * dt, R_ANIMAL);
        const vx = a.x - ox;
        if (Math.abs(vx) > 0.02) a.face = vx < 0 ? -1 : 1;
        if (res.hitX || res.hitY) { a.state = 'idle'; a.t = U.rand(0.5, 2); }
      }
      leaveTrack(a, Math.hypot(a.x - sx0, a.y - sy0));
    }
  }

  /* ═════════ 늑대 (SPEC 10.4) ═════════
   * 밤의 숲에만 한 마리. 불빛을 피하고, 어둠 속의 플레이어를 천천히 따라와 놀라게만 한다.
   * 힐링게임이므로 물건을 잃거나 쓰러지는 일은 없다.
   */
  function wolfAllowed() {
    return !(G.state.settings && G.state.settings.peace) && G.time.darkness() > 0.8;
  }
  /** 늑대가 플레이어를 찾을 수 있나: 섬에서 조작 중이고 숨어 있지 않을 때만 (꾸미기·패널·연출 중에는 다가오지 않는다) */
  function wolfSees() {
    return onIsland() && !hidden && !collapsing && (G.mode === 'play' || G.mode === 'fishing');
  }
  function hasLamp() { return G.inv.has('handlamp'); }
  /** 섬의 켜진 불빛 가구 중심 목록 */
  function litLights() {
    const out = [];
    for (const o of (G.state.placed && G.state.placed.island) || []) {
      const d = G.FURN[o.id];
      if (!d || !d.light || !lookOf(o).lit) continue;
      out.push({ x: (o.tx + d.w / 2) * TILE, y: (o.ty + d.h / 2) * TILE, r: WOLF_LIGHT });
    }
    return out;
  }
  let wolfZones = [];
  /** (x,y)가 들어갈 수 없는 빛 구역 안이면 가장 깊이 들어간 구역 {x,y,r}, 아니면 null */
  function wolfZone(x, y) {
    let best = null, deep = 0;
    for (const z of wolfZones) {
      const d = z.r - Math.hypot(x - z.x, y - z.y);
      if (d > deep) { deep = d; best = z; }
    }
    return best;
  }
  function updateWolfSpawn(dt) {
    if (wolfCd > 0) wolfCd -= dt;
    wolfT -= dt;
    if (wolfT > 0) return;
    wolfT = 2;
    // 밤이 막 깊어졌을 때는 바로 나타나지 않는다(불을 챙길 틈)
    const dark = G.time.darkness() > 0.8;
    if (dark && !wasDark) wolfCd = Math.max(wolfCd, U.rand(25, 60));
    wasDark = dark;
    if (noSpawn || wolfCd > 0 || !wolfAllowed() || !hasW('spawnPoint')) return;
    if (animals.some((a) => a.def.hostile)) return; // 한 번에 한 마리
    const def = G.ANIMALS.wolf;
    if (!def) return;
    // 화면 밖 숲 자리 몇 군데 가운데 가장 가까운 곳(불빛 곁은 제외)
    wolfZones = litLights();
    let best = null, bd = 1e9;
    for (let k = 0; k < 10; k++) {
      const pt = G.world.spawnPoint(def.habitat, { x: P.x, y: P.y }, spawnDist());
      if (!pt || typeof pt.x !== 'number' || wolfZone(pt.x, pt.y)) continue;
      const d = U.dist(pt.x, pt.y, P.x, P.y);
      if (d < bd) { bd = d; best = pt; }
    }
    if (best) makeAnimal('wolf', best.x, best.y);
  }
  /** (x,y)가 늑대의 서식지(숲) 안이거나 6칸 안에 숲이 있나. 1초에 두 번만 다시 잰다 */
  function nearWoods(a, x, y) {
    const now = clock;
    if (a.nwT != null && now - a.nwT < 0.5) return a.nw;
    a.nwT = now;
    a.nw = inHabitat(a, x, y);
    for (let r = 2; r <= 6 && !a.nw; r += 2) {
      for (let k = 0; k < 8 && !a.nw; k++) {
        const ang = k * Math.PI / 4;
        if (inHabitat(a, x + Math.cos(ang) * r * TILE, y + Math.sin(ang) * r * TILE)) a.nw = true;
      }
    }
    return a.nw;
  }
  /** 늑대를 떠나보낸다. fast=true 면 달아나고, 아니면 걸어 나간다 */
  function wolfLeave(a, fast, ang) {
    if (a.gone) return;
    a.gone = true; a.state = 'leave'; a.fast = !!fast; a.t = 0;
    a.fleeAng = ang != null ? ang : Math.atan2(a.y - (P.y - R_PLAYER), a.x - P.x) + U.rand(-0.3, 0.3);
    a.hop = fast ? 0.25 : 0;
  }
  function wolfMove(a, ang, speed, dt) {
    const ox = a.x, oy = a.y;
    const res = wx.move(a, Math.cos(ang) * speed * dt, Math.sin(ang) * speed * dt, R_ANIMAL);
    const mx = a.x - ox, moved = Math.hypot(mx, a.y - oy);
    if (Math.abs(mx) > 0.03) a.face = mx < 0 ? -1 : 1;
    a.mv = moved > 0.01;
    if (moved < speed * dt * 0.35) a.stuck += dt; else a.stuck = Math.max(0, a.stuck - dt * 2);
    return res;
  }
  /** (tx,ty)를 향해 가되 빛 구역에는 들어가지 않는다. 구역 경계에서는 둘레를 따라 서성인다 */
  function wolfApproach(a, tx, ty, speed, dt) {
    const dir = Math.atan2(ty - a.y, tx - a.x);
    // 나무 등에 걸렸으면 잠깐 옆으로 돌아간다
    if (a.detour > 0) { a.detour -= dt; wolfMove(a, a.detAng, speed, dt); return; }
    if (a.stuck > 0.4) { a.stuck = 0; a.detour = U.rand(0.5, 0.9); a.detAng = dir + (Math.random() < 0.5 ? 1 : -1) * U.rand(1.1, 1.9); return; }
    const nx = a.x + Math.cos(dir) * speed * dt, ny = a.y + Math.sin(dir) * speed * dt;
    const z = wolfZone(nx, ny);
    if (!z) { wolfMove(a, dir, speed, dt); a.bored = Math.max(0, a.bored - dt * 0.5); return; }
    // 경계: 멈칫거리다가 둘레를 따라 걷는다. 한참 서성이면 흥미를 잃는다
    a.bored += dt;
    a.paceT -= dt;
    if (a.pause > 0) {
      a.pause -= dt; a.mv = false;
      a.face = tx < a.x ? -1 : 1; // 불빛 쪽을 노려본다
      return;
    }
    if (a.paceT <= 0) {
      a.paceT = U.rand(2, 4.5);
      if (Math.random() < 0.5) a.side = -a.side;
      if (Math.random() < 0.6) { a.pause = U.rand(0.8, 2); return; }
    }
    const out = Math.atan2(a.y - z.y, a.x - z.x);
    const tan = out + a.side * Math.PI / 2;
    const s = speed * 0.8;
    const px2 = a.x + Math.cos(tan) * s * dt, py2 = a.y + Math.sin(tan) * s * dt;
    // 원 둘레를 직선으로 걸으면 조금씩 안으로 파고들므로, 살짝 바깥으로 틀어 준다
    const ang = wolfZone(px2, py2) ? tan - a.side * 0.5 : tan;
    const qx = a.x + Math.cos(ang) * s * dt, qy = a.y + Math.sin(ang) * s * dt;
    if (wolfZone(qx, qy)) { a.side = -a.side; a.mv = false; return; }
    const res = wolfMove(a, ang, s, dt);
    if (res.hitX || res.hitY) { if (a.stuck > 0.3) { a.side = -a.side; a.stuck = 0; } }
  }
  function wolfScare(a) {
    const p = G.state.player;
    // 기력만 조금 준다. 20 아래로는 내려가지 않고, 이미 20 이하면 놀라기만 하고 기력은 그대로다
    if (p.energy > WOLF_SPARE) p.energy = Math.max(WOLF_SPARE, p.energy - WOLF_SCARE);
    G.toast('늑대에 깜짝 놀랐어요! 불빛 곁이 안전해요.');
    // 처음 놀랐을 때 한 번만: 평화 모드 안내
    const flags = G.state.flags || (G.state.flags = {});
    if (!flags.wolfTip) { flags.wolfTip = true; G.toast('늑대가 싫다면 설정에서 평화 모드를 켤 수 있어요.'); }
    G.sfx('hurt');
    wx.shake(3);
    floatIcon('fx_bang', P.x, P.y - 30, 0);
    // 반려동물이 늑대를 향해 짖는다
    if (pet) {
      if (pet.state === 'sleep') pet.state = 'sit';
      pet.alert = { t: 1.6, kind: 'bang', x: a.x, y: a.y };
      faceToward(a.x, a.y);
      petSfx();
      wolfAlertCd = 6;
    }
    wolfLeave(a, true);
    wolfCd = Math.max(wolfCd, U.rand(95, 150)); // 한동안(90초 이상) 다시 나타나지 않는다
  }
  /** 늑대 한 마리 갱신. false 를 돌려주면 사라진 것 */
  function updateWolf(a, dt) {
    const def = a.def;
    const px = P.x, py = P.y - R_PLAYER;
    const dp = U.dist(a.x, a.y, px, py);
    a.mv = false;
    // 눈 깜빡임: 3~5초에 한 번 0.15초 동안 눈빛이 꺼진다
    if (a.blinkOn > 0) a.blinkOn -= dt;
    else { a.blinkT -= dt; if (a.blinkT <= 0) { a.blinkT = U.rand(3, 5); a.blinkOn = 0.15; } }

    // 떠나는 중: 화면 밖으로 나가면 사라진다
    if (a.state === 'leave') {
      a.t += dt;
      const sp = a.fast ? def.flee : def.speed * 1.3;
      const res = wolfMove(a, a.fleeAng, sp, dt);
      if (res.hitX && res.hitY) a.fleeAng += Math.PI / 2 * (Math.random() < 0.5 ? -1 : 1);
      else if (res.hitX || res.hitY) a.fleeAng += (Math.random() < 0.5 ? -1 : 1) * 9 * dt;
      const cam = wx.cam();
      const off = a.x < cam.x - 20 || a.x > cam.x + G.view.w + 20 || a.y < cam.y - 20 || a.y > cam.y + G.view.h + 28;
      return !((off && a.t > 0.6) || a.t > (a.fast ? 8 : 14));
    }
    // 새벽이 오거나 평화 모드가 켜지면 걸어 나간다
    if (!wolfAllowed()) { wolfLeave(a, false); return true; }

    // 가끔 멀리서 울음소리
    a.howlT -= dt;
    if (a.howlT <= 0) { a.howlT = U.rand(20, 30); G.sfx('howl'); }

    let sees = wolfSees();
    wolfZones = litLights();
    if (sees && hasLamp()) wolfZones.push({ x: px, y: py, r: WOLF_LAMP });
    const touchable = sees;
    // 불빛 때문에 한참 다가가지 못했으면 흥미를 잃고 한동안 숲으로 돌아간다
    if (a.ignore > 0) { a.ignore -= dt; sees = false; }
    else if (a.bored > a.boredAt) { a.bored = 0; a.boredAt = U.rand(12, 20); a.ignore = U.rand(60, 110); a.pause = 0; sees = false; }

    // 화살에 놀람
    if (a.state === 'flee') {
      a.t -= dt;
      const res = wolfMove(a, a.fleeAng, def.flee, dt);
      if (res.hitX && res.hitY) a.fleeAng += Math.PI / 2 * (Math.random() < 0.5 ? -1 : 1);
      else if (res.hitX || res.hitY) a.fleeAng += (Math.random() < 0.5 ? -1 : 1) * 9 * dt;
      if (a.t <= 0) { a.state = 'prowl'; a.walk = false; a.t = U.rand(1.5, 3); }
      return true;
    }

    // 빛 구역 안에 들어와 있으면(불을 새로 피웠거나 랜턴을 든 사람이 다가왔다) 서둘러 물러난다
    const inZone = wolfZone(a.x, a.y);
    if (inZone) {
      const away = Math.atan2(a.y - inZone.y, a.x - inZone.x);
      a.detour = 0;
      // 빛 깊숙이 들어와 버렸거나 물러날 길이 막혔으면 겁을 먹고 아예 달아난다
      if (inZone.r - Math.hypot(a.x - inZone.x, a.y - inZone.y) > 24 || a.stuck > 0.6) {
        wolfLeave(a, true, away + U.rand(-0.3, 0.3));
        wolfCd = Math.max(wolfCd, U.rand(40, 70));
        return true;
      }
      const res = wolfMove(a, away, def.flee * 0.8, dt);
      if (res.hitX || res.hitY) { // 막혔으면 비스듬히 빠져나간다
        const r2 = wolfMove(a, away + a.side * 1.2, def.flee * 0.8, dt);
        if (r2.hitX || r2.hitY) a.side = -a.side;
      }
      return true;
    }

    // 닿으면 깜짝 놀라게 하고 달아난다
    if (touchable && dp < WOLF_TOUCH) { wolfScare(a); return true; }

    if (a.state === 'stalk') {
      if (!sees || dp > def.sense * 1.9) { a.state = 'prowl'; a.walk = false; a.t = U.rand(1, 2.5); return true; }
      if (a.rest > 0) { a.rest -= dt; a.face = px < a.x ? -1 : 1; return true; }
      wolfApproach(a, px, py, def.speed, dt); // 걷는 속도의 절반쯤으로 천천히
      return true;
    }

    // prowl: 숲을 어슬렁거린다. 사람이 숲 안이나 숲 가까이(6칸)에 있으면 멀리서도(22칸) 기척을 느끼고 느릿느릿 다가온다.
    // 숲에서 먼 곳(해변·캠프 한가운데)에 있는 사람은 찾아 나서지 않는다
    if (sees && dp < def.sense) { a.state = 'stalk'; a.pause = 0; a.detour = 0; a.rest = U.rand(1.2, 2.2); return true; } // 발견하면 잠깐 멈춰 서서 노려본다
    const home = !inHabitat(a, a.x, a.y - 4); // 숲 밖에 나와 있다
    if (sees && dp < 22 * TILE && nearWoods(a, px, py)) {
      if (a.rest > 0) { a.rest -= dt; return true; } // 가끔 멈춰 서서 두리번거린다
      a.sniff -= dt;
      if (a.sniff <= 0) { a.sniff = U.rand(3, 6); a.rest = U.rand(0.6, 1.6); return true; }
      a.walk = false;
      wolfApproach(a, px, py, def.speed * 0.8, dt);
      return true;
    }
    a.t -= dt;
    if (!a.walk) {
      if (a.t <= 0) {
        for (let k = 0; k < 6; k++) {
          let ang = U.rand(0, Math.PI * 2);
          if (home && U.dist(a.x, a.y, a.hx, a.hy) > 24) ang = Math.atan2(a.hy - a.y, a.hx - a.x) + U.rand(-0.5, 0.5); // 숲 밖이면 돌아간다
          const tx = a.x + Math.cos(ang) * 20, ty = a.y + Math.sin(ang) * 20;
          if (wolfZone(tx, ty)) continue;
          if (home || inHabitat(a, tx, ty - 4)) { a.ang = ang; a.walk = true; a.free = home; a.t = U.rand(1.2, 3); break; }
        }
        if (!a.walk) a.t = U.rand(0.5, 1.2);
      }
    } else {
      const nx = a.x + Math.cos(a.ang) * 10, ny = a.y + Math.sin(a.ang) * 10;
      if (a.t <= 0 || wolfZone(nx, ny) || (!a.free && !inHabitat(a, nx, ny - 4))) { a.walk = false; a.t = U.rand(0.8, 2.5); return true; }
      const res = wolfMove(a, a.ang, def.speed * 0.8, dt);
      if (res.hitX || res.hitY) { a.walk = false; a.t = U.rand(0.3, 1); }
    }
    return true;
  }

  /* ═════════ 반려동물 ═════════ */
  function nextGiftDelay() {
    const lv = G.state ? G.petLevel() : 0;
    return U.rand(90, 150) * [1, 0.88, 0.76, 0.64][lv];
  }
  function petSfx() { G.sfx(G.state.pet.kind === 'cat' ? 'meow' : 'bark'); }
  function petHappy(sec, sound) {
    if (!pet || pet.state === 'fetch' || pet.state === 'retrieve') return;
    pet.happy = Math.max(pet.happy, sec);
    if (pet.state === 'sleep') pet.state = 'sit';
    if (sound) petSfx();
  }
  /** 반려동물을 주인 곁 빈자리로 옮긴다. 주인과 겹쳐 보이지 않게 16px 이상 떨어뜨린다(위아래를 볼 때는 옆, 옆을 볼 때는 등 뒤) */
  function petToPlayer(puff) {
    const d = DIRV[P.dir];
    const rest = P.sit || hidden;
    const px = rest ? rest.rx : P.x, py = rest ? rest.ry : P.y;
    const cands = d.x
      ? [[-d.x * 18, 0], [-d.x * 18, -10], [-d.x * 18, 10], [0, 18], [0, -18], [d.x * 18, 0]]
      : [[18, 0], [-18, 0], [18, -d.y * 10], [-18, -d.y * 10], [20, d.y * 10], [-20, d.y * 10], [0, -d.y * 18]];
    let s = null;
    for (const c of cands) {
      const x = px + c[0], y = py + c[1];
      if (!wx.blocked(x, y - R_PET, R_PET)) { s = { x, y }; break; }
    }
    if (!s) s = freeSpotNear(px + 18, py, R_PET);
    pet.x = s.x; pet.y = s.y;
    pet.stuck = 0; pet.rest = 0; pet.moving = false; pet.chasing = false;
    if (pet.state === 'fetch') { pet.state = 'follow'; pet.fetch = null; }
    else if (pet.state === 'retrieve') finishRetrieve(false);
    else if (pet.state === 'sleep') pet.state = 'sit';
    if (puff) wx.fx('puff', pet.x, pet.y - 5);
  }

  /* ───────── 사냥감 물어 오기 ─────────
   * 잡은 자리로 달려가 물고 돌아와 건넨다. 아이템은 pet.ret.items 에 들고 있다가 도착하면 지급.
   * 어떤 경우에도 잃어버리지 않게: 시간 초과·맵 이동·순간이동·저장 시점에는 바로 지급한다.
   */
  function canRetrieve() {
    if (!pet || !G.state || G.petLevel() < 1 || !onIsland() || collapsing) return false;
    if (pet.gift || pet.ret) return false;
    return pet.state === 'follow' || pet.state === 'sit';
  }
  function startRetrieve(x, y, items) {
    if (!items.length) return;
    pet.ret = { x, y, items, t: 0, phase: 0, wait: 0 };
    pet.state = 'retrieve';
    pet.stuck = 0; pet.happy = 0; pet.alert = null;
  }
  /** 들고 있던 것을 지급하고 물어 오기를 끝낸다. delivered=true 면 주인에게 직접 건넨 것 */
  function finishRetrieve(delivered) {
    const r = pet && pet.ret;
    if (!r) return;
    pet.ret = null;
    if (pet.state === 'retrieve') { pet.state = 'follow'; pet.rest = 0; pet.stuck = 0; }
    giveItems(r.items);
    if (delivered) {
      petHappy(1.0, true);
      wx.fx('heart', pet.x, pet.y - 14);
      G.stat('petfetch');
    }
  }
  function updateRetrieve(dt, gx, gy, d) {
    const r = pet.ret;
    const cat = G.state.pet.kind === 'cat';
    const speed = cat ? 86 : 104; // 고양이는 조금 느긋하게
    if (r.phase === 0) { // 잡은 자리로 달려간다
      pet.moving = true; pet.run = true;
      petMoveToward(r.x, r.y, speed, dt);
      const dd = U.dist(pet.x, pet.y, r.x, r.y);
      if (dd < 7 || (pet.stuck > 0.7 && dd < 40)) { r.phase = 1; r.wait = cat ? 0.45 : 0.25; pet.stuck = 0; }
    } else if (r.phase === 1) { // 덥석
      r.wait -= dt;
      if (r.wait <= 0) { r.phase = 2; wx.fx('dust', pet.x, pet.y - 2); }
    } else { // 물고 돌아온다
      pet.moving = true; pet.run = true;
      petMoveToward(gx, gy, speed, dt);
      if (d < 22) { finishRetrieve(true); return; }
    }
    if (r.t > RETRIEVE_MAX) finishRetrieve(false); // 못 돌아오면 그냥 받은 걸로
  }

  /* ───────── 기척 알림 ─────────
   * 강아지(친밀도 1단계↑): 사냥할 수 있는 동물이 9칸 안에 새로 들어오면 그쪽을 보며 느낌표 + 작게 짖는다.
   * 고양이: 물가 4칸 안에서 가끔 물 쪽을 보며 갸웃(분위기용).
   */
  function faceToward(x, y) {
    const dx = x - pet.x, dy = y - pet.y;
    if (Math.abs(dx) >= Math.abs(dy)) pet.dir = dx < 0 ? 'left' : 'right';
    else pet.dir = dy < 0 ? 'up' : 'down';
  }
  function updateAlerts(dt) {
    if (pet.alertCd > 0) pet.alertCd -= dt;
    if (pet.waterCd > 0) pet.waterCd -= dt;
    if (pet.alert) { pet.alert.t -= dt; if (pet.alert.t <= 0) pet.alert = null; }
    if (!onIsland()) return;
    const dog = G.state.pet.kind !== 'cat';
    if (wolfAlertCd > 0) wolfAlertCd -= dt;
    if (hidden) return; // 숨어 있는 동안은 조용히 곁을 지킨다
    // 늑대가 가까이 오면 그쪽을 보고 짖어 미리 알린다(강아지 10칸, 고양이는 6칸). 친밀도·앉아 있음과 상관없이
    if (wolfAlertCd <= 0 && pet.state !== 'fetch' && pet.state !== 'retrieve') {
      const range = dog ? WOLF_ALERT : 6 * TILE;
      const w = animals.find((a) => a.def.hostile && !a.gone && U.dist(a.x, a.y, pet.x, pet.y) < range);
      if (w) {
        wolfAlertCd = 14;
        if (pet.state === 'sleep') pet.state = 'sit';
        pet.alert = { t: 1.4, kind: 'bang', x: w.x, y: w.y };
        faceToward(w.x, w.y);
        G.sfx(dog ? 'bark' : 'meow', { vol: 0.8 });
      }
    }
    const calm = (pet.state === 'follow' || pet.state === 'sit') && !pet.gift && !P.sit && pet.happy <= 0;
    if (dog) {
      // 범위 안팎을 계속 기록해 두고, '새로 들어온' 순간만 알린다
      let found = null;
      for (const a of animals) {
        if (a.def.hostile) continue; // 늑대는 위에서 따로 알린다
        const inside = U.dist(a.x, a.y, pet.x, pet.y) < ALERT_RANGE;
        if (inside && !a.near && !a.def.hand && !found) found = a;
        a.near = inside;
      }
      // 뭔가 걸린 덫 곁(4칸)을 지나면 한 번 알려 준다
      if (!found && calm && pet.alertCd <= 0 && G.petLevel() >= 1 && hasW('furnOfKind')) {
        for (const f of G.world.furnOfKind('trap') || []) {
          if (!f.obj.catch) { trapSeen.delete(f.obj); continue; }
          if (trapSeen.has(f.obj) || U.dist(f.cx, f.cy, pet.x, pet.y) > 4 * TILE) continue;
          trapSeen.add(f.obj);
          found = { x: f.cx, y: f.cy };
          break;
        }
      }
      if (found && calm && pet.alertCd <= 0 && G.petLevel() >= 1) {
        pet.alertCd = ALERT_CD;
        pet.alert = { t: 1.2, kind: 'bang', x: found.x, y: found.y };
        faceToward(found.x, found.y);
        G.sfx('bark', { vol: 0.45 });
      }
    } else if (calm && pet.waterCd <= 0 && pet.state === 'sit') {
      pet.waterCd = 1; // 1초에 한 번만 살핀다
      const w = nearestWater(pet.x, pet.y, 4);
      if (w && Math.random() < 0.3) {
        pet.waterCd = WATER_CD;
        pet.alert = { t: 1.5, kind: 'question', x: w.x, y: w.y };
        faceToward(w.x, w.y);
      }
    }
  }
  function nearestWater(x, y, tiles) {
    const cx = tileOf(x), cy = tileOf(y);
    let best = null, bd = tiles * TILE;
    for (let ty = cy - tiles; ty <= cy + tiles; ty++) for (let tx = cx - tiles; tx <= cx + tiles; tx++) {
      if (!wx.isWater(tx, ty)) continue;
      const wxp = tx * TILE + TILE / 2, wyp = ty * TILE + TILE / 2;
      const dd = U.dist(x, y, wxp, wyp);
      if (dd < bd) { bd = dd; best = { x: wxp, y: wyp }; }
    }
    return best;
  }
  function petThePet() {
    facePoint(pet.x, pet.y - 5);
    P.action = { kind: 'pet', t: 0, dur: 0.55, at: 0.2, done: true };
    const sp = G.state.pet;
    petHappy(1.3, true);
    burst('heart', pet.x, pet.y - 14, 2, 4);
    G.sfx('heart');
    if (sp.kind === 'cat' && G.petLevel() >= 1) G.sfx('purr');
    if (pet.gift) {
      // 물고 온 선물을 받는다
      const id = pet.gift;
      pet.gift = null;
      pet.giftT = nextGiftDelay();
      G.inv.add(id, 1);
      G.stat('petgift');
    }
    if ((sp.pettedToday | 0) < PET_MAX_PER_DAY) {
      sp.pettedToday = (sp.pettedToday | 0) + 1;
      sp.affection += 2;
    }
    G.stat('petpet');
  }
  function petMoveToward(tx, ty, speed, dt) {
    const dx = tx - pet.x, dy = ty - pet.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.5) return 0;
    const step = Math.min(d, speed * dt);
    const ox = pet.x, oy = pet.y;
    wx.move(pet, (dx / d) * step, (dy / d) * step, R_PET);
    const mx = pet.x - ox, my = pet.y - oy;
    const moved = Math.hypot(mx, my);
    if (moved > 0.02) {
      if (Math.abs(mx) >= Math.abs(my)) pet.dir = mx < 0 ? 'left' : 'right';
      else pet.dir = my < 0 ? 'up' : 'down';
    }
    if (moved < step * 0.3) pet.stuck += dt; else pet.stuck = Math.max(0, pet.stuck - dt * 2);
    return moved;
  }
  function updatePet(dt, active) {
    if (!pet) return;
    pet.anim += dt;
    pet.moving = false; pet.run = false;
    const island = onIsland();
    // 선물 타이머 (섬에서만, 조작 중에만 흐른다)
    if (active && island && !pet.gift && pet.state !== 'fetch' && G.mode !== 'build' && !hidden) pet.giftT -= dt;
    if (pet.ret && pet.state !== 'retrieve') finishRetrieve(false); // 상태가 어긋났으면 들고 있던 것부터 지급(유실 방지)
    if (active && pet.ret) pet.ret.t += dt; // 물어 오기 제한 시간은 어떤 상태에서도 흐른다
    if (active) updateAlerts(dt);
    if (pet.happy > 0) { pet.happy -= dt; return; }
    if (!active) return;

    // 주인이 앉아 있거나 숨어 있으면 일어설 자리(의자·은신처 옆)를 기준으로 삼는다
    const rest = P.sit || hidden;
    const gx = rest ? rest.rx : P.x, gy = rest ? rest.ry : P.y;
    const d = U.dist(pet.x, pet.y, gx, gy);

    // 사냥감 물어 오기
    if (pet.state === 'retrieve') {
      if (!pet.ret || !island) { finishRetrieve(false); pet.state = 'follow'; }
      else { updateRetrieve(dt, gx, gy, d); return; }
    }

    // 선물 찾으러 다녀오기
    if (pet.state === 'fetch') {
      const f = pet.fetch;
      f.t += dt;
      if (f.phase === 0) { // 달려 나간다
        pet.moving = true; pet.run = true;
        petMoveToward(f.x, f.y, 84, dt);
        if (f.t > 2.2 || U.dist(pet.x, pet.y, f.x, f.y) < 6 || pet.stuck > 0.5) { f.phase = 1; f.t = 0; pet.stuck = 0; }
      } else if (f.phase === 1) { // 킁킁, 뒤적뒤적
        if (f.t > 0.3 && !f.dug) { f.dug = true; wx.fx('dust', pet.x, pet.y - 2); wx.fx('puff', pet.x, pet.y - 4); }
        if (f.t > 1.0) { f.phase = 2; f.t = 0; pet.gift = f.item; }
      } else { // 물고 돌아온다
        pet.moving = true; pet.run = true;
        petMoveToward(gx, gy, 96, dt);
        if (d < 24 || f.t > 4 || pet.stuck > 1) {
          if (d >= 40) petToPlayer(true);
          pet.state = 'follow'; pet.fetch = null; pet.rest = 0; pet.stuck = 0;
          petHappy(0.9, true);
        }
      }
      return;
    }

    // 너무 멀어졌거나 길이 막혔으면 곁으로 순간이동
    if (d > 10 * TILE || (pet.stuck > 2.2 && d > 52)) { petToPlayer(true); pet.state = 'follow'; return; }

    // 선물 찾으러 갈 때가 됐다
    if (island && !pet.gift && pet.giftT <= 0 && pet.state !== 'sleep' && G.mode !== 'build' && !hidden) { startFetch(); return; }

    const night = G.time.isNight();
    if (pet.alert && d < 70) { pet.rest = 0; return; } // 기척을 느끼면 잠깐 멈춰 서서 그쪽을 본다
    if (pet.state === 'follow') {
      const far = d > 30;
      if (far || (pet.chasing && d > 21)) {
        pet.chasing = true;
        pet.run = d > 64;
        pet.moving = true;
        petMoveToward(gx, gy, pet.run ? 104 : 60, dt);
        pet.rest = 0;
      } else {
        pet.chasing = false;
        pet.rest += dt;
        if (pet.rest > 0.9 && !P.moving) { pet.state = 'sit'; pet.rest = 0; }
      }
    } else if (pet.state === 'sit') {
      pet.rest += dt;
      if (d > 36) { pet.state = 'follow'; pet.rest = 0; }
      else if (night && pet.rest > 3 && !pet.gift && !pet.alert && !wolfNear() && (P.sit || hidden || wx.fire(pet.x, pet.y) <= FIRE_RANGE + 12)) {
        pet.state = 'sleep'; pet.sleepFx = 0.5;
      }
    } else if (pet.state === 'sleep') {
      pet.sleepFx -= dt;
      if (pet.sleepFx <= 0) { pet.sleepFx = 2.4; wx.fx('zzz', pet.x + 5, pet.y - 10); }
      if (d > 56 || !night) { pet.state = 'follow'; pet.rest = 0; }
      else if (wolfNear()) { pet.state = 'sit'; pet.rest = 0; } // 늑대 기척에 깬다
    }
  }
  /** 늑대가 반려동물 가까이(10칸 안)에 와 있나 — 그동안은 자지 않고 지켜본다 */
  function wolfNear() {
    for (const a of animals) if (a.def.hostile && !a.gone && U.dist(a.x, a.y, pet.x, pet.y) < WOLF_ALERT) return true;
    return false;
  }
  function startFetch() {
    const kind = G.state.pet.kind === 'cat' ? 'cat' : 'dog';
    const item = U.weighted(GIFTS[kind]).id;
    // 갈 수 있는 방향으로 3~4칸
    let fx = pet.x, fy = pet.y;
    for (let i = 0; i < 8; i++) {
      const ang = U.rand(0, Math.PI * 2), r = U.rand(44, 70);
      const x = pet.x + Math.cos(ang) * r, y = pet.y + Math.sin(ang) * r;
      if (!wx.blocked(x, y - R_PET, R_PET)) { fx = x; fy = y; break; }
    }
    pet.state = 'fetch';
    pet.fetch = { x: fx, y: fy, item, t: 0, phase: 0, dug: false };
    pet.stuck = 0;
  }

  /* ═════════ 그리기 (월드 좌표, y정렬) ═════════ */
  const S = G.sprites;
  function drawRot(ctx, name, x, y, ang, flip) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (flip) ctx.scale(-1, 1);
    if (ang) ctx.rotate(ang);
    S.draw(ctx, name, 0, 0);
    ctx.restore();
  }
  function pxLine(ctx, x0, y0, x1, y1, color, sag) {
    // 픽셀 선(낚싯줄). sag>0 이면 가운데가 처진다
    const n = Math.max(2, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    ctx.fillStyle = color;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * (sag || 0);
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
  }

  /** 손잡이 끝이 (hx,hy)에 오도록 도구를 그린다. 도구 스프라이트는 손잡이(왼쪽 아래)에서 오른쪽 위를 향한다 */
  function drawTool(ctx, name, hx, hy, ang, flip, ox, oy) {
    ctx.save();
    ctx.translate(Math.round(hx), Math.round(hy));
    if (flip) ctx.scale(-1, 1);
    if (ang) ctx.rotate(ang);
    S.draw(ctx, name, ox, oy);
    ctx.restore();
  }
  // 휘두르기: 손 위치·각도 [프레임0,1,2] — 오른쪽을 볼 때 기준(왼쪽은 좌우 반전)
  const SWING = {
    side: [{ x: -1, y: -15, a: -1.15 }, { x: 4, y: -13, a: -0.1 }, { x: 6, y: -9, a: 1.1 }],
    down: [{ x: 5, y: -14, a: -0.8 }, { x: 6, y: -11, a: 0.8 }, { x: 5, y: -8, a: 1.9 }],
    up: [{ x: 5, y: -15, a: -0.8 }, { x: 6, y: -14, a: -0.25 }, { x: 6, y: -12, a: 0.45 }],
  };

  function drawPlayer(ctx) {
    const L = (G.state.player.look | 0) % 4;
    const base = 'p' + L + '_';
    const side = P.dir === 'left' || P.dir === 'right';
    const sdir = side ? 'side' : P.dir;
    const flip = P.dir === 'left';
    const x = P.x, y = P.y;

    if (P.sit) {
      // 그네에 앉으면 좌우로 살짝 흔들린다
      const sway = P.sit.swing ? Math.round(Math.sin(clock * 2.4)) : 0;
      S.draw(ctx, base + 'sit', x + sway, y, 0, false);
      return;
    }
    S.draw(ctx, 'shadow', x, y - 1, 0, false);

    const a = P.action;
    if (F) {
      // 낚시 자세 + 낚싯대
      const bite = F.phase === 'bite' || F.phase === 'reel';
      const wob = bite ? Math.round(Math.sin(clock * 30)) : 0;
      if (P.dir === 'up') drawRod(ctx, wob);
      S.draw(ctx, base + 'hold_' + sdir, x + wob, y, 0, flip);
      if (P.dir !== 'up') drawRod(ctx, wob);
      return;
    }
    if (a && a.kind === 'bow') {
      const d = DIRV[P.dir];
      if (P.dir === 'up') drawRot(ctx, 'tool_bow', x + 2, y - 15, -Math.PI / 2, false);
      S.draw(ctx, base + 'hold_' + sdir, x, y, 0, flip);
      if (P.dir === 'down') drawRot(ctx, 'tool_bow', x - 1, y - 7, Math.PI / 2, false);
      else if (side) drawRot(ctx, 'tool_bow', x + d.x * 7, y - 11, 0, flip);
      return;
    }
    if (a && (a.kind === 'swing' || a.kind === 'pick' || a.kind === 'grab' || a.kind === 'pet' || a.kind === 'use')) {
      let f = Math.min(2, Math.floor((a.t / a.dur) * 3));
      if (a.kind === 'pet') f = 1 + (Math.floor(a.t * 9) % 2); // 토닥토닥
      const tool = a.kind === 'swing' ? 'tool_' + a.tool : null;
      const sw = SWING[sdir][f];
      const tx = x + (flip ? -sw.x : sw.x), ty = y + sw.y;
      if (tool && P.dir === 'up') drawTool(ctx, tool, tx, ty, sw.a, flip, 6, -3);
      S.draw(ctx, base + 'act_' + sdir, x, y, f, flip);
      if (tool && P.dir !== 'up') drawTool(ctx, tool, tx, ty, sw.a, flip, 6, -3);
      return;
    }
    // 걷기: 0=서 있기, 1·3=발 내딛기
    let f = 0;
    if (P.moving) f = [1, 2, 3, 0][Math.floor(P.walkT * 8) % 4];
    S.draw(ctx, base + sdir, x, y, f, flip);
  }

  function drawRod(ctx, wob) {
    const side = P.dir === 'left' || P.dir === 'right';
    const r = ROD[side ? 'side' : P.dir];
    const m = P.dir === 'left' ? -1 : 1;
    drawTool(ctx, 'tool_rod', P.x + wob + m * r.hx, P.y + r.hy, r.a, P.dir === 'left', 7, -6);
    // 낚싯줄
    const tip = rodTip();
    const b = bobberPos();
    const taut = F.phase === 'reel' || F.phase === 'bite';
    pxLine(ctx, tip.x + wob, tip.y, b.x, b.y - 2, PAL.white, taut ? 0 : 4);
  }
  function bobberPos() {
    if (F.phase === 'cast') {
      const t = U.clamp(F.t / 0.45, 0, 1);
      const tip = rodTip();
      return { x: U.lerp(tip.x, F.bx, t), y: U.lerp(tip.y, F.by, t) - Math.sin(t * Math.PI) * 14 };
    }
    if (F.phase === 'bite') return { x: F.bx + Math.round(Math.sin(clock * 40)), y: F.by + 2 };
    if (F.phase === 'reel') return { x: F.bx + Math.round(Math.sin(clock * 22) * 1.5), y: F.by + 1 + Math.round(Math.cos(clock * 17)) };
    return { x: F.bx, y: F.by + Math.round(Math.sin(clock * 2.4) * 0.8) };
  }

  function drawPet(ctx) {
    const sp = G.state.pet;
    const base = (sp.kind === 'cat' ? 'cat' : 'dog') + ((sp.variant | 0) % 3) + '_';
    const x = pet.x, y = pet.y;
    S.draw(ctx, 'shadow_s', x, y - 1, 0, false);
    const flip = pet.dir === 'left';
    if (pet.happy > 0) {
      const f = Math.floor(pet.anim * 7) % 2;
      S.draw(ctx, base + 'happy', x, y - (f ? 1 : 0), f, flip);
    } else if (pet.state === 'sleep') {
      S.draw(ctx, base + 'sleep', x, y, Math.floor(pet.anim * 1.1) % 2, flip);
    } else if (pet.moving) {
      const sdir = pet.dir === 'left' || pet.dir === 'right' ? 'side' : pet.dir;
      S.draw(ctx, base + sdir, x, y, Math.floor(pet.anim * (pet.run ? 12 : 8)) % 4, flip);
    } else if (!pet.alert && (pet.state === 'sit' || (pet.state === 'fetch' && pet.fetch && pet.fetch.phase === 1) || (pet.ret && pet.ret.phase === 1))) {
      S.draw(ctx, base + 'sit', x, y, 0, flip);
    } else {
      const sdir = pet.dir === 'left' || pet.dir === 'right' ? 'side' : pet.dir;
      S.draw(ctx, base + sdir, x, y, 0, flip);
    }
    // 선물을 물고 왔어요!
    if (pet.gift && pet.state !== 'fetch') {
      const bob = Math.round(Math.sin(clock * 5) * 1.2);
      S.draw(ctx, 'fx_bang', x + 1, y - 22 + bob, 0, false);
    } else if (pet.alert) {
      // 기척 알림(강아지 느낌표 / 고양이 갸웃)
      const k = pet.alert.kind === 'question' ? 'fx_question' : 'fx_bang';
      const pop = pet.alert.kind === 'bang' ? Math.round(Math.abs(Math.sin(pet.alert.t * 10)) * 2) : 0;
      S.draw(ctx, k, x + 1, y - 22 - pop, 0, false);
    }
    // 사냥감을 물고 돌아오는 중: 물고 있는 것을 머리 위에 보여 준다
    if (pet.ret && pet.ret.phase === 2 && pet.ret.items.length && S.has('i_' + pet.ret.items[0].id)) {
      const bob = Math.round(Math.abs(Math.sin(pet.anim * 12)) * 2);
      S.draw(ctx, 'i_' + pet.ret.items[0].id, x - 8, y - 27 - bob, 0, false);
    }
  }

  function drawAnimal(ctx, a) {
    const wolf = !!a.def.hostile;
    const moving = wolf ? a.mv : a.state !== 'idle';
    const fast = a.state === 'flee' || (wolf && a.state === 'leave' && a.fast);
    const hop = a.hop > 0 ? -Math.round(Math.sin((a.hop / 0.25) * Math.PI) * 3) : 0;
    S.draw(ctx, BIG[a.kind] ? 'shadow' : 'shadow_s', a.x, a.y - 1, 0, false);
    const flip = a.face < 0;
    if (a.kind === 'crab') {
      S.draw(ctx, a.def.sprite, a.x, a.y + hop, Math.floor(a.anim * (moving ? 8 : 1.5)) % 2, flip);
    } else if (moving) {
      S.draw(ctx, a.def.sprite + '_side', a.x, a.y + hop, Math.floor(a.anim * (fast ? 13 : 7)) % 4, flip);
    } else {
      S.draw(ctx, a.def.sprite + '_idle', a.x, a.y + hop, Math.floor(a.anim * 1.4) % 2, flip);
    }
  }

  /** 밤 늑대의 눈빛: 어둠을 입힌 뒤에 찍히는 1px 노란 점(월드가 그린다). 3~5초에 한 번 0.15초 깜빡인다 */
  const WOLF_EYE = { col: 18, row: 4 }; // wolf_side / wolf_idle 의 눈 픽셀(오른쪽을 볼 때)
  function wolfGlints() {
    if (!hasW('pushGlint')) return;
    const spr = S.get && S.get('wolf_side');
    const fw = spr ? spr.fw : 24, ax = spr && spr.ax != null ? spr.ax : 12, ay = spr && spr.ay != null ? spr.ay : 16;
    for (const a of animals) {
      if (!a.def.hostile || a.blinkOn > 0) continue;
      const hop = a.hop > 0 ? -Math.round(Math.sin((a.hop / 0.25) * Math.PI) * 3) : 0;
      const x = Math.round(a.x), y = Math.round(a.y + hop);
      const ex = a.face < 0 ? x + fw - ax - WOLF_EYE.col - 1 : x - ax + WOLF_EYE.col;
      G.world.pushGlint(ex, y - ay + WOLF_EYE.row, G.PAL.lyellow);
    }
  }

  /** 발자국: 땅 위, 다른 모든 것 아래. 오래될수록 흐려진다 */
  function drawTracks(ctx) {
    const cam = wx.cam();
    const x0 = cam.x - 8, x1 = cam.x + G.view.w + 8, y0 = cam.y - 8, y1 = cam.y + G.view.h + 8;
    for (const t of tracks) {
      if (t.x < x0 || t.x > x1 || t.y < y0 || t.y > y1) continue;
      const k = t.t / TRACK_LIFE;
      S.draw(ctx, 'fx_track', t.x, t.y, t.f, false, 1 - k * k); // 처음엔 또렷하다가 끝으로 갈수록 빨리 흐려진다
    }
  }
  function drawFloats(ctx) {
    for (const f of floats) {
      const t = f.t - f.delay;
      if (t < 0) continue;
      const k = t / f.dur;
      const rise = Math.round(14 * (1 - (1 - k) * (1 - k)));
      S.draw(ctx, f.spr, f.x, f.y - rise, 0, false, k > 0.7 ? U.clamp(1 - (k - 0.7) / 0.3, 0, 1) : 1);
    }
  }

  function draw(push) {
    if (!ready || !G.state || typeof push !== 'function') return;
    // 플레이어 (앉아 있을 때는 의자보다 앞에). 은신처에 숨어 있으면 그리지 않는다
    if (!hidden) push(P.sit ? (P.sit.obj.ty + 1) * TILE + 1 : P.y, drawPlayer);
    push(pet.y, drawPet);
    if (floats.length) push(1e9, drawFloats);

    if (onIsland()) {
      if (tracks.length) push(-1e9, drawTracks);
      for (const a of animals) push(a.y, (ctx) => drawAnimal(ctx, a));
      wolfGlints();
      for (const ar of arrows) push(ar.y + 4, (ctx) => drawRot(ctx, 'arrow', ar.x, ar.y - 8, ar.ang, false));
    }

    if (F) {
      const b = bobberPos();
      // 다가오는 물고기 그림자
      if (F.phase === 'wait' && F.wait < 1.6) {
        const k = U.clamp(F.wait / 1.6, 0, 1);
        const sx = F.bx + Math.cos(F.sh) * 22 * k, sy = F.by + 3 + Math.sin(F.sh) * 12 * k;
        push(F.by - 20, (ctx) => S.draw(ctx, 'fishshadow', sx, sy, Math.floor(clock * 5) % 2, Math.cos(F.sh) > 0, 0.6));
      }
      push(F.by + 2, (ctx) => S.draw(ctx, 'bobber', b.x, b.y, F.phase === 'bite' || F.phase === 'reel' ? 1 : Math.floor(clock * 2) % 2, false));
      if (F.phase === 'bite') {
        const bob = Math.round(Math.abs(Math.sin(F.t * 14)) * 2);
        push(P.y + 40, (ctx) => S.draw(ctx, 'fx_bang', P.x, P.y - 32 - bob, 0, false));
      }
    }

    // 갓 잡은 물고기를 들어 보인다
    if (P.show && S.has('i_' + P.show.id)) {
      const sh = P.show;
      const rise = Math.min(1, sh.t / 0.18);
      const alpha = sh.t > 1 ? U.clamp(1 - (sh.t - 1) / 0.3, 0, 1) : 1;
      push(P.y + 40, (ctx) => S.draw(ctx, 'i_' + sh.id, P.x - 8, P.y - 26 - 16 * rise - 4, 0, false, alpha));
    }
  }

  /* ═════════ 화면 좌표 오버레이: 낚시 게이지 (글자 없음) ═════════ */
  function renderOverlay(ctx) {
    if (!ready || !F || F.phase !== 'reel') return;
    const cam = wx.cam();
    const vw = G.view.w, vh = G.view.h;
    const sx = Math.round(P.x - cam.x), sy = Math.round(P.y - cam.y);
    const BW = 11, BH = 54, PW = 5; // 게이지 폭·높이, 진행 막대 폭
    const total = BW + 2 + PW;
    // 플레이어 머리 옆(바라보는 반대쪽)에. 화면 밖으로 나가지 않게
    let gx = P.dir === 'right' ? sx - 15 - total : sx + 15;
    if (gx + total + 2 > vw) gx = sx - 14 - total;
    if (gx < 2) gx = sx + 14;
    gx = U.clamp(gx, 2, Math.max(2, vw - total - 2));
    const gy = U.clamp(sy - 56, 3, Math.max(3, vh - BH - 3));

    // 틀
    ctx.fillStyle = PAL.outline;
    ctx.fillRect(gx - 1, gy - 1, BW + 2, BH + 2);
    ctx.fillRect(gx + BW + 1, gy - 1, PW + 3, BH + 2);
    // 물속
    ctx.fillStyle = PAL.deep;
    ctx.fillRect(gx, gy, BW, BH);
    ctx.fillStyle = PAL.dsea;
    for (let i = 0; i < BH; i += 6) ctx.fillRect(gx + ((i / 6) % 2 ? 1 : 5), gy + i + 2, 3, 1);
    // 초록 칸
    const inner = BH - 2;
    const zTop = Math.round(gy + 1 + (1 - (F.zc + F.zh)) * inner);
    const zH = Math.max(4, Math.round(F.zh * 2 * inner));
    ctx.fillStyle = F.inside ? PAL.lgreen : PAL.green;
    ctx.fillRect(gx + 1, zTop, BW - 2, zH);
    ctx.fillStyle = F.inside ? PAL.white : PAL.lgreen;
    ctx.fillRect(gx + 1, zTop, BW - 2, 1);
    ctx.fillStyle = PAL.mgreen;
    ctx.fillRect(gx + 1, zTop + zH - 1, BW - 2, 1);
    // 내가 움직이는 표시(찌)
    const my = Math.round(gy + 1 + (1 - F.pos) * (inner - 1));
    ctx.fillStyle = PAL.outline;
    ctx.fillRect(gx - 2, my - 2, BW + 4, 5);
    ctx.fillStyle = PAL.white;
    ctx.fillRect(gx - 1, my - 1, BW + 2, 2);
    ctx.fillStyle = PAL.red;
    ctx.fillRect(gx - 1, my + 1, BW + 2, 1);
    // 진행 막대
    const px = gx + BW + 2;
    ctx.fillStyle = PAL.ink;
    ctx.fillRect(px, gy, PW, BH);
    const ph = Math.round(U.clamp(F.prog, 0, 1) * BH);
    ctx.fillStyle = F.prog > 0.75 ? PAL.yellow : PAL.orange;
    ctx.fillRect(px, gy + BH - ph, PW, ph);
    ctx.fillStyle = PAL.lyellow;
    if (ph > 1) ctx.fillRect(px, gy + BH - ph, 1, ph);
  }

  /* ═════════ 버스 구독 (한 번만) ═════════ */
  G.bus.on('time:late', () => { if (ready) pendingLate = true; });
  G.bus.on('day:new', () => {
    if (!ready) return;
    warnedHungry = false; warnedTired = false;
    // 밤사이 동물들이 자리를 옮긴다
    animals = []; tracks = [];
    wolfCd = U.rand(10, 30);
    if (onIsland()) populate(true);
    spawnT = 2;
  });
  // 불이 꺼졌어요: 그 맵에 있을 때만, 여러 개가 한꺼번에 꺼져도 한 번만 알린다
  G.bus.on('fire:out', (e) => {
    if (!ready || !e || !e.obj || e.map !== wx.cur()) return;
    const name = (G.FURN[e.obj.id] || {}).name || '모닥불';
    toastOnce('fireout', name + josa(name, '이', '가') + ' 꺼졌어요. 장작을 넣어 주세요.', 6);
  });
  // 불이 약해졌어요(남은 시간 1시간 아래): 그 맵에 있을 때만, 30초 안에는 다시 알리지 않는다
  G.bus.on('fire:low', (e) => {
    if (!ready || !e || !e.obj || e.map !== wx.cur()) return;
    const name = (G.FURN[e.obj.id] || {}).name || '모닥불';
    toastOnce('firelow', name + ' 불이 약해졌어요. 장작을 넣어 주세요.', 30);
  });
  G.bus.on('smoke:done', () => { if (ready) toastOnce('smokedone', '훈제가 다 됐어요.', 6); });
  // 숨어 있던 은신처를 거둬 가면 밖으로 나온다
  G.bus.on('unplaced', (o) => { if (ready && hidden && hidden.obj === o) leaveHide(); });
  G.bus.on('home:upgrade', () => { pendingUnstuck = true; });
  G.bus.on('placed', () => { pendingUnstuck = true; });
  // 월드가 가구를 놓으며 반려동물을 밀어냈다 → 런타임 좌표도 그 자리로
  G.bus.on('pet:nudge', (e) => {
    if (!ready || !pet || !e || !isFinite(e.x) || !isFinite(e.y)) return;
    pet.x = e.x; pet.y = e.y;
    pet.stuck = 0; pet.moving = false;
    if (G.state && G.state.pet) { G.state.pet.x = e.x; G.state.pet.y = e.y; }
  });
  // 물어 오는 중에 저장되면, 들고 있던 것을 바로 지급하고 다시 저장한다(저장본에 빠지는 일이 없게)
  let resaving = false;
  G.bus.on('saved', () => {
    if (!ready || resaving || !pet || !pet.ret) return;
    resaving = true;
    try { finishRetrieve(false); G.save(); } finally { resaving = false; }
  });
  G.bus.on('pet:fed', () => { if (ready && pet) { petHappy(1.4, false); burst('heart', pet.x, pet.y - 14, 2, 4); } });
  G.bus.on('mode', (e) => {
    if (!ready) return;
    if (e && e.mode !== 'play' && e.mode !== 'fishing') { P.repeat = false; }
  });

  /* ═════════ 공개 API ═════════ */
  G.game = {
    init, update, draw, renderOverlay,
    /** 다른 섹터 참고용(읽기 전용) */
    get player() { return P; },
    get pet() { return pet; },
    get animals() { return animals; },
    get fishing() { return F; },
    /** 숨어 있는 은신처 가구(obj) 또는 null — core의 G.furnLook 이 읽는다. null 을 넣으면 밖으로 나온다 */
    get hiddenIn() { return hidden ? hidden.obj : null; },
    set hiddenIn(obj) { if (!ready) return; if (obj) { if (!hidden || hidden.obj !== obj) { leaveHide(); enterHide(obj); } } else leaveHide(); },
    get tracks() { return tracks; },
  };

  /* ═════════ 검수용 훅 ═════════ */
  G.debug.game = {
    /** 도구·재료를 넉넉히 */
    giveAll() {
      for (const id of ['axe', 'pickaxe', 'rod', 'bow', 'pot', 'handlamp']) if (!G.inv.has(id)) G.inv.add(id, 1, true);
      for (const id of ['wood', 'branch', 'stone', 'fiber', 'rope', 'plank', 'cloth', 'iron', 'shell', 'flower']) G.inv.add(id, 20, true);
      for (const id of ['campfire', 'log_seat', 'workbench', 'camp_chair', 'hammock', 'lantern_post']) G.inv.add(id, 1, true);
    },
    /** 타일 좌표로 순간이동 */
    tp(tx, ty) {
      P.sit = null; P.action = null; hidden = null;
      if (F) endFishing();
      P.x = tx * TILE + 8; P.y = ty * TILE + 12;
      petToPlayer(false);
      syncState();
      snapCamera();
    },
    /** 가장 가까운 물가(kind: 'sea'|'pond')로 가서 물을 바라본다. dir을 주면 그 방향을 보는 자리만 */
    goShore(kind, dir) {
      const m = G.world && G.world.map;
      if (!m) return null;
      let best = null, bd = 1e9;
      for (let ty = 1; ty < m.h - 1; ty++) for (let tx = 1; tx < m.w - 1; tx++) {
        if (wx.isWater(tx, ty) || wx.nodeAt(tx, ty) || wx.blocked(tx * TILE + 8, ty * TILE + 12 - R_PLAYER, R_PLAYER)) continue;
        for (const k in DIRV) {
          if (dir && k !== dir) continue;
          if (wx.waterKind(tx + DIRV[k].x, ty + DIRV[k].y) !== (kind || 'sea')) continue;
          const d = U.dist(tx * TILE, ty * TILE, P.x, P.y);
          if (d < bd) { bd = d; best = { tx, ty, dir: k }; }
        }
      }
      if (best) { this.tp(best.tx, best.ty); this.face(best.dir); }
      return best;
    },
    /** px 좌표로 순간이동 */
    tpx(x, y) { P.sit = null; P.action = null; hidden = null; P.x = x; P.y = y; syncState(); snapCamera(); },
    /** 방향 바꾸기. 반려동물은 실제 플레이처럼 등 뒤로 옮긴다(behind=false면 그대로) */
    face(dir, behind) { if (DIRV[dir]) P.dir = dir; if (behind !== false) petToPlayer(false); syncState(); },
    noSpawn(v) { noSpawn = v !== false; },
    /** 게임 시간 n시간 건너뛰기(포만감도 함께). time:late 도 정상 발생 */
    skipHours(n) {
      const total = n * 60;
      for (let m = 0; m < total; m += 5) {
        G.time.advance(5 / G.time.RATE);
        G.state.player.hunger = U.clamp(G.state.player.hunger - HUNGER_PER_MIN * 5, 0, 100);
      }
    },
    setTime(h) { G.state.time.minutes = h * 60; },
    spawnAnimal(kind, x, y) {
      if (!G.ANIMALS[kind]) return null;
      if (x == null) { x = P.x + 60; y = P.y; }
      const a = makeAnimal(kind, x, y);
      return { kind: a.kind, x: a.x, y: a.y };
    },
    clearAnimals() { animals = []; arrows = []; wolfAlertCd = 0; },
    /** 늑대 재등장 대기 시간(초)을 읽거나 정한다. wolfCd(0) 이면 밤 숲에 곧 나타난다 */
    wolfCd(v) { if (v != null) { wolfCd = v; wolfT = 0; wasDark = G.time.darkness() > 0.8; } return wolfCd; },
    clearTracks() { tracks = []; },
    forceFish(id) { forcedFish = id; },
    /** 기다림을 건너뛰고 곧바로 입질 */
    fishBite() { if (F && (F.phase === 'wait' || F.phase === 'cast')) { F.phase = 'wait'; F.wait = 0; } },
    /** 줄다리기를 즉시 성공 */
    fishWin() { if (F && F.phase === 'reel') F.prog = 1; },
    /** 선물 물어 오기를 바로 시작 */
    petFetch() { if (pet.state !== 'fetch' && !pet.gift) startFetch(); },
    petGift(id) { pet.gift = id || 'branch'; },
    /** 동작 포즈를 고정해서 보기: pose('swing','axe',1,'right') / pose('bow') / pose(null) 해제 */
    pose(kind, tool, frame, dir) {
      if (dir && DIRV[dir]) P.dir = dir;
      if (!kind) { P.action = null; P.hitstop = 0; return; }
      const dur = 0.3;
      P.action = { kind, tool: tool || null, t: ((frame | 0) + 0.5) * dur / 3, dur, at: 0, done: true };
      P.hitstop = 1e9; // 멈춰 둔다
    },
    act() { G.input.press('act'); G.input.release('act'); },
    /** update를 1/60초씩 sec초만큼 돌린다(입력 endFrame 포함). 빠른 자동 테스트용 */
    step(sec, dt) {
      dt = dt || 1 / 60;
      const n = Math.round(sec / dt);
      for (let i = 0; i < n; i++) { update(dt); G.input.endFrame(); }
    },
    target() { const t = P && !P.sit && !P.action && !hidden ? findTarget() : null; return t ? { kind: t.kind, text: t.text, type: t.node ? t.node.type : null } : null; },
    info() {
      return {
        mode: G.mode, map: wx.cur(),
        player: { x: P.x, y: P.y, dir: P.dir, moving: P.moving, sit: !!P.sit, fire: !!(P.sit && P.sit.fire), action: P.action ? P.action.kind : null },
        pet: { x: pet.x, y: pet.y, dir: pet.dir, state: pet.state, gift: pet.gift, happy: pet.happy > 0, giftT: pet.giftT,
          ret: pet.ret ? { phase: pet.ret.phase, t: pet.ret.t, items: pet.ret.items } : null, alert: pet.alert ? pet.alert.kind : null },
        animals: animals.map((a) => ({ kind: a.kind, x: Math.round(a.x), y: Math.round(a.y), state: a.state, hp: a.hp })),
        hidden: !!hidden, tracks: tracks.length, wolfCd,
        arrows: arrows.length,
        fishing: F ? { phase: F.phase, wait: F.wait, fish: F.fish, prog: F.prog, pos: F.pos, zc: F.zc, zh: F.zh, kind: F.kind } : null,
        hint: lastHint || null,
      };
    },
  };
  /* 다른 섹터·검수에서 쓰는 짧은 훅 */
  /** 플레이어 기준 (dx,dy) px 떨어진 곳에 동물을 놓는다: G.debug.spawn('wolf'|'deer'|'duck'|…, dx, dy) */
  G.debug.spawn = function (kind, dx, dy) {
    if (!ready || !G.ANIMALS[kind]) return null;
    const a = makeAnimal(kind, P.x + (dx == null ? 60 : dx), P.y + (dy || 0));
    return { kind: a.kind, x: a.x, y: a.y };
  };
  /** 시간을 밤 10시로 */
  if (typeof G.debug.night !== 'function') G.debug.night = function () { if (G.state) G.state.time.minutes = 22 * 60; };
})();
