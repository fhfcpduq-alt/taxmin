/* 게임플레이 섹터 테스트 전용 간이 월드(stub). 실제 js/world.js 가 없을 때만 tools/game_stub.html 에서 쓴다.
 * SPEC 4장 계약의 함수 이름·형식만 흉내 낸다. 그림은 단색 사각형.
 */
(function () {
  'use strict';
  const G = window.G;
  const T = G.T, TILE = 16;
  const W = 40, H = 30;
  const DOOR = { tx: 20, ty: 18 };
  let island = null, home = null, nodes = [], fxLog = [], shakeAmt = 0;
  const cam = { x: 0, y: 0 };
  let target = { x: 0, y: 0 };

  function buildIsland() {
    const tiles = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const e = Math.min(x, y, W - 1 - x, H - 1 - y);
      let t = e < 2 ? T.DEEP : e < 4 ? T.SEA : e < 6 ? T.SAND : T.GRASS;
      if (t === T.GRASS && x >= 28 && y < 16) t = T.FOREST;
      if (t === T.GRASS && x < 12 && y >= 18) t = T.ROCK;
      if (x >= 10 && x <= 13 && y >= 8 && y <= 10) t = T.POND;
      tiles[y * W + x] = t;
    }
    return { id: 'island', w: W, h: H, tiles };
  }
  function buildHome() {
    const r = G.HOMES[G.state.home.tier].room;
    const w = r.w + 2, h = r.h + 3;
    const tiles = new Uint8Array(w * h).fill(T.WALL);
    for (let y = 2; y <= r.h + 1; y++) for (let x = 1; x <= r.w; x++) tiles[y * w + x] = T.FLOOR;
    tiles[(r.h + 2) * w + 1 + Math.floor(r.w / 2)] = T.FLOOR;
    return { id: 'home', w, h, tiles };
  }
  const NODE_LIST = [
    ['branch', 22, 21], ['branch', 23, 22], ['pebble', 18, 21], ['tallgrass', 17, 22], ['bush_berry', 24, 20],
    ['tree_pine', 26, 21], ['tree_broad', 27, 23], ['rock', 15, 21], ['ore', 14, 23], ['mushroom', 25, 23],
    ['flower', 16, 20], ['shell', 20, 24], ['tree_palm', 22, 24], ['crate', 24, 24], ['driftwood', 18, 24],
  ];

  const world = (G.world = {
    DEFAULT_SEED: 7, cur: 'island', map: null, nodes, cam,
    init(state) {
      island = buildIsland(); home = buildHome();
      nodes.length = 0;
      for (const [type, tx, ty] of NODE_LIST) nodes.push({ type, tx, ty, hp: G.NODES[type].hp, empty: false });
      if (state.home.tx == null) { state.home.tx = DOOR.tx; state.home.ty = DOOR.ty; }
      if (state.player.x == null) { state.player.x = DOOR.tx * 16 + 8; state.player.y = (DOOR.ty + 2) * 16 + 12; }
      if (state.pet.x == null) { state.pet.x = state.player.x - 16; state.pet.y = state.player.y + 2; }
      world.cur = state.player.map === 'home' ? 'home' : 'island';
      world.map = world.cur === 'home' ? home : island;
      fxLog.length = 0;
    },
    setMap(id) { world.cur = id; world.map = id === 'home' ? home : island; },
    rebuildHome() { home = buildHome(); if (world.cur === 'home') world.map = home; },
    tile(tx, ty) { const m = world.map; return tx < 0 || ty < 0 || tx >= m.w || ty >= m.h ? T.VOID : m.tiles[ty * m.w + tx]; },
    isWater(tx, ty) { const t = world.tile(tx, ty); return t === T.DEEP || t === T.SEA || t === T.POND; },
    waterKind(tx, ty) { const t = world.tile(tx, ty); return t === T.POND ? 'pond' : t === T.DEEP || t === T.SEA ? 'sea' : null; },
    waterDist() { return 80; },
    homeDoor() { return { tx: DOOR.tx, ty: DOOR.ty }; },
    homeExit() { const r = G.HOMES[G.state.home.tier].room; return { tx: 1 + Math.floor(r.w / 2), ty: r.h + 2 }; },
    homeRect() { const h = G.HOMES[G.state.home.tier]; return { tx: DOOR.tx - Math.floor(h.fw / 2), ty: DOOR.ty - h.fh, w: h.fw, h: h.fh }; },
    solidTile(tx, ty) {
      const t = world.tile(tx, ty);
      if (t === T.VOID || t === T.WALL || world.isWater(tx, ty)) return true;
      if (world.cur === 'island') {
        const n = world.nodeAt(tx, ty);
        if (n && G.NODES[n.type].solid) return true;
        const r = world.homeRect();
        if (tx >= r.tx && tx < r.tx + r.w && ty >= r.ty && ty < r.ty + r.h) return true;
      }
      const o = world.placedAt(tx, ty);
      if (o && G.FURN[o.id].solid) return true;
      return false;
    },
    blocked(cx, cy, r) {
      const x0 = Math.floor((cx - r) / TILE), x1 = Math.floor((cx + r - 0.01) / TILE);
      const y0 = Math.floor((cy - r) / TILE), y1 = Math.floor((cy + r - 0.01) / TILE);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (world.solidTile(x, y)) return true;
      return false;
    },
    move(ent, dx, dy, r) {
      const res = { hitX: false, hitY: false };
      if (dx) { if (!world.blocked(ent.x + dx, ent.y - r, r)) ent.x += dx; else res.hitX = true; }
      if (dy) { if (!world.blocked(ent.x, ent.y - r + dy, r)) ent.y += dy; else res.hitY = true; }
      return res;
    },
    facingTile(px, py, dir) {
      const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir] || [0, 1];
      return { tx: Math.floor(px / TILE) + d[0], ty: Math.floor((py - 4) / TILE) + d[1] };
    },
    spawnPoint(keys, avoid, minDist) {
      for (let i = 0; i < 60; i++) {
        const tx = (Math.random() * W) | 0, ty = (Math.random() * H) | 0;
        const t = island.tiles[ty * W + tx];
        if (!keys.some((k) => T[k] === t)) continue;
        const x = tx * 16 + 8, y = ty * 16 + 12;
        if (avoid && Math.hypot(x - avoid.x, y - avoid.y) < minDist) continue;
        if (world.cur === 'island' && world.blocked(x, y - 4, 4)) continue;
        return { x, y };
      }
      return null;
    },
    nodeAt(tx, ty) { if (world.cur !== 'island') return null; return nodes.find((n) => n.tx === tx && n.ty === ty) || null; },
    hitNode(node) { fxLog.push('hit:' + node.type); },
    harvestNode(node) {
      const def = G.NODES[node.type];
      if (def.keep) node.empty = true; else nodes.splice(nodes.indexOf(node), 1);
      G.state.res[node.tx + ',' + node.ty] = G.state.time.day + def.respawn;
    },
    newDay() {},
    canPlace() { return true; },
    place(id, tx, ty) {
      const o = { id, tx, ty };
      G.state.placed[world.cur].push(o);
      G.bus.emit('placed', o); G.stat('place'); G.quests.check();
      return o;
    },
    unplace(o) { const l = G.state.placed[world.cur]; const i = l.indexOf(o); if (i < 0) return false; l.splice(i, 1); return true; },
    placedAt(tx, ty) {
      for (const o of G.state.placed[world.cur] || []) {
        const d = G.FURN[o.id];
        if (tx >= o.tx && tx < o.tx + d.w && ty >= o.ty && ty < o.ty + d.h) return o;
      }
      return null;
    },
    furnOfKind(kind) {
      return (G.state.placed[world.cur] || []).filter((o) => G.FURN[o.id].kind === kind)
        .map((o) => ({ obj: o, def: G.FURN[o.id], cx: (o.tx + G.FURN[o.id].w / 2) * 16, cy: (o.ty + G.FURN[o.id].h / 2) * 16 }));
    },
    nearestOfKind(kind, px, py) {
      let best = null;
      for (const f of world.furnOfKind(kind)) {
        const dist = Math.hypot(f.cx - px, f.cy - py);
        if (!best || dist < best.dist) best = { obj: f.obj, def: f.def, dist };
      }
      return best;
    },
    nearFurn(id, px, py, rt) {
      return (G.state.placed[world.cur] || []).some((o) => o.id === id && Math.hypot((o.tx + 0.5) * 16 - px, (o.ty + 0.5) * 16 - py) <= rt * 16);
    },
    fx: { spawn(type) { fxLog.push(type); if (fxLog.length > 400) fxLog.shift(); } },
    fxLog,
    shake(a) { shakeAmt = a; },
    setCameraTarget(x, y) { target = { x, y }; },
    update() {
      const m = world.map; if (!m) return;
      const vw = G.view.w, vh = G.view.h;
      let cx = target.x - vw / 2, cy = target.y - vh / 2;
      const mw = m.w * 16, mh = m.h * 16;
      cx = mw <= vw ? (mw - vw) / 2 : Math.max(0, Math.min(mw - vw, cx));
      cy = mh <= vh ? (mh - vh) / 2 : Math.max(0, Math.min(mh - vh, cy));
      cam.x = Math.round(cx); cam.y = Math.round(cy);
    },
    render(ctx) {
      const m = world.map; if (!m) return;
      const P = G.PAL;
      const COL = [P.abyss, P.sea, P.sand, P.green, P.mgreen, P.stone, P.aqua, P.tan, P.dbrown, P.ink];
      ctx.save();
      ctx.translate(-cam.x, -cam.y);
      for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
        ctx.fillStyle = COL[m.tiles[y * m.w + x]];
        ctx.fillRect(x * 16, y * 16, 16, 16);
      }
      const list = [];
      const push = (sy, fn) => list.push({ sy, fn });
      if (world.cur === 'island') {
        const r = world.homeRect();
        push((r.ty + r.h) * 16, (c) => { c.fillStyle = P.khaki; c.fillRect(r.tx * 16, r.ty * 16, r.w * 16, r.h * 16); c.fillStyle = P.bark; c.fillRect(DOOR.tx * 16 + 3, (DOOR.ty - 1) * 16, 10, 16); });
        for (const n of nodes) {
          const d = G.NODES[n.type];
          const name = n.empty && d.emptySprite ? d.emptySprite : d.sprite;
          push((n.ty + 1) * 16 - 2, (c) => G.sprites.draw(c, name, n.tx * 16 + 8, (n.ty + 1) * 16));
        }
      }
      for (const o of G.state.placed[world.cur] || []) {
        const d = G.FURN[o.id];
        push(d.kind === 'floor' || !d.solid ? -1e6 : (o.ty + d.h) * 16, (c) => G.sprites.draw(c, d.sprite, o.tx * 16, (o.ty + d.h) * 16, Math.floor(performance.now() / 150)));
      }
      if (G.mode !== 'title' && G.game && G.game.draw) G.game.draw(push);
      if (G.ui && G.ui.draw) G.ui.draw(push);
      list.sort((a, b) => a.sy - b.sy);
      for (const it of list) it.fn(ctx);
      ctx.restore();
      const dk = G.time.darkness();
      if (dk > 0) { ctx.fillStyle = 'rgba(20,24,60,' + (0.55 * dk) + ')'; ctx.fillRect(0, 0, G.view.w, G.view.h); }
    },
  });
})();
