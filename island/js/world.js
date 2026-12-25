/* 모닥불 섬 — world.js
 * 월드 섹터: 섬 생성(시드 고정), 지형 굽기(오프스크린), 카메라, 충돌, 자원 노드, 가구 배치,
 * y정렬 렌더, 파티클, 조명, 날씨, 실내 맵. 계약은 SPEC.md 4장.
 */
(function () {
  'use strict';
  const G = window.G;
  const U = G.util, PAL = G.PAL, T = G.T, TS = G.TILE;
  const MW = 72, MH = 56, PW = MW * TS, PH = MH * TS; // 섬 크기(칸/px)
  const NF = 4, FRAME_T = 0.27; // 물결 프레임 수·프레임 길이(초)
  const S_NODE = 1, S_FURN = 2, S_STUMP = 4; // 충돌 격자 비트
  const WALK = [];
  WALK[T.SAND] = WALK[T.GRASS] = WALK[T.FOREST] = WALK[T.ROCK] = WALK[T.FLOOR] = true;

  const W = (G.world = { DEFAULT_SEED: 1207, cur: 'island', map: null, nodes: [], cam: { x: 0, y: 0 } });

  /* ───────── 색(Uint32, 리틀 엔디언 ABGR) ───────── */
  const C = {};
  for (const k in PAL) {
    const h = PAL[k];
    const r = parseInt(h.slice(1, 3), 16), g = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16);
    C[k] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
  }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

  /* ───────── 노이즈 ───────── */
  function makeNoise(seed) {
    const rnd = U.mulberry32(seed);
    const S = 64, lat = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) lat[i] = rnd();
    function v(x, y) {
      const xi = Math.floor(x), yi = Math.floor(y);
      let fx = x - xi, fy = y - yi;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      const x0 = xi & 63, x1 = (xi + 1) & 63, y0 = (yi & 63) * S, y1 = ((yi + 1) & 63) * S;
      const a = lat[y0 + x0], b = lat[y0 + x1], c = lat[y1 + x0], d = lat[y1 + x1];
      const top = a + (b - a) * fx;
      return top + (c + (d - c) * fx - top) * fy;
    }
    function fbm(x, y, oct) {
      let s = 0, amp = 1, tot = 0;
      for (let k = 0; k < oct; k++) { s += v(x, y) * amp; tot += amp; amp *= 0.5; x = x * 2 + 13.7; y = y * 2 + 7.3; }
      return s / tot;
    }
    return { v, fbm };
  }

  /* 4방향 연결 성분 */
  function label(mask, want) {
    const n = MW * MH, comp = new Int32Array(n).fill(-1), sizes = [], q = new Int32Array(n);
    for (let s = 0; s < n; s++) {
      if (mask[s] !== want || comp[s] >= 0) continue;
      const id = sizes.length;
      let h = 0, t = 0, cnt = 0;
      q[t++] = s; comp[s] = id;
      while (h < t) {
        const i = q[h++], x = i % MW, y = (i / MW) | 0;
        cnt++;
        if (x > 0 && mask[i - 1] === want && comp[i - 1] < 0) { comp[i - 1] = id; q[t++] = i - 1; }
        if (x < MW - 1 && mask[i + 1] === want && comp[i + 1] < 0) { comp[i + 1] = id; q[t++] = i + 1; }
        if (y > 0 && mask[i - MW] === want && comp[i - MW] < 0) { comp[i - MW] = id; q[t++] = i - MW; }
        if (y < MH - 1 && mask[i + MW] === want && comp[i + MW] < 0) { comp[i + MW] = id; q[t++] = i + MW; }
      }
      sizes.push(cnt);
    }
    return { comp, sizes };
  }

  /* 칸 단위 부호 거리장: 안쪽(mask=1) 음수, 바깥 양수. 경계가 칸 모서리에서 0이 되도록 0.5를 뺀다 */
  const SD_R = 7;
  const SD_OFF = (function () {
    const a = [];
    for (let dy = -SD_R; dy <= SD_R; dy++) for (let dx = -SD_R; dx <= SD_R; dx++) {
      const d = Math.hypot(dx, dy);
      if (d > 0 && d <= SD_R) a.push([dx, dy, d]);
    }
    a.sort((p, q) => p[2] - q[2]);
    return a;
  })();
  function sdf(mask) {
    const out = new Float32Array(MW * MH);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const i = y * MW + x, me = mask[i] ? 1 : 0;
      let best = SD_R;
      for (let k = 0; k < SD_OFF.length; k++) {
        const o = SD_OFF[k], nx = x + o[0], ny = y + o[1];
        const v = nx < 0 || ny < 0 || nx >= MW || ny >= MH ? 0 : (mask[ny * MW + nx] ? 1 : 0);
        if (v !== me) { best = o[2]; break; }
      }
      out[i] = me ? -(best - 0.5) : best - 0.5;
    }
    return out;
  }
  function sampF(F, px, py) {
    const u = px / TS - 0.5, v = py / TS - 0.5;
    let x0 = Math.floor(u), y0 = Math.floor(v);
    const fx = u - x0, fy = v - y0;
    let x1 = x0 + 1, y1 = y0 + 1;
    x0 = U.clamp(x0, 0, MW - 1); x1 = U.clamp(x1, 0, MW - 1); y0 = U.clamp(y0, 0, MH - 1); y1 = U.clamp(y1, 0, MH - 1);
    const a = F[y0 * MW + x0], b = F[y0 * MW + x1], c = F[y1 * MW + x0], d = F[y1 * MW + x1];
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
  }

  /* ═════════ 섬 생성 ═════════ */
  function genIsland(seed) {
    seed = seed | 0;
    const N = makeNoise((seed ^ 0x2f6e2b1) >>> 0);
    const rnd = U.mulberry32((seed * 7919 + 13) >>> 0);
    const n = MW * MH;
    const land = new Uint8Array(n);
    const cx = MW / 2 + (rnd() - 0.5) * 3, cy = MH / 2 - 0.5 + (rnd() - 0.5) * 2;
    const ox = rnd() * 50, oy = rnd() * 50;
    // 1) 땅 모양: 타원 + 방향별 반지름 변조 + 2D 노이즈 → 만과 곶
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const dx = (x + 0.5 - cx) / (MW / 2 - 5), dy = (y + 0.5 - cy) / (MH / 2 - 5);
      const d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      const rad = 0.83 + (N.fbm(ox + 5 + Math.cos(a) * 1.7, oy + 5 + Math.sin(a) * 1.7, 2) - 0.5) * 0.75;
      let e = rad - d + (N.fbm(ox + x / 8.5, oy + y / 8.5, 3) - 0.5) * 0.7;
      const bd = Math.min(x, y, MW - 1 - x, MH - 1 - y);
      if (bd < 7) e -= (7 - bd) * 0.1;
      land[y * MW + x] = e > 0 && bd >= 4 ? 1 : 0;
    }
    // 2) 다듬기: 삐죽한 한 칸·구멍 제거
    for (let it = 0; it < 2; it++) {
      const src = land.slice();
      for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) {
        const i = y * MW + x;
        let c = 0;
        for (let oy2 = -1; oy2 <= 1; oy2++) for (let ox2 = -1; ox2 <= 1; ox2++) if (ox2 || oy2) c += src[i + oy2 * MW + ox2];
        if (src[i] && c <= 2) land[i] = 0; else if (!src[i] && c >= 6) land[i] = 1;
      }
    }
    // 3) 성분 정리: 가장 큰 땅 = 본섬, 아주 작은 조각은 지우고, 갇힌 물은 메운다
    let lab = label(land, 1);
    let mainId = 0;
    for (let k = 1; k < lab.sizes.length; k++) if (lab.sizes[k] > lab.sizes[mainId]) mainId = k;
    const main = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (!land[i]) continue;
      if (lab.comp[i] === mainId) main[i] = 1;
      else if (lab.sizes[lab.comp[i]] < 5) land[i] = 0;
    }
    const wl = label(land, 0), border = {};
    for (let x = 0; x < MW; x++) { border[wl.comp[x]] = 1; border[wl.comp[(MH - 1) * MW + x]] = 1; }
    for (let i = 0; i < n; i++) if (!land[i] && !border[wl.comp[i]]) { land[i] = 1; main[i] = 1; }

    const sdCoast0 = sdf(land); // 음수 = 땅
    const dSea = new Float32Array(n);
    for (let i = 0; i < n; i++) dSea[i] = land[i] ? -sdCoast0[i] + 0.5 : 0;
    let x0 = MW, x1 = 0, y0 = MH, y1 = 0;
    for (let i = 0; i < n; i++) if (main[i]) {
      const x = i % MW, y = (i / MW) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const bw = x1 - x0, bh = y1 - y0;

    // 4) 캠프 터(문 타일): 남쪽 해변 근처, 주변이 넉넉한 땅
    function campOK(x, y) {
      for (let yy = y - 5; yy <= y + 3; yy++) for (let xx = x - 4; xx <= x + 4; xx++) {
        if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) return false;
        const i = yy * MW + xx;
        if (!main[i] || dSea[i] < 1.5) return false;
      }
      return true;
    }
    let door = null, bestScore = 1e9;
    const prefX = x0 + bw * 0.47;
    for (let x = Math.round(x0 + bw * 0.3); x <= Math.round(x0 + bw * 0.66); x++) {
      for (let y = y1; y > cy; y--) {
        if (!campOK(x, y)) continue;
        let k = 1;
        while (k <= 10 && y + k < MH && land[(y + k) * MW + x]) k++;
        if (k > 10) continue; // 바로 남쪽에 바다가 있어야 한다
        const sc = Math.abs(x - prefX) + (y1 - y) * 0.6 + Math.abs(k - 6) * 0.8;
        if (sc < bestScore) { bestScore = sc; door = { tx: x, ty: y }; }
        break;
      }
    }
    if (!door) {
      let bd = 1e9;
      for (let y = 6; y < MH - 6; y++) for (let x = 6; x < MW - 6; x++) {
        if (!campOK(x, y)) continue;
        const d = Math.hypot(x - prefX, y - (y1 - 8));
        if (d < bd) { bd = d; door = { tx: x, ty: y }; }
      }
    }
    if (!door) door = { tx: Math.round(cx), ty: Math.round(cy) + 4 };

    // 5) 지형 종류
    const tiles = new Uint8Array(n), meadow = new Uint8Array(n);
    const blob = (x, y, ax, ay, r, sx, k) => {
      const d = Math.hypot((x - ax) / (sx || 1), y - ay);
      return d < r * (0.72 + N.fbm(x / 6 + k, y / 6 + k * 1.7, 2) * 0.56);
    };
    const A = { // 구역 중심(본섬 범위 기준)
      rock: [x0 + bw * 0.76, y0 + bh * 0.27],
      pond: [x0 + bw * 0.585, y0 + bh * 0.47],
      pond2: [x0 + bw * 0.2, y0 + bh * 0.56],
      mead: [x0 + bw * 0.77, y0 + bh * 0.67],
      grove: [x0 + bw * 0.5, y0 + bh * 0.16],
    };
    if (Math.hypot(A.pond[0] - door.tx, A.pond[1] - door.ty) < 10) A.pond[1] -= 4;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const i = y * MW + x;
      if (!land[i]) continue;
      const beach = 1.45 + 1.5 * N.v(x / 6 + 70, y / 6 + 70) + (y > cy + 5 ? 0.8 : 0);
      let t = dSea[i] <= beach ? T.SAND : T.GRASS;
      if (main[i]) {
        const wn = 1 - (x - x0) / bw, nn = 1 - (y - y0) / bh;
        const fs = wn * 0.9 + nn * 0.22 + (N.fbm(x / 7 + 90, y / 7 + 90, 2) - 0.5) * 0.55;
        const inMead = blob(x, y, A.mead[0], A.mead[1], 8, 1.25, 33);
        if (t === T.GRASS) {
          if (fs > 0.8 || blob(x, y, A.grove[0], A.grove[1], 5.5, 1.5, 21)) t = T.FOREST;
          if (inMead) { t = T.GRASS; meadow[i] = 1; }
        }
        if (blob(x, y, A.rock[0], A.rock[1], 9, 1.15, 55) && (t !== T.SAND || blob(x, y, A.rock[0], A.rock[1], 6.5, 1.15, 55))) { t = T.ROCK; meadow[i] = 0; }
        if (dSea[i] > 3.6 && t !== T.ROCK) {
          if (blob(x, y, A.pond[0], A.pond[1], 3.5, 1.35, 77) || blob(x, y, A.pond2[0], A.pond2[1], 2.4, 1.2, 99)) { t = T.POND; meadow[i] = 0; }
        }
        // 캠프 공터
        if (Math.hypot(x - door.tx, y - (door.ty - 0.5)) <= 5.4 && t !== T.SAND) { t = T.GRASS; meadow[i] = 0; }
      }
      tiles[i] = t;
    }
    // 연못이 너무 작으면(1~2칸) 풀로
    {
      const pm = new Uint8Array(n);
      for (let i = 0; i < n; i++) pm[i] = tiles[i] === T.POND ? 1 : 0;
      const pl = label(pm, 1);
      for (let i = 0; i < n; i++) if (pm[i] && pl.sizes[pl.comp[i]] < 5) tiles[i] = T.GRASS;
    }
    // 바다 2단
    for (let i = 0; i < n; i++) {
      if (land[i]) continue;
      const x = i % MW, y = (i / MW) | 0;
      tiles[i] = sdCoast0[i] + 0.5 > 3.4 + (N.v(x / 5 + 11, y / 5 + 4) - 0.5) * 1.2 ? T.DEEP : T.SEA;
    }
    // 6) 걸어서 갈 수 있는 곳
    const reach = new Uint8Array(n);
    {
      const q = new Int32Array(n);
      let h = 0, t = 0;
      const s = door.ty * MW + door.tx;
      reach[s] = 1; q[t++] = s;
      while (h < t) {
        const i = q[h++], x = i % MW;
        const nb = [x > 0 ? i - 1 : -1, x < MW - 1 ? i + 1 : -1, i - MW, i + MW];
        for (const j of nb) if (j >= 0 && j < n && !reach[j] && WALK[tiles[j]]) { reach[j] = 1; q[t++] = j; }
      }
    }
    // 7) 렌더용 거리장
    const mk = (fn) => { const m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = fn(tiles[i], i) ? 1 : 0; return m; };
    const f = {
      coast: sdCoast0,
      grass: sdf(mk((t) => t === T.GRASS || t === T.FOREST || t === T.POND)),
      forest: sdf(mk((t) => t === T.FOREST)),
      rock: sdf(mk((t) => t === T.ROCK)),
      pond: sdf(mk((t) => t === T.POND)),
      mead: sdf(meadow),
    };
    const byType = {};
    for (let i = 0; i < n; i++) (byType[tiles[i]] = byType[tiles[i]] || []).push(i);
    // 연못에서 3칸 안의 칸(오리 서식지용)
    const pondNear = new Uint8Array(n);
    for (const i of byType[T.POND] || []) {
      const x = i % MW, y = (i / MW) | 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const xx = x + dx, yy = y + dy;
        if (dx * dx + dy * dy <= 9 && xx >= 0 && yy >= 0 && xx < MW && yy < MH) pondNear[yy * MW + xx] = 1;
      }
    }
    const I = { seed, noise: N, tiles, meadow, reach, dSea, door, f, byType, pondNear, pondBy: {}, zones: A, bbox: { x0, y0, x1, y1 } };
    I.nodeDefs = genNodes(I);
    I.bottleDefs = genBottles(I);
    return I;
  }

  /* ───────── 유리병 편지 4곳(시드 고정) ─────────
   * 북쪽 해변 끝 · 동쪽 곶 · 서쪽 해변 끝 · 바위 언덕 안쪽. 캠프 문에서 18칸 이상, 서로 15칸 이상,
   * 걸어서 갈 수 있고 다른 노드와 겹치지 않으며 나무에 가려지지 않는 칸.
   */
  const BOTTLE_DOOR = 18, BOTTLE_GAP = 15, BOTTLE_TOP = 48, BOTTLE_DAYS = [1, 2, 3, 5];
  function genBottles(I) {
    if (!G.NODES.bottle) return [];
    const n = MW * MH, tiles = I.tiles, door = I.door, bb = I.bbox;
    const occ = new Uint8Array(n); // 1 노드, 2 나무
    for (const nd of I.nodeDefs) occ[nd.ty * MW + nd.tx] = nd.type.indexOf('tree_') === 0 ? 2 : 1;
    const mx = (bb.x0 + bb.x1) / 2, my = (bb.y0 + bb.y1) / 2;
    const doorD = (x, y) => Math.hypot(x - door.tx, y - door.ty);
    const ok = (x, y) => {
      if (x < 2 || y < 4 || x >= MW - 2 || y >= MH - 4) return false;
      const i = y * MW + x, t = tiles[i];
      if (!I.reach[i] || occ[i] || (t !== T.SAND && t !== T.GRASS && t !== T.ROCK)) return false;
      if (doorD(x, y) < BOTTLE_DOOR) return false;
      for (let dy = 1; dy <= 3; dy++) for (let dx = -1; dx <= 1; dx++) if (occ[(y + dy) * MW + x + dx] === 2) return false; // 나무 뒤는 피한다
      return true;
    };
    // 해변 자리는 물가에서 한 칸 들어온 마른 모래를 좋아한다(파도에 떠밀려 온 느낌)
    const shore = (i) => -Math.abs(I.dSea[i] - 2) * 0.6;
    const slots = [
      { name: 'north', t: T.SAND, sc: (x, y, i) => -y - Math.abs(x - mx) * 0.12 + shore(i) },
      { name: 'east', t: T.SAND, sc: (x, y, i) => x - Math.abs(y - my) * 0.12 + shore(i) },
      { name: 'west', t: T.SAND, sc: (x, y, i) => -x - Math.abs(y - my) * 0.12 + shore(i) },
      { name: 'rock', t: T.ROCK, sc: (x, y, i) => -I.f.rock[i] * 2 + doorD(x, y) * 0.1 }, // 바위 지대 한가운데
    ];
    const cand = slots.map((s) => {
      let l = [];
      for (const i of I.byType[s.t] || []) {
        const x = i % MW, y = (i / MW) | 0;
        if (ok(x, y)) l.push({ x, y, sc: s.sc(x, y, i), dry: s.t !== T.SAND || I.dSea[i] >= 1.9 });
      }
      const dry = l.filter((c) => c.dry); // 파도가 닿는 물가 첫 칸은 피한다(병이 물 위에 뜬 것처럼 보임)
      if (dry.length) l = dry;
      l.sort((p, q) => q.sc - p.sc || p.y - q.y || p.x - q.x);
      return l.slice(0, BOTTLE_TOP);
    });
    // 서로 15칸 이상 떨어지면서 순위 합이 가장 작은 조합
    let best = null, bestSum = 1e9;
    const pick = [];
    const dfs = (k, sum) => {
      if (k === slots.length) { bestSum = sum; best = pick.slice(0, k); return; }
      const l = cand[k];
      for (let r = 0; r < l.length && sum + r < bestSum; r++) {
        const c = l[r];
        let good = true;
        for (let j = 0; j < k; j++) if (Math.hypot(c.x - pick[j].x, c.y - pick[j].y) < BOTTLE_GAP) { good = false; break; }
        if (!good) continue;
        pick[k] = c;
        dfs(k + 1, sum + r);
      }
    };
    dfs(0, 0);
    if (!best) {
      // 지형이 유난한 시드: 조건에 맞는 칸 가운데 서로 가장 먼 곳부터 고른다
      const all = [];
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (ok(x, y)) all.push({ x, y });
      best = [];
      for (let k = 0; k < slots.length && all.length; k++) {
        let bc = null, bd = -1;
        for (const c of all) {
          let d = doorD(c.x, c.y);
          for (const b of best) d = Math.min(d, Math.hypot(c.x - b.x, c.y - b.y) * 1.2);
          if (d > bd) { bd = d; bc = c; }
        }
        best.push(bc);
      }
    }
    // 문에서 가까운 자리부터 1·2·3·5일째 아침에 하나씩 떠밀려 온다
    const sites = best.map((c, k) => ({ type: 'bottle', tx: c.x, ty: c.y, v: k, slot: slots[k].name }));
    sites.sort((p, q) => doorD(p.tx, p.ty) - doorD(q.tx, q.ty) || p.v - q.v);
    sites.forEach((b, k) => { b.day = BOTTLE_DAYS[Math.min(k, BOTTLE_DAYS.length - 1)]; });
    return sites;
  }

  /* ───────── 자원 배치(시드 고정) ───────── */
  const MAX_HOME = { fw: 5, fh: 3 };
  function genNodes(I) {
    const rnd = U.mulberry32((I.seed * 31 + 77) >>> 0);
    const n = MW * MH, tiles = I.tiles, door = I.door, N = I.noise;
    const occ = new Uint8Array(n); // 1 노드, 2 단단한 노드
    const list = [];
    const campD = (x, y) => Math.hypot(x - door.tx, y - door.ty);
    const free = (x, y) => {
      if (x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1) return false;
      const i = y * MW + x;
      if (!I.reach[i] || occ[i]) return false;
      if (campD(x, y) <= 4.6) return false;
      if (Math.abs(x - door.tx) <= 1 && y > door.ty && y <= door.ty + 5) return false; // 문 앞길
      return true;
    };
    const solidOK = (x, y) => {
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        if (!ox && !oy) continue;
        const j = (y + oy) * MW + x + ox;
        if (occ[j] === 2) return false;
      }
      return true;
    };
    const add = (type, x, y) => {
      const def = G.NODES[type];
      if (def.solid && !solidOK(x, y)) return false;
      occ[y * MW + x] = def.solid ? 2 : 1;
      list.push({ type, tx: x, ty: y });
      return true;
    };
    const order = new Int32Array(n);
    for (let i = 0; i < n; i++) order[i] = i;
    for (let i = n - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; const t = order[i]; order[i] = order[j]; order[j] = t; }
    const pick = (table) => { let r = rnd(); for (let k = 0; k < table.length; k += 2) { r -= table[k + 1]; if (r < 0) return table[k]; } return null; };
    for (let oi = 0; oi < n; oi++) {
      const i = order[oi], x = i % MW, y = (i / MW) | 0, t = tiles[i];
      if (!WALK[t] || !free(x, y)) continue;
      let type = null;
      if (t === T.FOREST) {
        const k = N.v(x / 8 + 3, y / 8 + 40); // 솔숲/참나무숲 섞임
        const pine = 0.46 * (k > 0.5 ? 0.75 : 0.3), broad = 0.46 - pine;
        type = pick(['tree_pine', pine, 'tree_broad', broad, 'mushroom', 0.04, 'branch', 0.045, 'tallgrass', 0.02, 'bush_berry', 0.016]);
      } else if (t === T.GRASS) {
        type = I.meadow[i]
          ? pick(['flower', 0.17, 'tallgrass', 0.07, 'bush_berry', 0.012, 'branch', 0.006])
          : pick(['tallgrass', 0.06, 'flower', 0.02, 'bush_berry', 0.02, 'branch', 0.024, 'pebble', 0.012, 'tree_broad', 0.014, 'tree_pine', 0.007]);
      } else if (t === T.ROCK) {
        type = pick(['rock', 0.17, 'ore', 0.055, 'pebble', 0.06]);
      } else if (t === T.SAND) {
        const near = I.dSea[i] < 1.8;
        type = near ? pick(['shell', 0.06, 'driftwood', 0.03, 'pebble', 0.012]) : pick(['tree_palm', 0.075, 'shell', 0.025, 'driftwood', 0.015, 'pebble', 0.015]);
      }
      if (type) add(type, x, y);
    }
    // 첫날 캠프 근처 보장 (12칸 안)
    const want = { branch: 8, pebble: 6, tallgrass: 11, bush_berry: 3, tree_broad: 2 };
    const ring = [];
    for (let y = door.ty - 10; y <= door.ty + 10; y++) for (let x = door.tx - 10; x <= door.tx + 10; x++) {
      const d = campD(x, y);
      if (d > 5 && d <= 9.5 && x > 0 && y > 0 && x < MW && y < MH && tiles[y * MW + x] === T.GRASS) ring.push([x, y]);
    }
    for (let i = ring.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; const t = ring[i]; ring[i] = ring[j]; ring[j] = t; }
    for (const type in want) {
      let have = 0;
      for (const nd of list) if (nd.type === type && campD(nd.tx, nd.ty) <= 11) have++;
      for (let k = 0; k < ring.length && have < want[type]; k++) {
        const [x, y] = ring[k];
        if (free(x, y) && add(type, x, y)) have++;
      }
    }
    // 길 막힘 복구: 단단한 노드 때문에 못 가는 칸이 생기면 주변 노드를 뺀다
    for (let pass = 0; pass < 6; pass++) {
      const seen = new Uint8Array(n), q = new Int32Array(n);
      let h = 0, t = 0;
      const s = door.ty * MW + door.tx;
      seen[s] = 1; q[t++] = s;
      while (h < t) {
        const i = q[h++];
        for (const j of [i - 1, i + 1, i - MW, i + MW]) if (!seen[j] && WALK[tiles[j]] && occ[j] !== 2) { seen[j] = 1; q[t++] = j; }
      }
      const kill = {};
      let bad = 0;
      for (let i = 0; i < n; i++) {
        if (!I.reach[i] || seen[i] || occ[i] === 2) continue;
        bad++;
        const x = i % MW, y = (i / MW) | 0;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) if (occ[(y + oy) * MW + x + ox] === 2) kill[(x + ox) + ',' + (y + oy)] = 1;
      }
      if (!bad) break;
      for (let k = list.length - 1; k >= 0; k--) {
        const nd = list[k];
        if (kill[nd.tx + ',' + nd.ty]) { occ[nd.ty * MW + nd.tx] = 0; list.splice(k, 1); }
      }
    }
    for (const nd of list) nd.v = (U.hash2(nd.tx, nd.ty, I.seed) * 1000) | 0;
    return list;
  }

  /* ═════════ 지형 굽기 ═════════ */
  const CH = { l: 'lgreen', g: 'green', m: 'mgreen', d: 'dgreen', p: 'pine', w: 'white', k: 'pink', y: 'yellow', o: 'orange', u: 'purple',
    b: 'brown', t: 'tan', s: 'dsand', c: 'cream', e: 'wetsand', S: 'stone', L: 'lstone', D: 'dstone', X: 'ddstone', r: 'red', a: 'aqua', f: 'foam', n: 'sand' };
  const STAMPS = {
    grass: [['l.l', '.m.'], ['.l.', 'm.m'], ['m.m', '.m.'], ['l', 'm'], ['l.', '.l'], ['mm'], ['l..l', '.mm.'], ['.l', 'lm'], ['m'], ['l']],
    flower: [['.w.', 'wyw', '.w.'], ['.k.', 'kyk', '.k.'], ['y'], ['w'], ['.u.', 'uyu', '.u.'], ['k'], ['w.', '.y'], ['.y.', 'yoy', '.y.']],
    forest: [['d.d', '.d.'], ['dd', '.d'], ['p'], ['g.g', '.g.'], ['.b', 'b.'], ['d'], ['pp'], ['g'], ['d..', '.dd']],
    sand: [['sss'], ['ss.', '..s'], ['c'], ['s'], ['cc'], ['s.s'], ['ssss'], ['.s', 's.'], ['c.', '.c']],
    rock: [['m'], ['mg'], ['L'], ['D'], ['d']],
    lily: [['.lll.', 'llllg', 'lllgg', '.ggg.'], ['.lll.', 'lkwlg', 'llkgg', '.ggg.'], ['.ll.', 'lllg', 'llgg', '.gg.'], ['.ll', 'llg', '.g.'], ['.lll.', 'lll.g', 'llggg', '.ggg.']],
  };

  function bakeIsland(I) {
    const N = I.noise, F = I.f;
    const cls = new Uint8Array(PW * PH), lock = new Uint8Array(PW * PH); // 0 바다 1 모래 2 풀 3 숲 4 바위 5 연못 6 바위(윗단)
    const stat = new Uint32Array(PW * PH), cF = new Float32Array(PW * PH);
    const X0 = new Int16Array(PW), X1 = new Int16Array(PW), FX = new Float32Array(PW);
    for (let px = 0; px < PW; px++) {
      const u = px / TS - 0.5;
      let a = Math.floor(u);
      FX[px] = u - a;
      let b = a + 1;
      if (a < 0) a = 0; if (b > MW - 1) b = MW - 1;
      X0[px] = a; X1[px] = b;
    }
    const dcx = I.door.tx * TS + 8, dcy = I.door.ty * TS + 12;
    let a = 0, b = 0, c = 0, d = 0, w00 = 0, w10 = 0, w01 = 0, w11 = 0;
    const S = (Fa) => Fa[a] * w00 + Fa[b] * w10 + Fa[c] * w01 + Fa[d] * w11;

    function rockCol(px, py, upper) {
      // 보로노이 돌판 무늬
      const cs = 12, gx = Math.floor(px / cs), gy = Math.floor(py / cs);
      let d1 = 1e9, d2 = 1e9, id = 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const qx = gx + ox, qy = gy + oy;
        const jx = (qx + 0.12 + U.hash2(qx, qy, 91) * 0.76) * cs, jy = (qy + 0.12 + U.hash2(qx, qy, 92) * 0.76) * cs;
        const dd = Math.hypot(px - jx, (py - jy) * 1.3);
        if (dd < d1) { d2 = d1; d1 = dd; id = qx * 131 + qy * 17; } else if (dd < d2) d2 = dd;
      }
      const h = U.hash2(id, 5, 93);
      if (d2 - d1 < 1.25) return upper ? C.stone : C.dstone;
      if (upper) return h < 0.6 ? C.lstone : C.stone;
      return h < 0.2 ? C.lstone : C.stone;
    }

    /* 1패스: 종류·기본색 */
    for (let py = 0; py < PH; py++) {
      const v = py / TS - 0.5;
      let ya = Math.floor(v);
      const fy = v - ya;
      let yb = ya + 1;
      if (ya < 0) ya = 0; if (yb > MH - 1) yb = MH - 1;
      const ra = ya * MW, rb = yb * MW;
      for (let px = 0; px < PW; px++) {
        const i = py * PW + px, fx = FX[px];
        a = ra + X0[px]; b = ra + X1[px]; c = rb + X0[px]; d = rb + X1[px];
        w00 = (1 - fx) * (1 - fy); w10 = fx * (1 - fy); w01 = (1 - fx) * fy; w11 = fx * fy;
        const bay = BAYER[((py & 3) << 2) | (px & 3)];
        const co0 = S(F.coast);
        if (co0 > 2.4) { cls[i] = 0; cF[i] = co0; stat[i] = C.sea; continue; } // 먼바다
        const wob = (N.v(px / 11, py / 11) - 0.5) * 0.5 + (N.v(px / 4.3 + 17, py / 4.3 + 9) - 0.5) * 0.14;
        const co = co0 + wob;
        cF[i] = co;
        if (co > 0) { cls[i] = 0; stat[i] = C.sea; continue; }
        const wob2 = (N.v(px / 9 + 31.7, py / 9 + 11.3) - 0.5) * 0.44 + (N.v(px / 3.7 + 5, py / 3.7 + 50) - 0.5) * 0.12;
        const po = S(F.pond) + wob2 * 0.7;
        if (po < 0) { cls[i] = 5; cF[i] = po; stat[i] = C.sea; continue; }
        const ro = S(F.rock) + wob2;
        if (ro < 0) {
          const upper = ro < -2.4 + (N.v(px / 13 + 8, py / 13 + 60) - 0.5) * 1.6;
          cls[i] = upper ? 6 : 4;
          stat[i] = rockCol(px, py, upper);
          continue;
        }
        const gr = S(F.grass) - wob2;
        if (gr < 0) {
          const fo = S(F.forest) + (N.v(px / 7 + 80, py / 7 + 14) - 0.5) * 0.5;
          const forest = fo + (N.v(px / 5.2 + 33, py / 4.1 + 61) - 0.5) * 1.1 < 0; // 덩이진 가장자리
          const md = U.clamp(0.5 - S(F.mead) / 1.4, 0, 1);
          let col;
          if (forest) {
            // 숲 바닥: 어두운 풀 + 뭉친 그늘 얼룩
            const n = N.v(px / 23 + 51, py / 23 + 9) * 0.6 + N.v(px / 8 + 4, py / 8 + 33) * 0.4;
            const cl = N.v(px / 6.5 + 70, py / 4.5 + 20);
            col = n < 0.5 && cl > 0.74 - (0.5 - n) * 1.3 ? C.dgreen : n > 0.6 && cl < 0.24 + (n - 0.6) * 0.9 ? C.green : C.mgreen;
            cls[i] = 3;
          } else {
            const n = N.v(px / 27 + 5.5, py / 27 + 9.1) * 0.62 + N.v(px / 9.5 + 40, py / 9.5 + 3) * 0.38 + md * 0.08;
            // 풀: 평평한 초록 + 볕 든 덩이(밝은 얼룩)·그늘 덩이
            const cl = N.v(px / 6.5 + 20, py / 4.5 + 90);
            col = n > 0.55 && cl > 0.76 - (n - 0.55) * 1.1 - md * 0.1 ? C.lgreen : n < 0.45 && cl < 0.22 + (0.45 - n) * 1.0 ? C.mgreen : C.green;
            cls[i] = 2;
            // 문 앞 다져진 흙, 해변으로 난 오솔길
            const ex = (px - dcx) / 22, ey = (py - dcy) / 12;
            const e2 = 1 - Math.sqrt(ex * ex + ey * ey);
            if (e2 > 0 && e2 * 1.7 > bay) { col = e2 > 0.45 && bay > 0.8 ? C.tan : C.khaki; lock[i] = 1; }
            else if (py > dcy) {
              const tr = 0.62 * (1 - Math.abs(px - (dcx + Math.sin(py / 9) * 3)) / 6);
              if (tr > bay) { col = C.khaki; lock[i] = 1; }
            }
          }
          stat[i] = col;
        } else {
          cls[i] = 1;
          let col;
          if (co > -0.4 - 0.1 * bay) col = C.wetsand;
          else if (co > -0.8 && (co + 0.8) / 0.4 > bay) col = C.dsand;
          else {
            const n = N.v(px / 21 + 77, py / 21 + 12) * 0.6 + N.v(px / 7 + 3, py / 7 + 90) * 0.4;
            const li = (n - 0.58) * 4, dk = (0.42 - n) * 4;
            col = li > 0 && Math.min(li, 0.34) > bay ? C.cream : dk > 0 && Math.min(dk, 0.26) > bay ? C.dsand : C.sand;
          }
          stat[i] = col;
        }
      }
    }

    /* 2패스: 가장자리(풀 턱, 바위 벼랑, 연못 둑, 그림자) */
    const isRock = (k) => k === 4 || k === 6;
    for (let py = 3; py < PH - 6; py++) for (let px = 1; px < PW - 1; px++) {
      const i = py * PW + px, k = cls[i];
      if (k === 2 || k === 3) {
        const dn = cls[i + PW], dn2 = cls[i + 2 * PW], up = cls[i - PW], lf = cls[i - 1], rt = cls[i + 1];
        let col = 0;
        if (dn <= 1) col = k === 3 ? C.pine : C.dgreen;
        else if (dn2 <= 1) col = k === 3 ? C.dgreen : C.mgreen;
        else if (up <= 1) col = k === 3 ? C.green : C.lgreen;
        else if (lf <= 1 || rt <= 1) col = k === 3 ? C.dgreen : C.mgreen;
        else if (dn === 5) col = C.dbrown;
        else if (dn2 === 5) col = C.dgreen;
        else if (up === 5 || lf === 5 || rt === 5) col = C.dgreen;
        else if (isRock(up) || isRock(cls[i - 2 * PW])) col = k === 3 ? C.dgreen : C.mgreen;
        if (col) { stat[i] = col; lock[i] = 1; }
      } else if (k === 1) {
        const up = cls[i - PW], up2 = cls[i - 2 * PW];
        if (up === 2 || up === 3 || isRock(up)) { stat[i] = C.dsand; lock[i] = 1; }
        else if ((up2 === 2 || up2 === 3 || isRock(up2)) && ((px + py) & 1)) { stat[i] = C.dsand; lock[i] = 1; }
      } else if (k === 4 || k === 6) {
        const same = (j) => (k === 6 ? cls[j] === 6 : isRock(cls[j]));
        let col = 0;
        if (!same(i + PW)) col = C.ddstone;
        else if (!same(i + 2 * PW) || !same(i + 3 * PW) || (k === 4 && !same(i + 4 * PW))) col = C.dstone;
        else if (!same(i - PW)) col = C.lstone;
        else if (!same(i - 1)) col = C.lstone;
        else if (!same(i + 1)) col = C.dstone;
        else if (k === 4 && (cls[i - PW] === 6 || cls[i - 2 * PW] === 6)) col = C.dstone; // 윗단 아래 그림자
        if (col) { stat[i] = col; lock[i] = 1; }
      }
    }

    /* 3패스: 무늬 도장(풀포기·들꽃·낙엽·잔물결·이끼·연잎) */
    function stamp(x, y, rows, want) {
      for (let j = 0; j < rows.length; j++) for (let k = 0; k < rows[j].length; k++) {
        if (rows[j][k] === '.') continue;
        const xx = x + k, yy = y + j;
        if (xx < 0 || yy < 0 || xx >= PW || yy >= PH) return false;
        const q = yy * PW + xx;
        if (cls[q] !== want || lock[q]) return false;
      }
      for (let j = 0; j < rows.length; j++) for (let k = 0; k < rows[j].length; k++) {
        const ch = rows[j][k];
        if (ch === '.') continue;
        const q = (y + j) * PW + x + k;
        stat[q] = C[CH[ch]];
        if (want === 5) lock[q] = 1;
      }
      return true;
    }
    const CS = 7;
    for (let gy = 0; gy < PH / CS; gy++) for (let gx = 0; gx < PW / CS; gx++) {
      const h = U.hash2(gx, gy, 301), h2 = U.hash2(gx, gy, 302), h3 = U.hash2(gx, gy, 303);
      const x = gx * CS + ((h2 * CS) | 0), y = gy * CS + ((h3 * CS) | 0);
      if (x >= PW - 4 || y >= PH - 4) continue;
      const k = cls[y * PW + x];
      const pk = (arr) => arr[(U.hash2(gx, gy, 304) * arr.length) | 0];
      if (k === 2) {
        const md = U.clamp(0.5 - sampF(F.mead, x, y) / 1.4, 0, 1);
        if (h < md * 0.42) stamp(x, y, pk(STAMPS.flower), 2);
        else if (h < 0.5) stamp(x, y, pk(STAMPS.grass), 2);
        else if (h > 0.985) stamp(x, y, pk(STAMPS.flower), 2);
      } else if (k === 3) {
        if (h < 0.5) stamp(x, y, pk(STAMPS.forest), 3);
      } else if (k === 1) {
        if (h < 0.3 && cF[y * PW + x] < -0.5) stamp(x, y, pk(STAMPS.sand), 1);
      } else if (k === 4 || k === 6) {
        if (h < 0.12) stamp(x, y, pk(STAMPS.rock), k);
      } else if (k === 5) {
        if (h < 0.075 && cF[y * PW + x] < -0.4) stamp(x, y, pk(STAMPS.lily), 5);
      }
    }
    // 모래 위로 번진 풀포기(경계를 부드럽게)
    for (let gy = 0; gy < PH / 5; gy++) for (let gx = 0; gx < PW / 5; gx++) {
      const x = gx * 5 + ((U.hash2(gx, gy, 311) * 5) | 0), y = gy * 5 + ((U.hash2(gx, gy, 312) * 5) | 0);
      if (x < 2 || y < 8 || x >= PW - 3 || y >= PH - 3) continue;
      const q = y * PW + x;
      if (cls[q] !== 1 || cF[q] > -0.9) continue;
      const g = sampF(F.grass, x, y);
      if (g < 0.75 && U.hash2(gx, gy, 313) < 0.6 - g * 0.7) stamp(x, y, U.hash2(gx, gy, 314) < 0.5 ? ['g.g', '.m.'] : ['g', 'm'], 1);
    }

    /* 움직이는 픽셀 목록(바다, 파도가 닿는 모래, 연못) */
    let cnt = 0;
    for (let i = 0; i < PW * PH; i++) { const k = cls[i]; if (k === 0 || (k === 5 && !lock[i]) || (k === 1 && cF[i] > -0.36)) cnt++; }
    const anim = new Int32Array(cnt);
    cnt = 0;
    for (let i = 0; i < PW * PH; i++) { const k = cls[i]; if (k === 0 || (k === 5 && !lock[i]) || (k === 1 && cF[i] > -0.36)) anim[cnt++] = i; }

    const LIGHTER = {};
    LIGHTER[C.aqua] = C.foam; LIGHTER[C.sea] = C.aqua; LIGHTER[C.dsea] = C.sea; LIGHTER[C.deep] = C.dsea;
    function glint(px, py, f, col, dens) {
      const gy = Math.floor(py / 5);
      if (py - gy * 5 !== 2) return col;
      const off = (U.hash2(gy, 7, 3) * 23) | 0;
      const gx = Math.floor((px + off) / 19), lx = px + off - gx * 19;
      const h = U.hash2(gx, gy, 11);
      if (h >= dens) return col;
      const len = 3 + (((h * 977) | 0) % 4), ph = ((h * 7919) | 0) % NF, vis = (f - ph + NF) % NF;
      if (vis < 2 && lx >= 3 + vis && lx < 3 + vis + len) return LIGHTER[col] || col;
      return col;
    }

    // 프레임과 무관한 값(파도 위상·레이스 무늬·수심 띠)은 한 번만 계산
    const aLw = new Float32Array(cnt), aLace = new Float32Array(cnt), aBand = new Uint32Array(cnt), aDens = new Float32Array(cnt);
    for (let q = 0; q < cnt; q++) {
      const i = anim[q], px = i % PW, py = (i / PW) | 0, k = cls[i], cv = cF[i];
      const bay = BAYER[((py & 3) << 2) | (px & 3)];
      if (k === 5) {
        const dp = -cv;
        aBand[q] = dp < 0.2 + 0.16 * bay ? C.aqua : dp < 1.25 + 0.5 * bay ? C.sea : C.dsea;
        aDens[q] = dp > 0.3 ? 0.14 : 0;
        continue;
      }
      aLw[q] = N.v(px / 53 + 3.3, py / 53 + 8.1) * 2 + N.v(px / 17 + 9, py / 17 + 2) * 0.3; // 해안을 따라 조금씩 어긋나는 파도 위상
      aLace[q] = N.v(px / 3.1 + 40, py / 3.1 + 70);
      const cc = cv + (N.v(px / 33 + 12, py / 33 + 40) - 0.5) * Math.min(1.1, cv * 0.55);
      const col = cc < 0.72 + 0.34 * bay ? C.aqua : cc < 2.1 + 0.7 * bay ? C.sea : cc < 3.9 + 0.9 * bay ? C.dsea : C.deep;
      aBand[q] = col; aDens[q] = col === C.deep ? 0.16 : 0.3;
    }
    const frames = [];
    const img = new ImageData(PW, PH), buf = new Uint32Array(img.data.buffer);
    const bakeFrame = (f) => {
      buf.set(stat);
      for (let q = 0; q < cnt; q++) {
        const i = anim[q], k = cls[i], cv = cF[i];
        const py = (i / PW) | 0, px = i - py * PW;
        if (k === 5) { buf[i] = aDens[q] ? glint(px + 7, py + 3, f, aBand[q], aDens[q]) : aBand[q]; continue; } // 연못
        const lw = aLw[q], lace = aLace[q];
        const s = 0.5 + 0.5 * Math.sin(6.2832 * (f / NF + lw));
        const edge = 0.08 - 0.32 * s;
        if (cv < edge) continue; // 물이 닿지 않은 젖은 모래
        const dd = cv - edge;
        if (dd < 0.085 || (dd < 0.17 && lace > 0.56)) { buf[i] = C.foam; continue; }
        if (k === 1) { buf[i] = C.aqua; continue; } // 모래 위로 올라온 얇은 물
        if (cv < 1.4) {
          const s2 = 0.5 + 0.5 * Math.sin(6.2832 * (f / NF + lw + 0.3));
          const d2 = cv - (0.5 + 0.24 * s2);
          if (d2 > -0.055 && d2 < 0.055 && lace > 0.4) { buf[i] = C.foam; continue; }
          const d3 = cv - (1.05 + 0.2 * s);
          if (d3 > -0.04 && d3 < 0.04 && lace > 0.62) { buf[i] = C.foam; continue; }
        }
        buf[i] = glint(px, py, f, aBand[q], aDens[q]);
      }
      const [cv2, cx2] = G.sprites.canvas(PW, PH);
      cx2.putImageData(img, 0, 0);
      frames[f] = cv2;
    };
    // 첫 프레임만 바로 굽고, 나머지 물결 프레임은 잠깐씩 쉬어 가며 굽는다(시작 멈춤 줄이기)
    bakeFrame(0);
    I.frames = frames;
    let nf = 1;
    const more = () => { if (nf < NF) { bakeFrame(nf++); setTimeout(more, 20); } };
    setTimeout(more, 30);
  }

  /* ═════════ 실내 맵 ═════════ */
  function buildHome() {
    const tier = U.clamp(state.home.tier | 0, 0, G.HOMES.length - 1), room = G.HOMES[tier].room;
    const w = room.w + 2, h = room.h + 3;
    const tiles = new Uint8Array(w * h).fill(T.WALL);
    for (let ty = 2; ty <= room.h + 1; ty++) for (let tx = 1; tx <= room.w; tx++) tiles[ty * w + tx] = T.FLOOR;
    const exit = { tx: 1 + Math.floor(room.w / 2), ty: room.h + 2 };
    tiles[exit.ty * w + exit.tx] = T.FLOOR;
    const windows = room.w >= 10 ? [3, room.w - 2] : [room.w - 1];
    const [cv, x] = G.sprites.canvas(w * TS, h * TS);
    const R = (px, py, pw, ph, col) => { x.fillStyle = PAL[col] || col; x.fillRect(px, py, pw, ph); };
    const fi = (state.home.floor | 0) & 3, wi = (state.home.wall | 0) & 3;
    const X0 = TS, X1 = (room.w + 1) * TS, FY0 = 2 * TS, FY1 = (room.h + 2) * TS, RW = room.w * TS, RH = room.h * TS;
    R(0, 0, w * TS, h * TS, 'ink');
    // 바깥 벽 두께(위에서 본 벽 윗면)
    const trim = ['tan', 'dbrown', 'khaki', 'pine'][wi], trimHi = ['khaki', 'brown', 'cream', 'dgreen'][wi];
    R(X0 - 6, 0, RW + 12, FY1 + 6, 'outline');
    R(X0 - 5, 1, RW + 10, FY1 + 4, trim);
    R(X0 - 5, 1, RW + 10, 1, trimHi); R(X0 - 5, 1, 1, FY1 + 4, trimHi);
    R(X0 - 1, 3, RW + 2, FY1 - 2, 'outline');
    /* 바닥 */
    R(X0, FY0, RW, RH, 'khaki');
    if (fi === 0) { // 캔버스 바닥: 은은한 직조 무늬 + 이음매
      for (let py = FY0; py < FY1; py++) for (let px = X0; px < X1; px++) {
        const hsh = U.hash2(px, py, 41);
        if (((px + py) & 1) === 0) R(px, py, 1, 1, 'dsand');
        if (hsh < 0.02) R(px, py, 2, 1, 'tan'); else if (hsh > 0.972) R(px, py, 2, 1, 'cream');
      }
      for (let px = X0 + 31; px < X1 - 4; px += 32) for (let py = FY0 + 1; py < FY1; py += 4) R(px, py, 1, 2, 'tan');
    } else if (fi === 1) { // 원목 마루
      R(X0, FY0, RW, RH, 'tan');
      for (let row = 0, py = FY0; py < FY1; py += 8, row++) {
        R(X0, py + 7, RW, 1, 'brown');
        R(X0, py, RW, 1, 'khaki');
        let px = X0 + ((U.hash2(row, 1, 42) * 28) | 0) + 6;
        while (px < X1 - 2) { R(px, py, 1, 8, 'brown'); px += 26 + ((U.hash2(px, row, 43) * 22) | 0); }
        for (let k = 0; k < RW / 14; k++) {
          const gx = X0 + ((U.hash2(k, row, 44) * RW) | 0), gl = 3 + ((U.hash2(k, row, 45) * 5) | 0);
          R(Math.min(gx, X1 - gl), py + 2 + ((U.hash2(k, row, 46) * 4) | 0), gl, 1, U.hash2(k, row, 47) < 0.5 ? 'khaki' : 'brown');
        }
      }
    } else if (fi === 2) { // 돗자리
      R(X0, FY0, RW, RH, 'lyellow');
      for (let py = FY0; py < FY1; py++) for (let px = X0; px < X1; px++) {
        if (((px >> 1) + py) & 1) { if (U.hash2(px >> 1, py, 48) < 0.8) R(px, py, 1, 1, 'khaki'); }
        else if (U.hash2(px, py, 49) < 0.06) R(px, py, 1, 1, 'dsand');
      }
      for (let px = X0 + 46; px < X1 - 3; px += 48) { R(px, FY0, 3, RH, 'mgreen'); R(px, FY0, 1, RH, 'green'); }
      R(X0, FY0, RW, 2, 'mgreen'); R(X0, FY1 - 2, RW, 2, 'mgreen');
    } else { // 체크 매트
      R(X0, FY0, RW, RH, 'cream');
      for (let py = FY0; py < FY1; py += 8) for (let px = X0; px < X1; px += 8) {
        const ax = ((px - X0) >> 3) & 1, ay = ((py - FY0) >> 3) & 1;
        if (ax && ay) R(px, py, 8, 8, 'red');
        else if (ax || ay) {
          R(px, py, 8, 8, 'pink');
          for (let j = 0; j < 8; j++) for (let k = (j & 1); k < 8; k += 2) R(px + k, py + j, 1, 1, 'cream');
        }
      }
    }
    // 벽 아래·옆 그림자
    x.fillStyle = 'rgba(40,24,30,0.26)'; x.fillRect(X0, FY0, RW, 2);
    x.fillStyle = 'rgba(40,24,30,0.13)'; x.fillRect(X0, FY0 + 2, RW, 2); x.fillRect(X0, FY0, 1, RH); x.fillRect(X1 - 1, FY0, 1, RH); x.fillRect(X0, FY1 - 1, RW, 1);
    /* 벽면 (y 4..32) */
    const WY = 4, WH = FY0 - WY;
    if (wi === 0) { // 텐트 천
      R(X0, WY, RW, WH, 'cream');
      R(X0, WY, RW, 3, 'khaki'); R(X0, WY + 3, RW, 1, 'lyellow');
      for (let px = X0 + 15; px < X1; px += 16) { R(px, WY, 1, WH, 'khaki'); for (let py = WY + 5; py < FY0 - 3; py += 4) R(px - 1, py, 1, 1, 'tan'); }
      for (let px = X0; px < X1; px++) if (U.hash2(px, 3, 51) < 0.1) R(px, WY + 6 + ((U.hash2(px, 4, 52) * 16) | 0), 1, 2, 'lyellow');
      R(X0, FY0 - 3, RW, 3, 'khaki'); R(X0, FY0 - 1, RW, 1, 'tan');
    } else if (wi === 1) { // 통나무 벽
      R(X0, WY, RW, WH, 'brown');
      for (let row = 0, py = WY; py < FY0; py += 7, row++) {
        R(X0, py, RW, 1, 'tan'); R(X0, py + 1, RW, 1, 'brown'); R(X0, Math.min(py + 6, FY0 - 1), RW, 1, 'bark'); R(X0, Math.min(py + 5, FY0 - 1), RW, 1, 'dbrown');
        for (let k = 0; k < RW / 20; k++) {
          const gx = X0 + ((U.hash2(k, row, 53) * (RW - 4)) | 0);
          R(gx, py + 3, 2 + ((U.hash2(k, row, 54) * 4) | 0), 1, 'dbrown');
          if (U.hash2(k, row, 55) < 0.25) { R(gx + 1, py + 2, 2, 2, 'bark'); R(gx + 1, py + 2, 1, 1, 'dbrown'); }
        }
      }
      R(X0, FY0 - 2, RW, 2, 'bark');
    } else { // 벽지 2종
      const base = wi === 2 ? 'cream' : 'dgreen', mot = wi === 2 ? 'khaki' : 'mgreen', mot2 = wi === 2 ? 'lyellow' : 'green';
      R(X0, WY, RW, WH, base);
      for (let py = WY + 3, r = 0; py < FY0 - 11; py += 6, r++) for (let px = X0 + 3 + (r & 1) * 4; px < X1 - 2; px += 8) {
        if (wi === 2) { R(px, py, 1, 1, mot); R(px - 1, py + 1, 3, 1, mot2); R(px, py + 1, 1, 1, mot); R(px, py + 2, 1, 1, mot); }
        else { R(px, py, 2, 1, mot); R(px - 1, py + 1, 2, 1, mot); R(px + 1, py + 1, 1, 1, mot2); }
      }
      R(X0, WY, RW, 2, wi === 2 ? 'khaki' : 'pine');
      // 아래쪽 나무 판벽
      R(X0, FY0 - 10, RW, 10, wi === 2 ? 'tan' : 'brown');
      R(X0, FY0 - 10, RW, 1, wi === 2 ? 'khaki' : 'tan'); R(X0, FY0 - 9, RW, 1, wi === 2 ? 'brown' : 'dbrown');
      for (let px = X0 + 7; px < X1; px += 8) R(px, FY0 - 8, 1, 7, wi === 2 ? 'brown' : 'dbrown');
      R(X0, FY0 - 1, RW, 1, 'bark');
    }
    // 창틀(유리는 시간에 따라 렌더에서 그림)
    for (const wx of windows) {
      const px = wx * TS;
      R(px, 7, 16, 17, 'bark'); R(px + 1, 8, 14, 15, 'brown'); R(px + 1, 8, 14, 1, 'tan');
      R(px - 1, 23, 18, 2, 'bark'); R(px - 1, 23, 18, 1, 'tan');
    }
    /* 출구 매트 */
    const ex = exit.tx * TS, ey = exit.ty * TS;
    R(ex - 1, ey - 1, 18, 17, 'outline');
    R(ex, ey - 1, 16, 14, 'dbrown'); R(ex, ey - 1, 16, 1, 'brown');
    R(ex + 1, ey + 2, 14, 9, 'dred'); R(ex + 2, ey + 3, 12, 7, 'orange');
    R(ex + 2, ey + 5, 12, 1, 'lyellow'); R(ex + 2, ey + 7, 12, 1, 'lyellow'); R(ex + 1, ey + 11, 14, 1, 'bark');
    R(ex, ey + 13, 16, 3, 'ink'); R(ex + 5, ey + 13, 6, 1, 'khaki');
    return { id: 'home', w, h, tiles, canvas: cv, room, exit, windows, tier };
  }

  function drawWindows(ctx) {
    const dk = G.time.darkness(), sun = G.time.sunset(), rainy = state.time.weather === 'rain', cloudy = state.time.weather === 'cloudy';
    for (const wx of home.windows) {
      const px = wx * TS + 2, py = 9;
      let sky = PAL.lblue;
      if (dk > 0.6) sky = PAL.night; else if (sun > 0.35) sky = PAL.orange; else if (dk > 0.25) sky = PAL.deep; else if (rainy) sky = PAL.dstone; else if (cloudy) sky = PAL.lstone;
      ctx.fillStyle = sky; ctx.fillRect(px, py, 12, 13);
      if (dk > 0.6) {
        ctx.fillStyle = PAL.white; ctx.fillRect(px + 2, py + 2, 1, 1); ctx.fillRect(px + 8, py + 4, 1, 1); ctx.fillRect(px + 4, py + 8, 1, 1); ctx.fillRect(px + 10, py + 10, 1, 1);
        ctx.fillStyle = PAL.lyellow; ctx.fillRect(px + 8, py + 1, 2, 2);
      } else if (sun > 0.35) {
        ctx.fillStyle = PAL.yellow; ctx.fillRect(px, py + 8, 12, 2); ctx.fillStyle = PAL.pink; ctx.fillRect(px, py, 12, 3); ctx.fillStyle = PAL.lyellow; ctx.fillRect(px + 4, py + 6, 4, 3);
      } else if (rainy) {
        ctx.fillStyle = PAL.lblue;
        for (let k = 0; k < 5; k++) { const yy = (((time * 30 + k * 5) | 0) % 13); ctx.fillRect(px + 1 + k * 2 + (k & 1), py + yy, 1, 2); }
      } else if (dk <= 0.25) {
        ctx.fillStyle = PAL.white; ctx.fillRect(px + 2, py + 3, 5, 2); ctx.fillRect(px + 3, py + 2, 3, 1);
        ctx.fillStyle = PAL.mgreen; ctx.fillRect(px, py + 10, 12, 3); ctx.fillStyle = PAL.green; ctx.fillRect(px + 2, py + 9, 4, 1); ctx.fillRect(px + 8, py + 9, 3, 1);
      }
      ctx.fillStyle = PAL.brown; ctx.fillRect(px + 5, py, 2, 13); ctx.fillRect(px, py + 6, 12, 1);
      // 커튼
      ctx.fillStyle = PAL.dred; ctx.fillRect(px - 1, py - 1, 14, 2);
      ctx.fillStyle = PAL.red; ctx.fillRect(px - 1, py + 1, 2, 9); ctx.fillRect(px + 11, py + 1, 2, 9); ctx.fillRect(px + 1, py + 1, 1, 3); ctx.fillRect(px + 10, py + 1, 1, 3);
      // 낮에는 바닥에 햇살
      if (dk < 0.3 && !rainy) {
        ctx.fillStyle = 'rgba(255,246,214,' + ((cloudy ? 0.1 : 0.2) * (1 - dk / 0.3)).toFixed(3) + ')';
        for (let j = 0; j < 14; j++) ctx.fillRect(px - 3 - (j >> 1), 2 * TS + 3 + j, 13, 1);
      }
    }
  }

  /* ═════════ 실행 중 상태 ═════════ */
  let state = null, isl = null, home = null, cur = 'island';
  let islMap = null;
  let nodes = [], nodeGrid = [], stumps = {}, baseNode = {};
  let solidIsl = new Uint8Array(MW * MH), solidHome = new Uint8Array(1);
  const furnGrid = { island: [], home: [] };
  let emitters = [], lights = []; // emitters: 현재 맵에서 빛·불티·연기를 낼 수 있는 가구 / lights: 그중 지금 켜져 있는 빛
  let bottles = []; // 남아 있는 유리병 노드
  const NEVER = 999999; // state.res 값: 다시 생기지 않음(respawn < 0)
  let time = 0, snapNext = true;
  let cache = null; // {seed, I}
  const key = (tx, ty) => tx + ',' + ty;
  const LIGHT_UP = { lantern_post: 18, string_lights: 16, table_lamp: 9, fireplace: 3, stone_oven: 1 }; // 불빛 중심이 가구 중심보다 얼마나 위인가(px)
  // 불티·연기가 나오는 곳: 가구 칸의 윗변 가운데 기준 (dx, 불티 y, 연기 y, 연기 처음 크기) px. 돌 화덕은 굴뚝 끝에서 나온다
  const FIRE_FX = { campfire: [0, 5, -3, 2], fireplace: [0, 9, 1, 2], stone_oven: [0, -12, -14, 3] };
  const CHIMNEY = { smokehouse: [24, -26] }; // 훈제소 굴뚝 끝: 가구 칸 왼쪽 위 모서리 기준 px
  /* 가구의 지금 모습(core의 G.furnLook). 없으면 예전 방식 */
  function lookOf(o, def) {
    if (typeof G.furnLook === 'function') {
      try { const l = G.furnLook(o); if (l && l.sprite) return l; } catch (e) { /* 예전 방식으로 */ }
    }
    return { sprite: def.sprite, frame: null, lit: true, smoke: false };
  }
  const mapOf = (id) => (id === 'home' ? home : islMap);

  function homeBox() { // 쉼터 충돌 상자(px)
    const hm = G.HOMES[U.clamp(state.home.tier | 0, 0, G.HOMES.length - 1)];
    const cx = state.home.tx * TS + 8, y1 = state.home.ty * TS;
    return { x0: cx - hm.fw * 8, x1: cx + hm.fw * 8, y0: y1 - hm.fh * TS, y1 };
  }
  let hbox = { x0: 0, x1: 0, y0: 0, y1: 0 };

  function refreshFurn(mapId) {
    const m = mapOf(mapId);
    const grid = new Array(m.w * m.h).fill(null);
    const list = state.placed[mapId] || (state.placed[mapId] = []);
    for (const o of list) {
      const def = G.FURN[o.id];
      if (!def) continue;
      for (let y = o.ty; y < o.ty + def.h; y++) for (let x = o.tx; x < o.tx + def.w; x++) {
        if (x >= 0 && y >= 0 && x < m.w && y < m.h) grid[y * m.w + x] = o;
      }
    }
    furnGrid[mapId] = grid;
  }
  function refreshSolid() {
    hbox = homeBox();
    solidIsl.fill(0);
    for (const nd of nodes) if (G.NODES[nd.type].solid) solidIsl[nd.ty * MW + nd.tx] |= S_NODE;
    for (const k in stumps) { const s = stumps[k]; solidIsl[s.ty * MW + s.tx] |= S_STUMP; }
    const put = (grid, sol) => { for (let i = 0; i < grid.length; i++) { const o = grid[i]; if (o && G.FURN[o.id].solid) sol[i] |= S_FURN; } };
    put(furnGrid.island, solidIsl);
    if (home) {
      if (solidHome.length !== home.w * home.h) solidHome = new Uint8Array(home.w * home.h);
      solidHome.fill(0);
      put(furnGrid.home, solidHome);
    }
    refreshEmitters();
  }
  /* 불·조명·연기 후보(현재 맵). 켜짐 여부는 refreshLights가 매 프레임 다시 읽는다 */
  function refreshEmitters() {
    const old = emitters;
    emitters = [];
    for (const o of state.placed[cur] || []) {
      const def = G.FURN[o.id];
      if (!def || !(def.light || def.kind === 'fire' || def.kind === 'smoker')) continue;
      const cx = (o.tx + def.w / 2) * TS, cy = (o.ty + def.h / 2) * TS;
      let em = null;
      for (const q of old) if (q.o === o) { em = q; break; }
      if (!em) em = { o, e: Math.random(), s: Math.random(), lv: -1, lit: false, smoke: false };
      em.def = def; em.cx = cx; em.cy = cy; em.fire = def.kind === 'fire';
      em.light = def.light ? { x: cx, y: cy - (LIGHT_UP[o.id] || 5), r: def.light, r0: def.light, w: 1, fire: em.fire, ph: (o.tx * 7 + o.ty * 13) % 10, o, em } : null;
      emitters.push(em);
    }
    refreshLights(0);
  }
  /* 가구 상태(불이 꺼짐/다시 붙음, 훈제소 가동)를 읽어 켜진 빛 목록을 다시 만든다.
   * 불빛은 뚝 끊기지 않게 짧게 잦아들고(약 0.5초), 다 잦아들면 목록에서 빠진다. */
  function refreshLights(dt) {
    lights.length = 0;
    for (const em of emitters) {
      const look = lookOf(em.o, em.def), lit = look.lit !== false;
      if (em.lv < 0) em.lv = lit ? 1 : 0; // 처음 본 가구는 바로 제 밝기로
      else if (lit !== em.lit && em.fire) {
        // 불이 꺼지는 순간 연기 한 줄기, 다시 붙는 순간 불티
        const q = FIRE_FX[em.o.id] || FIRE_FX.campfire, fy = em.o.ty * TS;
        if (lit) for (let k = 0; k < 5; k++) fx.spawn('ember', em.cx + q[0] + U.rand(-3, 3), fy + q[1], { n: 1 });
        else if (cur === 'island') for (let k = 0; k < 3; k++) fx.spawn('smoke', em.cx + q[0] + U.rand(-2, 2), fy + q[2] - k * 3, { n: 1 });
      }
      em.lit = lit; em.smoke = !!look.smoke;
      em.lv = lit ? Math.min(1, em.lv + dt * 2.2) : Math.max(0, em.lv - dt * 2.2);
      const l = em.light;
      if (!l || (!lit && em.lv <= 0.02)) continue;
      // 장작이 한 시간 아래로 남으면 불빛이 조금 작아진다
      let low = 1;
      if (em.fire && G.fire && typeof G.fire.hours === 'function') low = 0.74 + 0.26 * U.clamp(G.fire.hours(em.o), 0, 1);
      l.r = l.r0 * low * (0.55 + 0.45 * em.lv); l.w = em.lv;
      lights.push(l);
    }
  }
  function refreshAll() { refreshFurn('island'); if (home) refreshFurn('home'); refreshSolid(); }

  /* ───────── init ───────── */
  W.init = function (st) {
    state = st;
    const seed = st.seed | 0;
    if (!cache || cache.seed !== seed) {
      const t0 = performance.now();
      const I = genIsland(seed);
      const t1 = performance.now();
      bakeIsland(I);
      W.debugTimes = { gen: Math.round(t1 - t0), bake: Math.round(performance.now() - t1) };
      cache = { seed, I };
    }
    isl = cache.I;
    islMap = { id: 'island', w: MW, h: MH, tiles: isl.tiles };
    st.placed = st.placed || {};
    st.placed.island = st.placed.island || [];
    st.placed.home = st.placed.home || [];
    st.res = st.res || {};
    // 문 앞 타일
    const hm = st.home;
    const okDoor = hm.tx != null && hm.ty != null && hm.tx > 3 && hm.ty > 4 && hm.tx < MW - 3 && hm.ty < MH - 2 && WALK[isl.tiles[hm.ty * MW + hm.tx]];
    if (!okDoor) { hm.tx = isl.door.tx; hm.ty = isl.door.ty; }
    if (st.player.x == null || st.player.y == null) { st.player.x = hm.tx * TS + 8; st.player.y = (hm.ty + 2) * TS + 12; st.player.map = 'island'; }
    if (st.pet.x == null || st.pet.y == null) { st.pet.x = st.player.x + 15; st.pet.y = st.player.y + 3; }
    // 노드 복원
    nodes = []; nodeGrid = new Array(MW * MH).fill(null); stumps = {}; baseNode = {}; bottles = [];
    for (const b of isl.nodeDefs) {
      baseNode[key(b.tx, b.ty)] = b;
      addNode(b.type, b.tx, b.ty, b.v);
    }
    for (const b of isl.bottleDefs || []) baseNode[key(b.tx, b.ty)] = b; // 유리병은 아래에서 따로 놓는다
    const day = st.time.day;
    for (const k in st.res) {
      if (k === '_c') continue;
      const b = baseNode[k];
      if (!b) { delete st.res[k]; continue; }
      if (b.type === 'bottle') continue;
      const nd = nodeGrid[b.ty * MW + b.tx];
      if (nd) applyHarvest(nd);
    }
    if (!Array.isArray(st.res._c)) st.res._c = [];
    st.res._c = st.res._c.filter((p) => {
      const i = p[1] * MW + p[0];
      if (!WALK[isl.tiles[i]] || nodeGrid[i] || stumps[key(p[0], p[1])]) return false;
      addNode('crate', p[0], p[1], 0);
      return true;
    });
    void day;
    // 유리병 편지: 아직 줍지 않은 것만. 옛 저장에도 나타나도록 다른 노드·상자 뒤에 놓고, 그 자리에 가구가 있으면 옆 빈칸으로
    refreshFurn('island');
    hbox = homeBox();
    placeBottles(false); // 지난 날짜만큼 한꺼번에, 알림 없이
    W.nodes = nodes;
    home = buildHome();
    cur = st.player.map === 'home' ? 'home' : 'island';
    W.cur = cur; W.map = mapOf(cur);
    refreshAll();
    parts.length = 0; critters.length = 0; flies.length = 0; fishes.length = 0;
    snapNext = true;
    camTX = st.player.x; camTY = st.player.y;
    const g = camGoal(); camFX = g.x; camFY = g.y; applyCam();
  };

  function addNode(type, tx, ty, v) {
    const def = G.NODES[type];
    if (!def) return null;
    const nd = { type, tx, ty, hp: def.hp, empty: false, v: v | 0, sh: 0, tree: type.indexOf('tree_') === 0 };
    nodes.push(nd);
    nodeGrid[ty * MW + tx] = nd;
    return nd;
  }
  function removeNode(nd) {
    const i = nodes.indexOf(nd);
    if (i >= 0) nodes.splice(i, 1);
    if (nodeGrid[nd.ty * MW + nd.tx] === nd) nodeGrid[nd.ty * MW + nd.tx] = null;
    const b = bottles.indexOf(nd);
    if (b >= 0) bottles.splice(b, 1);
  }
  /* 등장일(1·2·3·5일째)이 된 유리병 가운데 아직 줍지 않았고 놓여 있지 않은 것을 놓는다.
   * announce면 새로 놓인 병마다 `bottle:arrived {tx, ty}` (알림 글은 main 담당) */
  function placeBottles(announce) {
    const day = state.time.day;
    for (const b of isl.bottleDefs || []) {
      const k = key(b.tx, b.ty);
      if (day < (b.day || 1) || state.res[k]) continue; // 아직 안 왔거나, 이미 주운 병
      if (bottles.some((nd) => nd.bk === k)) continue;
      const p = bottleSpot(b.tx, b.ty);
      if (!p) continue;
      const nd = addNode('bottle', p[0], p[1], b.v);
      if (!nd) continue;
      nd.bk = k; nd.sp = 0.4 + b.v * 0.37; bottles.push(nd);
      if (announce) G.bus.emit('bottle:arrived', { tx: nd.tx, ty: nd.ty });
    }
  }
  /* 유리병을 놓을 칸: 제자리가 비었으면 그대로, 가구·상자가 차지했으면 가장 가까운 빈칸(다시 자랄 자원 자리는 피함) */
  function bottleSpot(tx, ty) {
    const free = (x, y, moved) => {
      if (x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1) return false;
      const i = y * MW + x, t = isl.tiles[i];
      if ((t !== T.SAND && t !== T.GRASS && t !== T.ROCK) || !isl.reach[i]) return false;
      if (nodeGrid[i] || stumps[key(x, y)] || furnGrid.island[i] || inHomeRect(x, y)) return false;
      if (x === state.home.tx && y === state.home.ty) return false;
      return !(moved && baseNode[key(x, y)]);
    };
    if (free(tx, ty, false)) return [tx, ty];
    for (let r = 1; r <= 6; r++) {
      let best = null, bd = 1e9;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !free(tx + dx, ty + dy, true)) continue;
        const d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = [tx + dx, ty + dy]; }
      }
      if (best) return best;
    }
    return null;
  }
  /* 채집된 상태로 만든다(상태 기록은 호출자) */
  function applyHarvest(nd) {
    const def = G.NODES[nd.type];
    if (def.keep) { nd.empty = true; nd.hp = def.hp; return; }
    removeNode(nd);
    if (def.after) stumps[key(nd.tx, nd.ty)] = { tx: nd.tx, ty: nd.ty, sprite: def.after };
  }

  /* ───────── 맵 ───────── */
  W.setMap = function (id) {
    cur = id === 'home' ? 'home' : 'island';
    W.cur = cur; W.map = mapOf(cur);
    refreshSolid();
    parts.length = 0; critters.length = 0; flies.length = 0; fishes.length = 0; rain.splashes.length = 0;
    snapNext = true;
    const g = camGoal(); camFX = g.x; camFY = g.y; applyCam();
  };
  W.rebuildHome = function () {
    if (!state) return;
    home = buildHome();
    if (cur === 'home') W.map = home;
    refreshAll();
    snapNext = true;
  };
  W.tile = function (tx, ty) {
    const m = W.map;
    if (!m || tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return T.VOID;
    return m.tiles[ty * m.w + tx];
  };
  W.isWater = function (tx, ty) { const t = W.tile(tx, ty); return t === T.DEEP || t === T.SEA || t === T.POND; };
  W.waterKind = function (tx, ty) { const t = W.tile(tx, ty); return t === T.DEEP || t === T.SEA ? 'sea' : t === T.POND ? 'pond' : null; };
  W.waterDist = function (px, py) {
    if (cur !== 'island' || !isl) return Infinity;
    const cx = Math.floor(px / TS), cy = Math.floor(py / TS);
    let best = Infinity;
    for (let ty = cy - 6; ty <= cy + 6; ty++) for (let tx = cx - 6; tx <= cx + 6; tx++) {
      const t = tx < 0 || ty < 0 || tx >= MW || ty >= MH ? T.DEEP : isl.tiles[ty * MW + tx];
      if (t !== T.DEEP && t !== T.SEA && t !== T.POND) continue;
      const dx = px < tx * TS ? tx * TS - px : px > (tx + 1) * TS ? px - (tx + 1) * TS : 0;
      const dy = py < ty * TS ? ty * TS - py : py > (ty + 1) * TS ? py - (ty + 1) * TS : 0;
      const d = Math.hypot(dx, dy);
      if (d < best) best = d;
    }
    return best <= 6 * TS ? best : Infinity;
  };
  W.homeDoor = function () { return { tx: state.home.tx, ty: state.home.ty }; };
  W.homeExit = function () { return { tx: home.exit.tx, ty: home.exit.ty }; };
  W.homeRect = function () {
    const tx = Math.floor(hbox.x0 / TS), tx1 = Math.ceil(hbox.x1 / TS);
    return { tx, ty: Math.round(hbox.y0 / TS), w: tx1 - tx, h: Math.round((hbox.y1 - hbox.y0) / TS) };
  };
  function inHomeRect(tx, ty) {
    return (tx + 1) * TS > hbox.x0 && tx * TS < hbox.x1 && (ty + 1) * TS > hbox.y0 && ty * TS < hbox.y1;
  }

  /* ───────── 충돌·이동 ───────── */
  function blocked(cx, cy, r) {
    const m = W.map;
    if (!m) return false;
    const x0 = cx - r, x1 = cx + r, y0 = cy - r, y1 = cy + r;
    const tx0 = Math.floor(x0 / TS), ty0 = Math.floor(y0 / TS);
    const tx1 = Math.max(tx0, Math.floor((x1 - 0.001) / TS)), ty1 = Math.max(ty0, Math.floor((y1 - 0.001) / TS));
    const sol = cur === 'home' ? solidHome : solidIsl;
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return true;
      const i = ty * m.w + tx;
      if (!WALK[m.tiles[i]]) return true;
      const s = sol[i];
      if (s) {
        const bx = tx * TS, by = ty * TS;
        if (s & (S_NODE | S_STUMP)) { if (x1 > bx + 2 && x0 < bx + 14 && y1 > by + 4 && y0 < by + 16) return true; }
        if (s & S_FURN) { if (x1 > bx + 1 && x0 < bx + 15 && y1 > by + 4 && y0 < by + 16) return true; }
      }
    }
    if (cur === 'island' && x1 > hbox.x0 && x0 < hbox.x1 && y1 > hbox.y0 && y0 < hbox.y1) return true;
    return false;
  }
  W.blocked = blocked;

  function unstick(ent, r) { // 막힌 곳에 끼었으면 가까운 빈 곳으로 꺼내 준다
    for (let d = 2; d <= 64; d += 2) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * 6.2832, x = ent.x + Math.cos(a) * d, y = ent.y + Math.sin(a) * d;
        if (!blocked(x, y - r, r)) { ent.x = x; ent.y = y; return true; }
      }
    }
    return false;
  }
  W.move = function (ent, dx, dy, r) {
    r = r == null ? 5 : r;
    const res = { hitX: false, hitY: false };
    if (!(dx || dy)) return res;
    if (blocked(ent.x, ent.y - r, r)) { unstick(ent, r); return res; }
    if (dx) {
      let rem = dx;
      while (rem) {
        const s = U.clamp(rem, -4, 4);
        if (!blocked(ent.x + s, ent.y - r, r)) { ent.x += s; rem -= s; }
        else {
          const sg = Math.sign(s);
          let k = Math.floor(Math.abs(s));
          while (k-- > 0 && !blocked(ent.x + sg, ent.y - r, r)) ent.x += sg;
          res.hitX = true;
          break;
        }
      }
      // 모서리에 살짝 걸렸으면 옆으로 미끄러뜨린다
      if (res.hitX && !dy) {
        const amt = Math.min(Math.abs(dx), 1.2), sg = Math.sign(dx);
        for (let o = 1; o <= 6 && res.hitX; o++) for (const q of [-1, 1]) {
          if (!blocked(ent.x + sg * 1.5, ent.y - r + q * o, r) && !blocked(ent.x, ent.y - r + q * amt, r)) { ent.y += q * amt; res.hitX = false; break; }
        }
      }
    }
    if (dy) {
      let rem = dy;
      while (rem) {
        const s = U.clamp(rem, -4, 4);
        if (!blocked(ent.x, ent.y - r + s, r)) { ent.y += s; rem -= s; }
        else {
          const sg = Math.sign(s);
          let k = Math.floor(Math.abs(s));
          while (k-- > 0 && !blocked(ent.x, ent.y - r + sg, r)) ent.y += sg;
          res.hitY = true;
          break;
        }
      }
      if (res.hitY && !dx) {
        const amt = Math.min(Math.abs(dy), 1.2), sg = Math.sign(dy);
        for (let o = 1; o <= 6 && res.hitY; o++) for (const q of [-1, 1]) {
          if (!blocked(ent.x + q * o, ent.y - r + sg * 1.5, r) && !blocked(ent.x + q * amt, ent.y - r, r)) { ent.x += q * amt; res.hitY = false; break; }
        }
      }
    }
    return res;
  };
  /* 바라보는 앞 칸 = 플레이어 충돌 상자([x±PR] × [y−2PR, y]) 바로 앞에 놓이는 칸.
   * 그 칸에 단단한 가구(충돌 상자: 칸 안쪽 x+1..x+15, y+4..y+16)를 놓아도 플레이어와 겹치지 않는다(canPlace와 같은 기준).
   * 옆 방향의 세로 줄, 위아래 방향의 가로 줄은 몸이 있는 칸(상자 중심)을 따른다. */
  const PR = 5; // 플레이어 충돌 반경(게임플레이 R_PLAYER와 같음)
  W.facingTile = function (px, py, dir) {
    let tx = Math.floor(px / TS), ty = Math.floor((py - PR) / TS), sx = 0, sy = 0;
    if (dir && typeof dir === 'object') { sx = Math.sign(dir.x || 0); sy = Math.sign(dir.y || 0); }
    else if (dir === 'up') sy = -1; else if (dir === 'left') sx = -1; else if (dir === 'right') sx = 1; else sy = 1;
    if (sx > 0) tx = Math.ceil((px + PR - 1) / TS); else if (sx < 0) tx = Math.floor((px - PR + 1) / TS) - 1;
    if (sy > 0) ty = Math.ceil((py - 4) / TS); else if (sy < 0) ty = Math.floor((py - 2 * PR) / TS) - 1;
    return { tx, ty };
  };
  /* opts.nearPond: 연못(POND) 타일에서 3칸 안의 지점만 (없으면 null) */
  W.spawnPoint = function (habitatKeys, avoidPx, minDist, opts) {
    if (!isl) return null;
    const pond = !!(opts && opts.nearPond);
    const pool = [];
    for (const k of habitatKeys || ['GRASS']) {
      const t = T[k];
      let l = isl.byType[t];
      if (pond && l) l = isl.pondBy[t] || (isl.pondBy[t] = l.filter((i) => isl.pondNear[i]));
      if (l && l.length) pool.push(l);
    }
    if (!pool.length) return null;
    for (let tries = 0; tries < 90; tries++) {
      const l = pool[(Math.random() * pool.length) | 0], i = l[(Math.random() * l.length) | 0];
      const tx = i % MW, ty = (i / MW) | 0, t = isl.tiles[i];
      if (WALK[t]) {
        if (!isl.reach[i] || solidIsl[i] || furnGrid.island[i] || inHomeRect(tx, ty)) continue;
        if (tx === state.home.tx && ty === state.home.ty) continue;
      }
      const x = tx * TS + 8, y = ty * TS + 11;
      if (avoidPx && minDist && Math.hypot(x - avoidPx.x, y - avoidPx.y) < minDist) continue;
      return { x, y };
    }
    return null;
  };

  /* ───────── 자원 노드 ───────── */
  W.nodeAt = function (tx, ty) {
    if (cur !== 'island' || tx < 0 || ty < 0 || tx >= MW || ty >= MH) return null;
    return nodeGrid[ty * MW + tx] || null;
  };
  W.hitNode = function (nd) {
    if (!nd) return;
    nd.sh = 0.28;
    const x = nd.tx * TS + 8, y = nd.ty * TS + 8, t = nd.type;
    if (nd.tree) { fx.spawn('leaf', x, y - 22, { n: 3, spread: 12 }); fx.spawn('chip', x, y, { n: 2 }); }
    else if (t === 'rock' || t === 'ore') { fx.spawn('stonechip', x, y - 2, { n: 3 }); fx.spawn('dust', x, y + 4, { n: 1 }); }
    else if (t === 'bush_berry' || t === 'tallgrass' || t === 'flower') fx.spawn('leaf', x, y - 2, { n: 2, spread: 5 });
    else if (t === 'crate') fx.spawn('chip', x, y, { n: 3 });
    else if (t === 'bottle') fx.spawn('sparkle', x, y - 2, { n: 1 });
    else fx.spawn('dust', x, y + 3, { n: 1 });
  };
  W.harvestNode = function (nd) {
    if (!nd || !state) return;
    const def = G.NODES[nd.type], k = nd.bk || key(nd.tx, nd.ty); // 유리병은 옆 칸으로 옮겨졌어도 제자리 열쇠로 기록
    const x = nd.tx * TS + 8, y = nd.ty * TS + 8;
    if (nd.type === 'crate') {
      state.res._c = (state.res._c || []).filter((p) => !(p[0] === nd.tx && p[1] === nd.ty));
      removeNode(nd);
      fx.spawn('puff', x, y, { n: 1 }); fx.spawn('chip', x, y, { n: 4 });
    } else {
      // respawn < 0 (유리병 편지): 다시 생기지 않는 표시로 영구 기록
      if (baseNode[k]) state.res[k] = def.respawn < 0 ? NEVER : state.time.day + Math.max(1, def.respawn | 0);
      applyHarvest(nd);
      if (nd.tree) { fx.spawn('leaf', x, y - 20, { n: 7, spread: 14 }); if (!def.keep) { fx.spawn('puff', x, y - 4, { n: 1 }); shakeAmt = Math.max(shakeAmt, 1.5); } }
      else if (nd.type === 'rock' || nd.type === 'ore') { fx.spawn('stonechip', x, y, { n: 6 }); fx.spawn('puff', x, y, { n: 1 }); }
      else if (def.keep || nd.type === 'tallgrass' || nd.type === 'flower') fx.spawn('leaf', x, y - 2, { n: 4, spread: 6 });
      else if (nd.type === 'bottle') fx.spawn('sparkle', x, y - 3, { n: 5, spread: 8 });
      else fx.spawn('dust', x, y + 2, { n: 2 });
    }
    refreshSolid();
  };
  function tileBusy(tx, ty, solid) { // 다시 자랄 자리에 가구나 사람이 있나
    if (furnGrid.island[ty * MW + tx]) return true;
    if (!solid) return false;
    for (const e of [state.player, state.pet]) {
      if (!e || e.x == null) continue;
      if (e === state.player && state.player.map === 'home') continue;
      if (e.x + 7 > tx * TS && e.x - 7 < (tx + 1) * TS && e.y + 2 > ty * TS && e.y - 12 < (ty + 1) * TS) return true;
    }
    return false;
  }
  W.newDay = function () {
    if (!state || !isl) return;
    const day = state.time.day;
    for (const k in state.res) {
      if (k === '_c') continue;
      if (state.res[k] > day) continue;
      const b = baseNode[k];
      if (!b) { delete state.res[k]; continue; }
      const def = G.NODES[b.type], i = b.ty * MW + b.tx, live = nodeGrid[i];
      if (def.respawn < 0) continue; // 한 번 주우면 끝(유리병 편지)
      if (live && live.type === b.type) { live.empty = false; live.hp = def.hp; delete state.res[k]; continue; }
      if (live || tileBusy(b.tx, b.ty, def.solid)) continue; // 미룸
      delete stumps[k];
      addNode(b.type, b.tx, b.ty, b.v);
      delete state.res[k];
    }
    // 밤사이 떠밀려 온 유리병
    try { placeBottles(true); } catch (e) { console.error('[world:bottle]', e); }
    // 표류 상자
    if (day >= (state.crateDay || 2)) {
      state.crateDay = Math.max(state.crateDay || 2, day - 2) + 3;
      const live = state.res._c || (state.res._c = []);
      if (live.length < 2) {
        const sand = isl.byType[T.SAND] || [], hm = state.home;
        let best = null, bs = 1e9;
        for (let tries = 0; tries < 60; tries++) {
          const i = sand[(Math.random() * sand.length) | 0];
          if (i == null) break;
          const tx = i % MW, ty = (i / MW) | 0;
          if (!isl.reach[i] || nodeGrid[i] || stumps[key(tx, ty)] || furnGrid.island[i] || isl.dSea[i] > 1.6) continue;
          if (tileBusy(tx, ty, true)) continue;
          const d = Math.hypot(tx - hm.tx, ty - hm.ty);
          if (d < 5) continue;
          let ok = true; // 단단한 노드와 붙지 않게
          for (let oy = -1; oy <= 1 && ok; oy++) for (let ox = -1; ox <= 1; ox++) if (solidIsl[(ty + oy) * MW + tx + ox]) { ok = false; break; }
          if (!ok) continue;
          const sc = Math.abs(d - 11) + Math.random() * 5;
          if (sc < bs) { bs = sc; best = [tx, ty]; }
        }
        if (best) { live.push(best); addNode('crate', best[0], best[1], 0); }
      }
    }
    refreshSolid();
  };
  G.bus.on('day:new', () => { try { W.newDay(); } catch (e) { console.error('[world:newDay]', e); } });
  G.bus.on('home:upgrade', () => {
    if (!state) return;
    hbox = homeBox();
    // 커진 쉼터에 깔리는 가구는 가방으로 돌려준다
    const list = state.placed.island;
    for (let k = list.length - 1; k >= 0; k--) {
      const o = list[k], def = G.FURN[o.id];
      if (!def) continue;
      let hit = false;
      for (let y = o.ty; y < o.ty + def.h; y++) for (let x = o.tx; x < o.tx + def.w; x++) if (inHomeRect(x, y)) hit = true;
      if (hit) { list.splice(k, 1); G.inv.add(o.id, 1); G.bus.emit('unplaced', o); }
    }
    for (const e of [state.player, state.pet]) {
      if (e && e.x != null && state.player.map !== 'home' && e.x + 6 > hbox.x0 && e.x - 6 < hbox.x1 && e.y > hbox.y0 && e.y - 11 < hbox.y1) {
        e.x = state.home.tx * TS + 8 + (e === state.pet ? 12 : 0); e.y = (state.home.ty + 1) * TS + 12;
      }
    }
    W.rebuildHome();
    if (cur === 'island') { const cx = state.home.tx * TS + 8, cy = state.home.ty * TS - 10; for (let k = 0; k < 6; k++) fx.spawn('puff', cx + U.rand(-30, 30), cy + U.rand(-20, 14), { n: 1 }); }
  });

  /* ───────── 가구 배치 ───────── */
  W.placedAt = function (tx, ty) {
    const m = W.map;
    if (!m || tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return null;
    return furnGrid[cur][ty * m.w + tx] || null;
  };
  W.canPlace = function (id, tx, ty) {
    const def = G.FURN[id], m = W.map;
    if (!def || !state || !m) return false;
    const isHome = cur === 'home';
    if (def.where === 'out' && isHome) return false;
    if (def.where === 'in' && !isHome) return false;
    const grid = furnGrid[cur];
    if (def.kind === 'wall') {
      if (!isHome || ty !== 1) return false;
      for (let x = tx; x < tx + def.w; x++) {
        if (x < 1 || x > home.room.w || grid[ty * m.w + x] || home.windows.indexOf(x) >= 0) return false;
      }
      return true;
    }
    const spr = G.sprites.get(def.sprite);
    const tall = !!spr && spr.fh > def.h * TS + 8;
    for (let y = ty; y < ty + def.h; y++) for (let x = tx; x < tx + def.w; x++) {
      if (x < 0 || y < 0 || x >= m.w || y >= m.h) return false;
      const i = y * m.w + x, t = m.tiles[i];
      if (grid[i]) return false;
      if (isHome) {
        if (t !== T.FLOOR || y < 2 || y > home.room.h + 1) return false; // 출구 매트 제외
        if (def.solid && x === home.exit.tx && y === home.exit.ty - 1) return false; // 출구 앞은 비워 둔다
        if (ty === 2 && tall && home.windows.indexOf(x) >= 0) return false; // 키 큰 가구는 창문을 가리므로 창 아래에는 못 놓는다
      } else {
        if (t !== T.SAND && t !== T.GRASS && t !== T.FOREST && t !== T.ROCK) return false;
        if (nodeGrid[i] || stumps[key(x, y)] || inHomeRect(x, y)) return false;
        if (x === state.home.tx && y === state.home.ty) return false;
        if (def.solid && x === state.home.tx && y === state.home.ty + 1) return false; // 문 앞은 비워 둔다
      }
    }
    // 플레이어가 끼이면 안 된다: 실제 충돌과 같은 기준(플레이어 상자 vs 가구 충돌 상자). 반려동물은 막지 않고 설치 뒤에 비켜 준다
    if (def.solid && G.mode !== 'title') {
      const p = state.player;
      if (p.x != null && (p.map || 'island') === cur && furnHits(tx, ty, def, p.x, p.y - PR, PR)) return false;
    }
    return true;
  };
  /* (x,y)에서 가장 가까운 빈 자리. 비슷한 거리라면 플레이어 발밑은 피한다 */
  function nudgeSpot(x, y, r, pl) {
    let best = null, bs = 1e9, d0 = 0;
    for (let d = 2; d <= 64 && (!d0 || d <= d0 + 6); d += 2) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * 6.2832, nx = Math.round(x + Math.cos(a) * d), ny = Math.round(y + Math.sin(a) * d);
        if (blocked(nx, ny - r, r)) continue;
        if (!d0) d0 = d;
        const pd = pl && pl.x != null ? Math.hypot(nx - pl.x, ny - pl.y) : 99;
        const sc = d + (pd < 14 ? (14 - pd) * 1.5 : 0);
        if (sc < bs) { bs = sc; best = { x: nx, y: ny }; }
      }
    }
    return best;
  }
  /* 정사각형 [cx±r, cy±r]가 (tx,ty)에 놓인 가구의 충돌 상자와 겹치나 — blocked()의 가구 판정과 같은 식 */
  function furnHits(tx, ty, def, cx, cy, r) {
    return cx + r > tx * TS + 1 && cx - r < (tx + def.w) * TS - 1 && cy + r > ty * TS + 4 && cy - r < (ty + def.h) * TS;
  }
  W.place = function (id, tx, ty) {
    if (!W.canPlace(id, tx, ty)) return null;
    const obj = { id, tx, ty }, def = G.FURN[id];
    state.placed[cur].push(obj);
    refreshFurn(cur); refreshSolid();
    // 반려동물이 깔렸으면 가장 가까운 빈 곳으로 비켜 준다
    const pet = state.pet, RP = 4;
    if (def.solid && pet && pet.x != null && (state.player.map || 'island') === cur && furnHits(tx, ty, def, pet.x, pet.y - RP, RP)) {
      const e = nudgeSpot(pet.x, pet.y, RP, state.player);
      if (e) { pet.x = e.x; pet.y = e.y; G.bus.emit('pet:nudge', { x: e.x, y: e.y }); }
    }
    fx.spawn('puff', (tx + def.w / 2) * TS, (ty + def.h) * TS - 5, { n: 1 });
    G.bus.emit('placed', obj);
    G.stat('place');
    G.quests.check();
    return obj;
  };
  W.unplace = function (obj) {
    if (!obj || !state) return false;
    const list = state.placed[cur];
    let i = list.indexOf(obj);
    if (i < 0) i = list.findIndex((o) => o.id === obj.id && o.tx === obj.tx && o.ty === obj.ty);
    if (i < 0) return false;
    const o = list.splice(i, 1)[0];
    refreshFurn(cur); refreshSolid();
    G.bus.emit('unplaced', o);
    return true;
  };
  W.furnOfKind = function (kind) {
    const out = [];
    if (!state) return out;
    for (const obj of state.placed[cur] || []) {
      const def = G.FURN[obj.id];
      if (def && def.kind === kind) out.push({ obj, def, cx: (obj.tx + def.w / 2) * TS, cy: (obj.ty + def.h / 2) * TS });
    }
    return out;
  };
  W.nearestOfKind = function (kind, px, py) {
    let best = null;
    for (const f of W.furnOfKind(kind)) {
      const dist = Math.hypot(f.cx - px, f.cy - py);
      if (!best || dist < best.dist) best = { obj: f.obj, def: f.def, dist };
    }
    return best;
  };
  W.nearFurn = function (id, px, py, radiusTiles) {
    if (!state) return false;
    const r = (radiusTiles || 1) * TS;
    for (const obj of state.placed[cur] || []) {
      if (obj.id !== id) continue;
      const def = G.FURN[id];
      if (Math.hypot((obj.tx + def.w / 2) * TS - px, (obj.ty + def.h / 2) * TS - py) <= r) return true;
    }
    return false;
  };

  /* ═════════ 파티클 ═════════ */
  const parts = [];
  const FXDEF = {
    leaf: { n: 4, spr: 'fx_leaf', life: [0.6, 1.1], col: ['green', 'lgreen', 'mgreen'] },
    chip: { n: 3, spr: 'fx_chip', life: [0.35, 0.6], col: ['tan', 'brown', 'khaki'] },
    stonechip: { n: 3, spr: 'fx_stonechip', life: [0.35, 0.6], col: ['stone', 'lstone', 'dstone'] },
    dust: { n: 2, life: [0.35, 0.6], col: ['cream', 'khaki'] },
    splash: { n: 1, spr: 'fx_splash', life: [0.4, 0.4], col: ['foam', 'aqua'] },
    heart: { n: 1, spr: 'fx_heart', life: [0.9, 1.1], col: ['pink'] },
    puff: { n: 1, spr: 'fx_puff', life: [0.42, 0.42], col: ['white', 'cream'] },
    sparkle: { n: 1, spr: 'fx_sparkle', life: [0.5, 0.8], col: ['lyellow', 'white'] },
    zzz: { n: 1, spr: 'fx_zzz', life: [1.3, 1.5], col: ['lblue'] },
    note: { n: 1, spr: 'fx_note', life: [1.0, 1.2], col: ['lyellow'] },
    ember: { n: 1, spr: 'fx_ember', life: [0.7, 1.3], col: ['ember', 'yellow', 'orange'] },
    smoke: { n: 1, life: [1.6, 2.4], col: ['lstone', 'white'] },
  };
  const fx = (W.fx = {
    list: parts,
    spawn(type, x, y, opts) {
      const d = FXDEF[type];
      if (!d) return;
      opts = typeof opts === 'number' ? { n: opts } : opts || {};
      const n = opts.n != null ? opts.n : d.n, sp = opts.spread != null ? opts.spread : 4;
      if (parts.length > 400) parts.splice(0, 60);
      for (let k = 0; k < n; k++) {
        const p = { t: type, x: x + (n > 1 || opts.spread ? U.rand(-sp, sp) : 0), y: y + (n > 1 || opts.spread ? U.rand(-sp * 0.6, sp * 0.6) : 0),
          vx: 0, vy: 0, g: 0, life: U.rand(d.life[0], d.life[1]), max: 0, spr: d.spr && G.sprites.has(d.spr) ? d.spr : null,
          col: PAL[U.choice(d.col)], ph: Math.random() * 6.28, sz: 1 };
        switch (type) {
          case 'leaf': p.vx = U.rand(-22, 22); p.vy = U.rand(-30, -4); p.g = 55; break;
          case 'chip': case 'stonechip': p.vx = U.rand(-45, 45); p.vy = U.rand(-80, -35); p.g = 280; p.sz = 2; break;
          case 'dust': p.vx = U.rand(-12, 12); p.vy = U.rand(-10, -3); p.sz = 2; break;
          case 'splash': if (!p.spr) { p.vx = U.rand(-30, 30); p.vy = U.rand(-70, -30); p.g = 260; } break;
          case 'heart': p.vy = -16; break;
          case 'sparkle': p.vy = -5; break;
          case 'zzz': p.vx = 5; p.vy = -9; break;
          case 'note': p.vx = U.rand(-3, 3); p.vy = -13; break;
          case 'ember': p.vx = U.rand(-7, 7); p.vy = U.rand(-30, -16); break;
          case 'smoke': p.vx = U.rand(-2, 4); p.vy = U.rand(-13, -9); p.sz = 2; break;
        }
        if (opts.vx != null) p.vx = opts.vx; if (opts.vy != null) p.vy = opts.vy;
        if (opts.life != null) p.life = opts.life;
        if (opts.sz != null) p.sz = opts.sz; // 연기: 처음 크기(3이면 굴뚝 끝에서부터 보인다)
        if (opts.al != null) p.al = opts.al; // 연기: 짙기
        if (type === 'splash' && !p.spr && k === 0 && n === 1) { for (let j = 0; j < 4; j++) fx.spawn('splash', x, y, { n: 2 }); return; }
        p.max = p.life;
        parts.push(p);
      }
    },
  });
  function updateParts(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
      p.vy += p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.t === 'leaf') p.x += Math.sin(p.ph + p.life * 9) * 14 * dt;
      else if (p.t === 'ember') p.x += Math.sin(p.ph + p.life * 7) * 10 * dt;
      else if (p.t === 'smoke') { p.x += Math.sin(p.ph + p.life * 2) * 5 * dt; p.vx += 3 * dt; }
      else if (p.t === 'note' || p.t === 'heart') p.x += Math.sin(p.ph + p.life * 6) * 8 * dt;
    }
  }
  function drawParts(ctx) {
    for (const p of parts) {
      const age = 1 - p.life / p.max, x = Math.round(p.x), y = Math.round(p.y);
      const fade = p.life < p.max * 0.3 ? p.life / (p.max * 0.3) : 1;
      if (p.spr) {
        const s = G.sprites.get(p.spr);
        let fr = 0;
        if (p.t === 'puff' || p.t === 'splash') fr = Math.min(s.frames - 1, (age * s.frames) | 0);
        else if (s.frames > 1) fr = ((p.max - p.life) * 9 + p.ph) | 0;
        const once = p.t === 'puff' || p.t === 'splash';
        G.sprites.draw(ctx, p.spr, x, y, fr, false, once ? 1 : fade);
        continue;
      }
      ctx.fillStyle = p.col;
      switch (p.t) {
        case 'smoke': {
          const r = Math.max(1, p.sz - 1) + ((age * 4) | 0);
          ctx.globalAlpha = (p.al || 0.34) * (1 - age);
          ctx.fillRect(x - r, y - r + 1, r * 2, r * 2 - 2); ctx.fillRect(x - r + 1, y - r, r * 2 - 2, r * 2);
          ctx.globalAlpha = 1;
          break;
        }
        case 'dust': {
          const r = 1 + ((age * 3) | 0);
          ctx.globalAlpha = 0.6 * (1 - age);
          ctx.fillRect(x - r, y - 1, r * 2, 2); ctx.fillRect(x - r + 1, y - 2, Math.max(1, r * 2 - 2), 1);
          ctx.globalAlpha = 1;
          break;
        }
        case 'puff': {
          const r = 2 + ((age * 6) | 0);
          ctx.globalAlpha = 0.85 * (1 - age);
          for (let k = 0; k < 5; k++) { const a = k * 1.257 + p.ph; ctx.fillRect(Math.round(x + Math.cos(a) * r) - 1, Math.round(y + Math.sin(a) * r * 0.7) - 1, 3, 3); }
          ctx.globalAlpha = 1;
          break;
        }
        case 'heart':
          ctx.globalAlpha = fade;
          ctx.fillRect(x - 3, y - 2, 3, 3); ctx.fillRect(x + 1, y - 2, 3, 3); ctx.fillRect(x - 2, y, 5, 2); ctx.fillRect(x - 1, y + 2, 3, 1); ctx.fillRect(x, y + 3, 1, 1);
          ctx.globalAlpha = 1;
          break;
        case 'sparkle':
          if (((p.life * 10) | 0) & 1) { ctx.fillRect(x - 2, y, 5, 1); ctx.fillRect(x, y - 2, 1, 5); } else ctx.fillRect(x - 1, y - 1, 3, 3);
          break;
        case 'zzz':
          ctx.globalAlpha = fade;
          ctx.fillRect(x - 2, y - 2, 4, 1); ctx.fillRect(x + 1, y - 1, 1, 1); ctx.fillRect(x, y, 1, 1); ctx.fillRect(x - 1, y + 1, 1, 1); ctx.fillRect(x - 2, y + 2, 4, 1);
          ctx.globalAlpha = 1;
          break;
        case 'note':
          ctx.globalAlpha = fade;
          ctx.fillRect(x + 1, y - 4, 1, 6); ctx.fillRect(x + 2, y - 4, 2, 2); ctx.fillRect(x - 1, y + 1, 3, 2);
          ctx.globalAlpha = 1;
          break;
        case 'ember':
          ctx.globalAlpha = fade;
          ctx.fillRect(x, y, 1, 1);
          ctx.globalAlpha = 1;
          break;
        case 'leaf':
          ctx.globalAlpha = fade;
          ctx.fillRect(x, y, 2, 1); ctx.fillRect(x + (((p.life * 8) | 0) & 1), y + 1, 1, 1);
          ctx.globalAlpha = 1;
          break;
        default:
          ctx.fillRect(x, y, p.sz, p.sz);
      }
    }
  }

  /* ═════════ 분위기(나비·갈매기·물고기 그림자·반딧불) ═════════ */
  const critters = [], flies = [], fishes = [];
  let gullT = 12;
  function tileAtPx(x, y) { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); return tx < 0 || ty < 0 || tx >= MW || ty >= MH ? T.DEEP : isl.tiles[ty * MW + tx]; }
  function randInView(m) { return { x: W.cam.x - m + Math.random() * (G.view.w + m * 2), y: W.cam.y - m + Math.random() * (G.view.h + m * 2) }; }
  function updateAmbient(dt) {
    const dk = G.time.darkness(), wth = state.time.weather, vw = G.view.w, vh = G.view.h;
    const inView = (o, m) => o.x > W.cam.x - m && o.x < W.cam.x + vw + m && o.y > W.cam.y - m && o.y < W.cam.y + vh + m;
    // 나비
    const wantB = dk < 0.25 && wth !== 'rain' ? 3 : 0;
    if (critters.filter((c) => c.k === 'b').length < wantB && Math.random() < dt * 0.8) {
      const p = randInView(10), i = Math.floor(p.y / TS) * MW + Math.floor(p.x / TS);
      if (tileAtPx(p.x, p.y) === T.GRASS && (isl.meadow[i] || Math.random() < 0.3)) critters.push({ k: 'b', x: p.x, y: p.y, gx: p.x, gy: p.y, t: 0, ph: Math.random() * 6, col: U.choice(['white', 'lyellow', 'pink', 'lblue']) });
    }
    // 갈매기
    gullT -= dt;
    if (gullT <= 0) {
      gullT = U.rand(18, 40);
      if (dk < 0.4 && wth !== 'rain') {
        const dir = Math.random() < 0.5 ? 1 : -1;
        critters.push({ k: 'g', x: dir > 0 ? W.cam.x - 20 : W.cam.x + vw + 20, y: W.cam.y + U.rand(10, vh * 0.7), vx: dir * U.rand(34, 46), vy: U.rand(-6, 6), t: 0, ph: 0 });
      }
    }
    for (let i = critters.length - 1; i >= 0; i--) {
      const c = critters[i];
      c.t += dt;
      if (c.k === 'b') {
        if (Math.hypot(c.gx - c.x, c.gy - c.y) < 3 || Math.random() < dt * 0.3) {
          for (let k = 0; k < 6; k++) {
            const nx = c.x + U.rand(-40, 40), ny = c.y + U.rand(-30, 30), t = tileAtPx(nx, ny);
            if (t === T.GRASS || t === T.FOREST) { c.gx = nx; c.gy = ny; break; }
          }
        }
        const a = Math.atan2(c.gy - c.y, c.gx - c.x);
        c.x += (Math.cos(a) * 14 + Math.sin(c.t * 5 + c.ph) * 9) * dt;
        c.y += (Math.sin(a) * 14 + Math.cos(c.t * 7 + c.ph) * 9) * dt;
        if (!inView(c, 50) || wantB === 0 || c.t > 40) critters.splice(i, 1);
      } else {
        c.x += c.vx * dt; c.y += c.vy * dt;
        if (!inView(c, 60)) critters.splice(i, 1);
      }
    }
    // 물고기 그림자
    if (fishes.length < 3 && Math.random() < dt * 0.5) {
      const p = randInView(0), t = tileAtPx(p.x, p.y);
      if ((t === T.SEA || t === T.POND) && tileAtPx(p.x + 14, p.y) === t && tileAtPx(p.x - 14, p.y) === t && tileAtPx(p.x, p.y + 10) === t && tileAtPx(p.x, p.y - 10) === t) {
        fishes.push({ x: p.x, y: p.y, vx: (Math.random() < 0.5 ? -1 : 1) * U.rand(4, 9), t: 0, life: U.rand(5, 10), tt: t });
      }
    }
    for (let i = fishes.length - 1; i >= 0; i--) {
      const f = fishes[i];
      f.t += dt;
      const nx = f.x + f.vx * dt;
      if (tileAtPx(nx + Math.sign(f.vx) * 14, f.y) !== f.tt) f.vx = -f.vx; else f.x = nx;
      f.y += Math.sin(f.t * 1.3) * 2 * dt;
      if (f.t > f.life || !inView(f, 30)) fishes.splice(i, 1);
    }
    // 반딧불
    const wantF = dk > 0.6 && wth !== 'rain' ? 9 : 0;
    if (flies.length < wantF && Math.random() < dt * 2) {
      const p = randInView(10), t = tileAtPx(p.x, p.y);
      if (t === T.GRASS || t === T.FOREST) flies.push({ x: p.x, y: p.y, t: 0, ph: Math.random() * 6, life: U.rand(6, 14) });
    }
    for (let i = flies.length - 1; i >= 0; i--) {
      const f = flies[i];
      f.t += dt;
      f.x += Math.sin(f.t * 0.9 + f.ph) * 7 * dt; f.y += Math.cos(f.t * 0.7 + f.ph * 2) * 5 * dt;
      if (f.t > f.life || wantF === 0 || !inView(f, 40)) flies.splice(i, 1);
    }
  }
  function drawFishes(ctx) {
    const has = G.sprites.has('fishshadow');
    for (const f of fishes) {
      const al = Math.min(1, f.t * 1.2, (f.life - f.t) * 1.2) * 0.5;
      if (al <= 0) continue;
      if (has) G.sprites.draw(ctx, 'fishshadow', f.x, f.y, (f.t * 3) | 0, f.vx < 0, al);
      else {
        ctx.fillStyle = 'rgba(24,52,92,' + (al * 0.7).toFixed(3) + ')';
        const x = Math.round(f.x), y = Math.round(f.y), d = f.vx < 0 ? -1 : 1;
        ctx.fillRect(x - 4, y - 1, 8, 3); ctx.fillRect(x - 3, y - 2, 6, 5); ctx.fillRect(x - d * 6, y - 2 + (((f.t * 3) | 0) & 1), 2, 4);
      }
    }
  }
  function drawCritters(ctx) {
    for (const c of critters) {
      const x = Math.round(c.x), y = Math.round(c.y);
      if (c.k === 'b') {
        const fl = ((c.t * 9) | 0) & 1;
        if (G.sprites.has('butterfly')) G.sprites.draw(ctx, 'butterfly', x, y, fl, false);
        else {
          ctx.fillStyle = PAL[c.col];
          if (fl) { ctx.fillRect(x - 2, y - 1, 2, 2); ctx.fillRect(x + 1, y - 1, 2, 2); } else { ctx.fillRect(x - 1, y - 2, 1, 3); ctx.fillRect(x + 1, y - 2, 1, 3); }
          ctx.fillStyle = PAL.outline; ctx.fillRect(x, y - 1, 1, 2);
        }
      } else {
        ctx.fillStyle = 'rgba(20,30,50,0.18)'; ctx.fillRect(x - 4, y + 34, 8, 2); ctx.fillRect(x - 3, y + 33, 6, 4);
        const fl = ((c.t * 5) | 0) & 1;
        if (G.sprites.has('seagull')) G.sprites.draw(ctx, 'seagull', x, y, fl, c.vx < 0);
        else {
          ctx.fillStyle = PAL.white;
          ctx.fillRect(x - 1, y, 3, 2);
          if (fl) { ctx.fillRect(x - 5, y - 2, 4, 1); ctx.fillRect(x + 2, y - 2, 4, 1); ctx.fillRect(x - 3, y - 1, 2, 1); ctx.fillRect(x + 2, y - 1, 2, 1); }
          else { ctx.fillRect(x - 5, y + 1, 4, 1); ctx.fillRect(x + 2, y + 1, 4, 1); }
          ctx.fillStyle = PAL.yellow; ctx.fillRect(x + (c.vx < 0 ? -2 : 2), y, 1, 1);
        }
      }
    }
  }
  function drawFlies(ctx, camX, camY) {
    for (const f of flies) {
      const b = 0.5 + 0.5 * Math.sin(f.t * 3 + f.ph), al = Math.min(1, f.t, f.life - f.t) * b;
      if (al < 0.08) continue;
      const x = Math.round(f.x - camX), y = Math.round(f.y - camY);
      ctx.fillStyle = 'rgba(251,232,160,' + (al * 0.28).toFixed(3) + ')'; ctx.fillRect(x - 2, y - 1, 5, 3); ctx.fillRect(x - 1, y - 2, 3, 5);
      ctx.fillStyle = 'rgba(251,240,170,' + al.toFixed(3) + ')'; ctx.fillRect(x, y, 1, 1);
    }
  }

  /* ═════════ 날씨(비) ═════════ */
  const rain = { drops: [], splashes: [], acc: 0 };
  function updateRain(dt) {
    const on = cur === 'island' && state.time.weather === 'rain';
    const vw = G.view.w, vh = G.view.h;
    const want = on ? Math.round((vw * vh) / 430) : 0;
    while (rain.drops.length < want) rain.drops.push({ x: Math.random() * (vw + 80), y: Math.random() * vh, v: U.rand(230, 320), l: 6 + ((Math.random() * 5) | 0) });
    if (rain.drops.length > want) rain.drops.length = want;
    for (const d of rain.drops) {
      d.y += d.v * dt; d.x -= d.v * 0.3 * dt;
      if (d.y > vh + 8) { d.y = -8 - Math.random() * 20; d.x = Math.random() * (vw + 80); }
    }
    if (on) {
      rain.acc += dt * (vw * vh) / 1500;
      while (rain.acc > 1) { rain.acc -= 1; rain.splashes.push({ x: W.cam.x + Math.random() * vw, y: W.cam.y + Math.random() * vh, t: 0 }); }
    }
    for (let i = rain.splashes.length - 1; i >= 0; i--) { const s = rain.splashes[i]; s.t += dt; if (s.t > 0.28) { rain.splashes[i] = rain.splashes[rain.splashes.length - 1]; rain.splashes.pop(); } }
  }
  function drawRain(ctx, camX, camY) {
    if (!rain.drops.length) return;
    ctx.fillStyle = 'rgba(216,243,238,0.55)';
    for (const s of rain.splashes) {
      const x = Math.round(s.x - camX), y = Math.round(s.y - camY);
      if (s.t < 0.09) ctx.fillRect(x, y, 1, 1);
      else if (s.t < 0.18) { ctx.fillRect(x - 1, y - 1, 1, 1); ctx.fillRect(x + 1, y - 1, 1, 1); ctx.fillRect(x, y, 1, 1); }
      else { ctx.fillRect(x - 2, y - 2, 1, 1); ctx.fillRect(x + 2, y - 2, 1, 1); ctx.fillRect(x - 3, y, 2, 1); ctx.fillRect(x + 2, y, 2, 1); }
    }
    ctx.fillStyle = 'rgba(190,224,248,0.66)';
    for (const d of rain.drops) {
      const x = Math.round(d.x), y = Math.round(d.y), h = d.l >> 1;
      ctx.fillRect(x, y, 1, h); ctx.fillRect(x - 1, y + h, 1, d.l - h);
    }
  }

  /* ═════════ 카메라 ═════════ */
  let camFX = 0, camFY = 0, camTX = 0, camTY = 0, camSetT = 0, shakeAmt = 0;
  /* 한 축의 카메라 목표. a·b = UI가 앞/뒤(위/아래)를 가리는 px(G.view.inset).
   * 가려지지 않은 영역의 가운데에 대상을 두고, 맵 끝은 가려진 만큼 더 스크롤된다.
   * 맵이 보이는 영역보다 작으면 그 영역 가운데에 정렬한다. */
  function axisGoal(target, view, mapPx, a, b) {
    const vis = Math.max(16, view - a - b);
    if (mapPx <= vis) return -(a + Math.floor((vis - mapPx) / 2));
    return U.clamp(target - (a + vis / 2), -a, mapPx - view + b);
  }
  function camGoal() {
    const vw = G.view.w, vh = G.view.h, m = W.map || { w: MW, h: MH }, ins = G.view.inset || {};
    const px = (v) => Math.max(0, +v || 0);
    return {
      x: axisGoal(camTX, vw, m.w * TS, px(ins.left), px(ins.right)),
      y: axisGoal(camTY, vh, m.h * TS, px(ins.top), px(ins.bottom)),
    };
  }
  function applyCam() { W.cam.x = Math.round(camFX); W.cam.y = Math.round(camFY); }
  W.setCameraTarget = function (x, y, snap) {
    camTX = x; camTY = y; camSetT = 0;
    if (snap || snapNext) { snapNext = false; const g = camGoal(); camFX = g.x; camFY = g.y; applyCam(); }
  };
  W.shake = function (amount) { shakeAmt = Math.max(shakeAmt, amount == null ? 2 : amount); };
  /* 반짝임 점: 월드 좌표(px)의 1×1 점을 어둠(밤 조명)을 입힌 뒤에 그린다 → 밤에도 또렷하고 나무 수관에도 가려지지 않는다.
   * 그 프레임에만 유효(그린 뒤 비움). 실내 맵에서는 무시. color는 G.PAL 이름 또는 CSS 색 */
  const glints = [];
  W.pushGlint = function (x, y, color) {
    if (cur === 'home' || !(x === +x && y === +y) || glints.length >= 256) return;
    glints.push(x, y, PAL[color] || color || PAL.lyellow);
  };
  G.bus.on('resize', () => { lightCv = null; if (state && W.map) { const g = camGoal(); camFX = g.x; camFY = g.y; applyCam(); } });

  /* ═════════ update ═════════ */
  W.update = function (dt) {
    if (!state || !isl) return;
    time += dt;
    // 게임플레이가 카메라를 잡아 주지 않으면 플레이어를 따라간다
    camSetT += dt;
    if (G.mode !== 'title' && camSetT > 0.4 && state.player.x != null) { camTX = state.player.x; camTY = state.player.y - 8; }
    const g = camGoal(), k = 1 - Math.exp(-dt * 10);
    camFX += (g.x - camFX) * k; camFY += (g.y - camFY) * k;
    if (Math.abs(g.x - camFX) < 0.4) camFX = g.x;
    if (Math.abs(g.y - camFY) < 0.4) camFY = g.y;
    applyCam();
    if (shakeAmt > 0) shakeAmt = Math.max(0, shakeAmt - dt * 9);
    for (const nd of nodes) if (nd.sh > 0) nd.sh = Math.max(0, nd.sh - dt);
    // 불: 켜진 불만 불티와 연기 · 가동 중인 훈제소는 굴뚝에서 옅은 연기
    refreshLights(dt);
    for (const em of emitters) {
      if (em.fire) {
        if (!em.lit) continue;
        em.e -= dt; em.s -= dt;
        const q = FIRE_FX[em.o.id] || FIRE_FX.campfire, x = em.cx + q[0], fy = em.o.ty * TS;
        if (em.e <= 0) { em.e = U.rand(0.1, 0.32); fx.spawn('ember', x + U.rand(-3, 3), fy + q[1], { n: 1 }); }
        if (em.s <= 0) { em.s = U.rand(0.35, 0.6); if (cur === 'island') fx.spawn('smoke', x + U.rand(-2, 2), fy + q[2], { n: 1, sz: q[3] }); }
      } else if (em.smoke) {
        em.s -= dt;
        if (em.s <= 0) {
          em.s = U.rand(0.28, 0.5);
          const c = CHIMNEY[em.o.id] || [em.def.w * 8, -20];
          fx.spawn('smoke', em.o.tx * TS + c[0] + U.rand(-1, 1), em.o.ty * TS + c[1], { n: 1, life: U.rand(2.0, 2.9), sz: 3, al: 0.4 });
        }
      }
    }
    // 유리병 편지: 멀리서도 눈에 띄게 가끔 반짝
    if (cur === 'island') {
      for (const b of bottles) {
        b.sp -= dt;
        if (b.sp > 0) continue;
        b.sp = U.rand(0.9, 2.1);
        const x = b.tx * TS + 8, y = b.ty * TS + 8;
        if (x > W.cam.x - 24 && x < W.cam.x + G.view.w + 24 && y > W.cam.y - 24 && y < W.cam.y + G.view.h + 24) fx.spawn('sparkle', x + U.rand(-5, 5), y + U.rand(-7, 1), { n: 1 });
      }
    }
    updateParts(dt);
    if (cur === 'island') updateAmbient(dt);
    updateRain(dt);
  };

  /* ═════════ render ═════════ */
  let lightCv = null, lightCx = null;
  const draws = [];
  let drawN = 0;
  function pushD(y, fn, arg) {
    let d = draws[drawN];
    if (!d) d = draws[drawN] = { y: 0, fn: null, a: null, i: 0 };
    d.y = y; d.fn = fn; d.a = arg; d.i = drawN++;
  }
  const pushExt = (sortY, fn) => { if (typeof fn === 'function') pushD(+sortY || 0, fn, undefined); };

  function behindTree(nd) { // 플레이어가 나무 뒤에 가려지면 반투명하게
    if (G.mode === 'title' || !state.player || state.player.map === 'home') return false;
    const p = state.player, bx = nd.tx * TS + 8, by = nd.ty * TS + 16;
    return p.y < by - 3 && p.y > by - 42 && Math.abs(p.x - bx) < 13;
  }
  function drawNode(ctx, nd) {
    const def = G.NODES[nd.type];
    const spr = nd.empty && def.emptySprite ? def.emptySprite : def.sprite;
    let x = nd.tx * TS + 8, fr = 0;
    if (nd.sh > 0) x += Math.round(Math.sin(nd.sh * 60) * 2 * Math.min(1, nd.sh / 0.2));
    if (nd.type === 'flower') fr = nd.v % 3;
    else if (nd.type === 'shell') fr = nd.v % 2;
    else if (nd.type === 'tallgrass') fr = ((time * 1.5 + nd.v * 0.37) | 0) % 2;
    G.sprites.draw(ctx, spr, x, nd.ty * TS + 16, fr, false, nd.tree && behindTree(nd) ? 0.5 : null);
  }
  function drawStump(ctx, s) { G.sprites.draw(ctx, s.sprite, s.tx * TS + 8, s.ty * TS + 16, 0); }
  function drawFurn(ctx, o) {
    // 상태별 모습(꺼진 불·덫·훈제소·은신처): frame이 null이면 애니메이션, 숫자면 그 프레임 고정
    const def = G.FURN[o.id], look = lookOf(o, def);
    let fr = 0;
    if (look.frame == null) { if (def.frames) fr = ((time * (def.kind === 'smoker' ? 3 : 7) + o.tx * 1.7) | 0) % def.frames; }
    else fr = look.frame | 0;
    G.sprites.draw(ctx, look.sprite, o.tx * TS, (o.ty + def.h) * TS, fr);
  }
  function drawHome(ctx) {
    const hm = G.HOMES[U.clamp(state.home.tier | 0, 0, G.HOMES.length - 1)];
    G.sprites.draw(ctx, hm.sprite, state.home.tx * TS + 8, state.home.ty * TS, 0);
  }

  function drawLighting(ctx, vw, vh, camX, camY) {
    const indoors = cur === 'home';
    const dk = G.time.darkness() * (indoors ? 0.55 : 1), sun = G.time.sunset(), wth = state.time.weather;
    if (sun > 0.01) { ctx.fillStyle = 'rgba(255,124,52,' + (0.2 * sun * (indoors ? 0.5 : 1)).toFixed(3) + ')'; ctx.fillRect(0, 0, vw, vh); }
    if (!indoors && wth !== 'clear') { ctx.fillStyle = wth === 'rain' ? 'rgba(36,56,104,0.27)' : 'rgba(74,92,124,0.13)'; ctx.fillRect(0, 0, vw, vh); }
    // 빛 목록(화면 좌표)
    const ls = [];
    for (const l of lights) {
      const fl = l.fire ? 1 + 0.05 * Math.sin(time * 11 + l.ph) + 0.03 * Math.sin(time * 23 + l.ph * 2) : 1 + 0.015 * Math.sin(time * 3 + l.ph);
      ls.push({ x: l.x - camX, y: l.y - camY, r: l.r * fl, w: (l.fire ? 1 : 0.75) * l.w });
    }
    // 유리병은 밤에도 달빛에 살짝 반짝인다(따뜻한 글로우 없음)
    if (!indoors && dk > 0.2) for (const b of bottles) ls.push({ x: b.tx * TS + 8 - camX, y: b.ty * TS + 10 - camY, r: 15, w: 0.42, cold: true });
    const p = state.player;
    if (G.mode !== 'title' && p.x != null && (p.map || 'island') === cur && G.inv.has('handlamp')) ls.push({ x: p.x - camX, y: p.y - 9 - camY, r: 56, w: 0.7 });
    if (!indoors) ls.push({ x: state.home.tx * TS + 8 - camX, y: state.home.ty * TS - 9 - camY, r: 30, w: 0.5 });
    if (dk > 0.01) {
      if (!lightCv || lightCv.width !== vw || lightCv.height !== vh) { const cc = G.sprites.canvas(vw, vh); lightCv = cc[0]; lightCx = cc[1]; }
      const lx = lightCx;
      lx.globalCompositeOperation = 'source-over';
      lx.clearRect(0, 0, vw, vh);
      lx.fillStyle = 'rgba(14,18,54,' + (0.72 * dk).toFixed(3) + ')';
      lx.fillRect(0, 0, vw, vh);
      lx.globalCompositeOperation = 'destination-out';
      for (const l of ls) {
        if (l.x < -l.r || l.y < -l.r || l.x > vw + l.r || l.y > vh + l.r) continue;
        const g = lx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
        g.addColorStop(0, 'rgba(0,0,0,' + (0.94 * (0.6 + 0.4 * l.w)).toFixed(3) + ')'); g.addColorStop(0.4, 'rgba(0,0,0,' + (0.66 * l.w).toFixed(3) + ')'); g.addColorStop(0.75, 'rgba(0,0,0,' + (0.2 * l.w).toFixed(3) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
        lx.fillStyle = g;
        lx.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
      }
      ctx.drawImage(lightCv, 0, 0);
    }
    // 따뜻한 글로우
    const ga = 0.035 + 0.15 * dk;
    ctx.globalCompositeOperation = 'lighter';
    for (const l of ls) {
      if (l.x < -l.r || l.y < -l.r || l.x > vw + l.r || l.y > vh + l.r) continue;
      if (l.cold || (l.w < 0.6 && dk < 0.2)) continue;
      const r = l.r * 0.8, g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, r);
      g.addColorStop(0, 'rgba(255,150,58,' + (ga * l.w).toFixed(3) + ')'); g.addColorStop(0.5, 'rgba(255,120,40,' + (ga * 0.45 * l.w).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,100,30,0)');
      ctx.fillStyle = g;
      ctx.fillRect(l.x - r, l.y - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  W.render = function (ctx) {
    if (!state || !isl || !W.map) return;
    const vw = G.view.w, vh = G.view.h, m = W.map, indoors = cur === 'home';
    let camX = W.cam.x, camY = W.cam.y;
    if (shakeAmt > 0.2) { camX += Math.round(U.rand(-shakeAmt, shakeAmt)); camY += Math.round(U.rand(-shakeAmt, shakeAmt)); }
    /* 지형 */
    if (indoors) {
      ctx.fillStyle = PAL.ink; ctx.fillRect(0, 0, vw, vh);
      ctx.drawImage(home.canvas, -camX, -camY);
    } else {
      const fr = isl.frames[((time / FRAME_T) | 0) % NF] || isl.frames[0];
      if (camX < 0 || camY < 0 || camX + vw > PW || camY + vh > PH) { ctx.fillStyle = PAL.deep; ctx.fillRect(0, 0, vw, vh); } // 가려지는 띠(맵 밖)
      const sx = U.clamp(camX, 0, PW - 1), sy = U.clamp(camY, 0, PH - 1);
      const sw = Math.min(vw, PW - sx), sh = Math.min(vh, PH - sy);
      ctx.drawImage(fr, sx, sy, sw, sh, sx - camX, sy - camY, sw, sh);
    }
    ctx.save();
    ctx.translate(-camX, -camY);
    try {
      const tx0 = Math.max(0, Math.floor(camX / TS) - 2), tx1 = Math.min(m.w - 1, Math.floor((camX + vw) / TS) + 2);
      const ty0 = Math.max(0, Math.floor(camY / TS) - 2), ty1 = Math.min(m.h - 1, Math.floor((camY + vh) / TS) + 4);
      drawN = 0;
      if (indoors) drawWindows(ctx); else drawFishes(ctx);
      /* 바닥 가구(밟고 지나가는 것·벽걸이)는 먼저, 나머지는 y정렬 */
      const list = state.placed[cur] || [];
      for (const o of list) {
        const def = G.FURN[o.id];
        if (!def || o.tx > tx1 || o.tx + def.w - 1 < tx0 || o.ty > ty1 || o.ty + def.h - 1 < ty0 - 2) continue;
        if (def.kind === 'floor') drawFurn(ctx, o);
      }
      for (const o of list) {
        const def = G.FURN[o.id];
        if (!def || def.kind === 'floor' || o.tx > tx1 || o.tx + def.w - 1 < tx0 || o.ty > ty1 || o.ty + def.h - 1 < ty0 - 2) continue;
        if (!def.solid) drawFurn(ctx, o);
        else pushD((o.ty + def.h) * TS - 3, drawFurn, o);
      }
      if (!indoors) {
        for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
          const nd = nodeGrid[ty * MW + tx];
          if (!nd) continue;
          const def = G.NODES[nd.type];
          pushD(def.solid ? ty * TS + 13 : (nd.type === 'tallgrass' || nd.type === 'flower' || nd.type === 'mushroom' ? ty * TS + 9 : ty * TS + 2), drawNode, nd);
        }
        for (const k in stumps) { const s = stumps[k]; if (s.tx >= tx0 && s.tx <= tx1 && s.ty >= ty0 && s.ty <= ty1) pushD(s.ty * TS + 13, drawStump, s); }
        pushD(state.home.ty * TS - 3, drawHome, null);
      }
      if (G.mode !== 'title' && G.game && typeof G.game.draw === 'function') G.game.draw(pushExt);
      if (G.ui && typeof G.ui.draw === 'function') G.ui.draw(pushExt);
      const arr = draws.slice(0, drawN);
      arr.sort((p, q) => p.y - q.y || p.i - q.i);
      for (let k = 0; k < arr.length; k++) { const d = arr[k]; if (d.a === undefined) d.fn(ctx); else d.fn(ctx, d.a); }
      /* 파티클·분위기 */
      drawParts(ctx);
      if (!indoors) drawCritters(ctx);
    } finally {
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    drawLighting(ctx, vw, vh, camX, camY);
    if (!indoors) {
      for (let k = 0; k < glints.length; k += 3) { ctx.fillStyle = glints[k + 2]; ctx.fillRect(Math.round(glints[k] - camX), Math.round(glints[k + 1] - camY), 1, 1); }
      drawFlies(ctx, camX, camY); drawRain(ctx, camX, camY);
    }
    glints.length = 0;
  };

  /* ═════════ 검수용: 섬 전체 한 장 ═════════ */
  W.debugOverview = function (show, mode) {
    const [cv, x] = G.sprites.canvas(PW, PH);
    if (mode === 'tiles') {
      const col = {}; col[T.DEEP] = PAL.deep; col[T.SEA] = PAL.sea; col[T.SAND] = PAL.sand; col[T.GRASS] = PAL.green; col[T.FOREST] = PAL.dgreen; col[T.ROCK] = PAL.stone; col[T.POND] = PAL.aqua;
      for (let i = 0; i < MW * MH; i++) {
        x.fillStyle = col[isl.tiles[i]]; x.fillRect((i % MW) * TS, ((i / MW) | 0) * TS, TS, TS);
        if (isl.meadow[i]) { x.fillStyle = PAL.lgreen; x.fillRect((i % MW) * TS + 4, ((i / MW) | 0) * TS + 4, 8, 8); }
        if (WALK[isl.tiles[i]] && !isl.reach[i]) { x.fillStyle = PAL.red; x.fillRect((i % MW) * TS + 6, ((i / MW) | 0) * TS + 6, 4, 4); }
      }
      const nc = { tree_pine: 'pine', tree_broad: 'mgreen', tree_palm: 'orange', rock: 'ddstone', ore: 'red', bush_berry: 'purple', mushroom: 'brown', flower: 'pink', tallgrass: 'lyellow', branch: 'bark', pebble: 'white', driftwood: 'dbrown', shell: 'lblue', crate: 'yellow', bottle: 'ember' };
      for (const nd of nodes) { x.fillStyle = PAL[nc[nd.type]] || '#f0f'; x.fillRect(nd.tx * TS + 4, nd.ty * TS + 4, 8, 8); }
      x.fillStyle = PAL.ember; x.fillRect(hbox.x0, hbox.y0, hbox.x1 - hbox.x0, hbox.y1 - hbox.y0);
      x.fillStyle = PAL.white; x.fillRect(state.home.tx * TS + 3, state.home.ty * TS + 3, 10, 10);
    } else {
      x.drawImage(isl.frames[0], 0, 0);
      const ds = [];
      for (const nd of nodes) ds.push([nd.ty * TS + (G.NODES[nd.type].solid ? 13 : 2), () => drawNode(x, nd)]);
      for (const o of state.placed.island) ds.push([(o.ty + 1) * TS, () => drawFurn(x, o)]);
      ds.push([state.home.ty * TS - 3, () => drawHome(x)]);
      ds.sort((p, q) => p[0] - q[0]);
      for (const d of ds) d[1]();
    }
    if (mode === 'tiles' || mode === 'bottles') { // 유리병 위치를 고리로 표시
      for (const b of isl.bottleDefs || []) { // 아직 오지 않은 자리도 표시
        const bx = b.tx * TS + 8, by = b.ty * TS + 8;
        x.fillStyle = PAL.white; x.fillRect(bx - 14, by - 14, 28, 3); x.fillRect(bx - 14, by + 11, 28, 3); x.fillRect(bx - 14, by - 14, 3, 28); x.fillRect(bx + 11, by - 14, 3, 28);
        x.fillStyle = PAL.red; x.fillRect(bx - 13, by - 13, 26, 1); x.fillRect(bx - 13, by + 12, 26, 1); x.fillRect(bx - 13, by - 13, 1, 26); x.fillRect(bx + 12, by - 13, 1, 26);
      }
    }
    if (show) {
      let el = document.getElementById('world-overview');
      if (!el) { el = document.createElement('canvas'); el.id = 'world-overview'; document.body.appendChild(el); }
      const sc = Math.min(window.innerWidth / PW, window.innerHeight / PH);
      el.width = PW; el.height = PH;
      el.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;image-rendering:pixelated;background:#000;width:' + Math.floor(PW * sc) + 'px;height:' + Math.floor(PH * sc) + 'px';
      el.getContext('2d').drawImage(cv, 0, 0);
    }
    return cv;
  };

  /* 불이 꺼지거나 다시 붙을 때, 훈제소 상태가 바뀔 때 빛·파티클 목록을 곧바로 고친다
   * (이벤트 없이 상태만 바뀌어도 update가 매 프레임 다시 읽는다) */
  for (const ev of ['fire:out', 'fire:fed', 'smoke:change', 'smoke:done', 'placed', 'unplaced']) {
    G.bus.on(ev, () => { if (state && isl && W.map) { try { refreshEmitters(); } catch (e) { console.error('[world:' + ev + ']', e); } } });
  }

  /* ═════════ 디버그 훅 ═════════ */
  G.debug = G.debug || {};
  const D = (G.debug.world = G.debug.world || {});
  /** 지금 섬에 놓여 있는 유리병 좌표 [{tx, ty}] (아직 오지 않은 병·주운 병 제외) */
  D.bottles = function () { return bottles.map((b) => ({ tx: b.tx, ty: b.ty })); };
  /** 시드로 정해진 유리병 4곳(주웠는지·나타났는지와 무관, 문에서 가까운 순) [{tx, ty, slot, day(나타나는 날)}] */
  D.bottleSites = function () { return ((isl && isl.bottleDefs) || []).map((b) => ({ tx: b.tx, ty: b.ty, slot: b.slot, day: b.day })); };
  /** 지금 켜져 있는 가구 빛 [{id, tx, ty, x, y, r}] (현재 맵). 상태를 그 자리에서 다시 읽는다.
   *  방금 꺼져서 잦아드는 중(약 0.5초)인 불빛은 넣지 않는다 */
  D.lights = function () {
    if (!state || !isl) return [];
    refreshLights(0);
    return lights.filter((l) => l.em.lit).map((l) => ({ id: l.o.id, tx: l.o.tx, ty: l.o.ty, x: l.x, y: l.y, r: Math.round(l.r0) }));
  };
  /** 문에서 걸어서(단단한 노드·가구·쉼터를 피해) 그 칸에 갈 수 있나 */
  D.reachable = function (tx, ty) {
    if (!state || !isl) return false;
    const seen = new Uint8Array(MW * MH), q = [state.home.ty * MW + state.home.tx];
    seen[q[0]] = 1;
    for (let h = 0; h < q.length; h++) {
      const i = q[h];
      if (i === ty * MW + tx) return true;
      for (const j of [i - 1, i + 1, i - MW, i + MW]) {
        if (j < 0 || j >= MW * MH || seen[j] || !WALK[isl.tiles[j]] || solidIsl[j] || inHomeRect(j % MW, (j / MW) | 0)) continue;
        seen[j] = 1; q.push(j);
      }
    }
    return false;
  };
})();
