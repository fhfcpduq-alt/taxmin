/* 모닥불 섬 — sprites_objs.js (도트 B)
 * 자연물 · 집 외관 · 가구(f_<id>) · 아이템 아이콘(i_<id>)
 * 작은 것은 문자 격자, 큰 것은 픽셀 버퍼(Buf)에 도형으로 그린 뒤 외곽선을 자동으로 두른다.
 * 색은 G.PAL만 쓴다(그림자만 rgba). 빛은 위-왼쪽에서 온다.
 */
(function () {
  'use strict';
  const G = window.G;
  if (!G || !G.sprites) return;
  const PAL = G.PAL, S = G.sprites;
  const SHADOW = 'rgba(27,26,38,0.22)';

  /* 격자용 글자 → 팔레트 키 */
  const LG = {
    o: 'outline', k: 'ink', N: 'night', W: 'white', c: 'cream', h: 'khaki', t: 'tan', b: 'brown', d: 'dbrown', K: 'bark',
    r: 'red', R: 'dred', O: 'orange', y: 'yellow', Y: 'lyellow', l: 'lgreen', g: 'green', m: 'mgreen', G: 'dgreen', p: 'pine', P: 'dpine',
    f: 'foam', a: 'aqua', s: 'sea', S: 'dsea', D: 'deep', A: 'abyss', n: 'sand', u: 'dsand', w: 'wetsand',
    1: 'lstone', 2: 'stone', 3: 'dstone', 4: 'ddstone', i: 'pink', v: 'purple', B: 'blue', L: 'lblue', q: 'skin', Q: 'skin2', e: 'ember', E: 'glow',
  };

  /* ───────── 픽셀 버퍼 ───────── */
  function Buf(w, h) { this.w = w; this.h = h; this.d = new Array(w * h).fill(null); this.sh = {}; }
  const BP = Buf.prototype;
  BP.get = function (x, y) { return (x < 0 || y < 0 || x >= this.w || y >= this.h) ? null : this.d[y * this.w + x]; };
  /** c: 팔레트 키 | null(지우기) | 함수(x,y,원래색)→색(undefined면 그대로) */
  BP.set = function (x, y, c) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    if (typeof c === 'function') { c = c(x, y, this.d[y * this.w + x]); if (c === undefined) return this; }
    this.d[y * this.w + x] = c;
    return this;
  };
  BP.rect = function (x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; };
  BP.line = function (x0, y0, x1, y1, c) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    for (;;) {
      this.set(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
    return this;
  };
  /** 채운 타원. 중심은 픽셀 모서리 좌표(예: 8,8 = 16칸의 한가운데) */
  BP.ell = function (cx, cy, rx, ry, c) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, c);
      }
    }
    return this;
  };
  /** 채운 다각형 (점은 픽셀 모서리 좌표) */
  BP.poly = function (pts, c) {
    let y0 = Infinity, y1 = -Infinity;
    for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
      const yc = y + 0.5, xs = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], q = pts[(i + 1) % pts.length];
        if ((a[1] <= yc && q[1] > yc) || (q[1] <= yc && a[1] > yc)) xs.push(a[0] + (yc - a[1]) / (q[1] - a[1]) * (q[0] - a[0]));
      }
      xs.sort((m, n) => m - n);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.set(x, y, c);
    }
    return this;
  };
  /** 문자 격자 찍기 */
  BP.grid = function (rows, ox, oy, legend) {
    ox = ox || 0; oy = oy || 0;
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j];
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch === '.' || ch === ' ') continue;
        const c = (legend && legend[ch]) || LG[ch];
        if (!c) { console.error('[sprites_objs] 모르는 글자', ch, row); continue; }
        this.set(ox + i, oy + j, c);
      }
    }
    return this;
  };
  /** 불투명 픽셀 가장자리(4방향)에 외곽선 */
  BP.outline = function (c) {
    c = c || 'outline';
    const add = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.d[y * this.w + x]) continue;
      if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) add.push(y * this.w + x);
    }
    for (const i of add) this.d[i] = c;
    return this;
  };
  /** 모든 불투명 픽셀에 fn(x,y,c) → 새 색(undefined면 그대로) */
  BP.map = function (fn) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const c = this.d[y * this.w + x];
      if (!c) continue;
      const n = fn(x, y, c);
      if (n !== undefined) this.d[y * this.w + x] = n;
    }
    return this;
  };
  /** 바닥 그림자(반투명 타원). 스프라이트 픽셀 아래에만 깔린다 */
  BP.shadow = function (cx, cy, rx, ry) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1 && x >= 0 && y >= 0 && x < this.w && y < this.h) this.sh[y * this.w + x] = 1;
    }
    return this;
  };
  /** 다른 버퍼를 위에 덮기 */
  BP.blit = function (src, dx, dy) {
    dx = dx || 0; dy = dy || 0;
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const c = src.d[y * src.w + x];
      if (c) this.set(dx + x, dy + y, c);
    }
    for (const k in src.sh) { const x = k % src.w, y = (k - x) / src.w; if (dx + x >= 0 && dx + x < this.w && dy + y >= 0 && dy + y < this.h) this.sh[(dy + y) * this.w + dx + x] = 1; }
    return this;
  };
  BP.clone = function () { const b = new Buf(this.w, this.h); b.d = this.d.slice(); b.sh = Object.assign({}, this.sh); return b; };

  /** 버퍼(들)를 가로로 이어 붙여 등록 */
  function reg(name, frames, anchor) {
    if (!Array.isArray(frames)) frames = [frames];
    const fw = frames[0].w, fh = frames[0].h;
    const [cv, x] = S.canvas(fw * frames.length, fh);
    frames.forEach((b, f) => {
      x.fillStyle = SHADOW;
      for (const k in b.sh) { if (b.d[k]) continue; const px = k % fw; x.fillRect(f * fw + px, (k - px) / fw, 1, 1); }
      for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) {
        const c = b.d[j * fw + i];
        if (!c) continue;
        x.fillStyle = PAL[c] || c;
        x.fillRect(f * fw + i, j, 1, 1);
      }
    });
    return S.define(name, cv, { fw, fh, anchor: anchor || 'tl' });
  }

  /** 문자 격자 → 버퍼. h보다 줄이 적으면 위쪽을 비워 아래로 붙인다(align 'c'면 가운데) */
  function gb(rows, opt) {
    opt = opt || {};
    const w = opt.w || 16, h = opt.h || 16;
    const b = new Buf(w, h);
    for (const r of rows) if (r.length !== w) console.error('[sprites_objs] 격자 폭이 ' + w + '이 아님: "' + r + '" (' + r.length + ')');
    if (rows.length > h) console.error('[sprites_objs] 격자가 너무 김', rows[0]);
    const oy = opt.align === 'c' ? Math.floor((h - rows.length) / 2) : opt.align === 't' ? 0 : h - rows.length;
    b.grid(rows, 0, oy, opt.legend);
    return b;
  }
  /** 격자 + 외곽선 + (선택) 외곽선 뒤에 덧그리는 격자 */
  function gbo(rows, opt, over) {
    const b = gb(rows, opt).outline();
    if (over) b.blit(gb(over, opt));
    return b;
  }

  /* 둥근 돌 하나(외곽선 포함) */
  function stoneBlob(b, cx, cy, rx, ry, dark) {
    b.ell(cx, cy, rx + 1, ry + 1, 'outline');
    b.ell(cx, cy, rx, ry, dark ? 'dstone' : 'stone');
    b.ell(cx + 0.6, cy + 0.9, rx - 0.3, ry - 0.5, (x, y, c) => (c === 'stone' || c === 'dstone') ? (dark ? 'ddstone' : 'dstone') : undefined);
    b.ell(cx - 0.3, cy - 0.4, rx - 0.3, ry - 0.4, (x, y, c) => (c === 'stone' || c === 'dstone' || c === 'ddstone') ? (dark ? 'dstone' : 'stone') : undefined);
    b.ell(cx - rx * 0.35, cy - ry * 0.45, Math.max(0.8, rx * 0.5), Math.max(0.6, ry * 0.4), (x, y, c) => c === 'outline' || !c ? undefined : (dark ? 'stone' : 'lstone'));
    return b;
  }

  /* ════════════════ 1. 자연물 ════════════════ */

  /* ── 소나무: 층층이 처진 가지 ── */
  function pineTier(b, cx, top, bot, hw, flat) {
    const H = bot - top;
    for (let y = top; y <= bot + 2; y++) {
      const t = Math.min(1, (y - top) / H);
      const half = 0.9 + (hw - 0.9) * Math.pow(t, 0.82);
      for (let x = Math.floor(cx - half); x < Math.ceil(cx + half); x++) {
        const u = (x + 0.5 - cx) / half;
        if (Math.abs(u) > 1) continue;
        if (y > bot) { // 톱니처럼 처진 아랫단
          const k = ((x - cx) % 5 + 5) % 5;
          const depth = k === 2 ? 2 : (k === 1 || k === 3) ? 1 : 0;
          if (y - bot > depth) continue;
        }
        if (flat) { b.set(x, y, (px, py, c) => (c ? flat : undefined)); continue; }
        let c = 'dgreen';
        if (y >= bot) c = u < -0.05 ? 'dgreen' : 'pine';              // 처진 아랫단
        else if (u > 0.5) c = 'pine';
        else if (u < 0.16 && t > 0.1) c = 'mgreen';
        if (u < -0.12 && u > -0.92 && t > 0.25 && y < bot && (x * 2 + y) % 5 < 2) c = 'green'; // 빛 받은 잎 뭉치
        if (u < -0.45 && t > 0.4 && y < bot - 1 && (x * 2 + y) % 5 === 0) c = 'lgreen';
        if (u > 0.7 && y < bot && (x + y) % 3 === 0) c = 'dpine';
        b.set(x, y, c);
      }
    }
  }
  function makePine() {
    const b = new Buf(32, 48);
    // 줄기
    b.rect(13, 36, 6, 11, 'dbrown').rect(13, 36, 2, 11, 'brown').rect(18, 36, 1, 11, 'bark');
    b.rect(12, 45, 8, 2, 'dbrown').rect(12, 45, 2, 2, 'brown').rect(19, 45, 1, 2, 'bark');
    b.rect(13, 36, 6, 3, 'bark');
    const tiers = [[25, 39, 13.5], [16, 30, 11], [8, 21, 8.5], [2, 13, 5.5]];
    tiers.forEach((t, i) => {
      if (i > 0) pineTier(b, 16, t[0] + 2, t[1] + 2, t[2], 'pine'); // 위층이 아래층에 드리우는 그늘
      pineTier(b, 16, t[0], t[1], t[2]);
    });
    b.set(15, 2, 'mgreen').set(15, 3, 'mgreen');
    b.outline();
    b.shadow(16, 46, 12, 2.6);
    return b;
  }

  /* ── 참나무: 뭉게뭉게 둥근 잎 ── */
  function makeBroad() {
    const b = new Buf(32, 48);
    // 줄기(아래로 살짝 벌어짐)
    b.rect(13, 26, 7, 21, 'dbrown').rect(13, 26, 2, 21, 'brown').rect(19, 26, 1, 21, 'bark');
    b.rect(12, 44, 9, 3, 'dbrown').rect(12, 44, 2, 3, 'brown').rect(20, 44, 1, 3, 'bark');
    b.set(16, 40, 'bark').set(16, 41, 'bark').set(17, 37, 'bark').set(15, 43, 'brown');
    b.rect(13, 30, 7, 5, 'bark');
    // 가지 갈라짐
    b.line(13, 33, 10, 30, 'dbrown').line(19, 33, 22, 30, 'bark');
    const blobs = [[16, 15, 12], [8.5, 19.5, 7.5], [23.5, 19.5, 7.5], [11, 9.5, 7.5], [21, 9.5, 7.5], [12, 26, 6.5], [20, 26, 6.5]];
    const leaf = { dgreen: 1, mgreen: 1, green: 1, lgreen: 1, pine: 1 };
    for (const o of blobs) b.ell(o[0], o[1], o[2], o[2], 'dgreen');
    for (const o of blobs) b.ell(o[0] - 1, o[1] - 1.6, o[2] - 1.6, o[2] - 1.6, 'mgreen');
    // 밝은 잎 뭉치
    const tufts = [[10.5, 8.5, 4.6], [6.5, 17, 3.8], [17.5, 12.5, 4.6], [22.5, 7.5, 3.2], [13, 21, 3.4], [25, 16.5, 2.8], [19.5, 22.5, 2.4]];
    for (const o of tufts) {
      b.ell(o[0] + 0.9, o[1] + 1.1, o[2], o[2], (x, y, c) => (c === 'mgreen' ? 'dgreen' : undefined)); // 뭉치 아래 그늘
    }
    for (const o of tufts) b.ell(o[0], o[1], o[2], o[2], (x, y, c) => (leaf[c] ? 'green' : undefined));
    for (const o of tufts) b.ell(o[0] - o[2] * 0.3, o[1] - o[2] * 0.42, o[2] * 0.48, o[2] * 0.34, (x, y, c) => (c === 'green' ? 'lgreen' : undefined));
    // 잎 아랫면 그늘
    const isLeaf = (x, y) => !!leaf[b.get(x, y)];
    const under = [];
    for (let y = 0; y < 48; y++) for (let x = 0; x < 32; x++) {
      if (!isLeaf(x, y)) continue;
      if (!isLeaf(x, y + 1) || (!isLeaf(x, y + 2) && x > 9)) under.push([x, y]);
    }
    for (const p of under) b.set(p[0], p[1], 'pine');
    b.outline();
    b.shadow(16, 46, 12, 2.6);
    return b;
  }

  /* ── 야자나무 ── */
  function frond(b, x0, y0, cx, cy, x1, y1, len, back) {
    const N = 60;
    for (let i = 0; i <= N; i++) {
      const s = i / N, a = (1 - s) * (1 - s), m = 2 * s * (1 - s), z = s * s;
      const x = a * x0 + m * cx + z * x1, y = a * y0 + m * cy + z * y1;
      // 접선 → 아래쪽을 향한 법선
      let tx = 2 * (1 - s) * (cx - x0) + 2 * s * (x1 - cx), ty = 2 * (1 - s) * (cy - y0) + 2 * s * (y1 - cy);
      const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      let nx = -ty, ny = tx;
      if (ny < 0) { nx = -nx; ny = -ny; }
      const L = len * Math.pow(Math.sin(Math.PI * Math.min(1, s * 0.92 + 0.08)), 0.7);
      const stripe = Math.floor(s * 16) % 2;
      for (let k = L; k >= -L * 0.3; k -= 0.5) {
        let c = back ? (stripe ? 'pine' : 'dgreen') : (stripe ? 'dgreen' : 'mgreen');
        if (k > L - 0.9 && !back) c = 'dgreen';
        b.set(x + nx * k, y + ny * k, c);
      }
    }
    for (let i = 0; i <= N; i++) { // 잎맥(밝은 선)
      const s = i / N, a = (1 - s) * (1 - s), m = 2 * s * (1 - s), z = s * s;
      b.set(a * x0 + m * cx + z * x1, a * y0 + m * cy + z * y1, back ? 'mgreen' : (s < 0.75 ? 'lgreen' : 'green'));
    }
  }
  function makePalm(nuts) {
    const b = new Buf(32, 48);
    // 줄기(살짝 휨)
    for (let y = 46; y >= 14; y--) {
      const t = (46 - y) / 32;
      const xc = 16 + 2.2 * Math.sin(t * 2.6) - t * 1.2;
      const half = (t < 0.08 ? 3.4 : 2.8) - 0.7 * t;
      const ring = (46 - y) % 4 === 1;
      for (let x = Math.round(xc - half); x < Math.round(xc + half); x++) {
        const u = (x + 0.5 - xc) / half;
        let c = u < -0.45 ? 'khaki' : u > 0.4 ? 'brown' : 'tan';
        if (ring) c = u > 0.4 ? 'dbrown' : 'brown';
        b.set(x, y, c);
      }
    }
    const X = 16, Y = 14;
    // 뒤쪽 잎(어두움)
    frond(b, X, Y, 11, 1, 4, 6, 3.2, true);
    frond(b, X, Y, 21, 1, 28, 6, 3.2, true);
    frond(b, X, Y, 16, 4, 16, 3, 2.2, true);
    // 앞쪽 잎
    frond(b, X, Y, 9, 15, 6, 27, 3.4, false);
    frond(b, X, Y, 23, 15, 26, 27, 3.4, false);
    frond(b, X, Y, 6, 4, 1.5, 17, 4.6, false);
    frond(b, X, Y, 26, 4, 30.5, 17, 4.6, false);
    b.ell(16, 14, 2.6, 2.2, 'dgreen');
    if (nuts) {
      const nut = (cx, cy) => { b.ell(cx, cy, 2.6, 2.6, 'outline').ell(cx, cy, 1.9, 1.9, 'dbrown').set(cx - 1, cy - 1, 'brown').set(cx - 1, cy - 2, 'tan'); };
      nut(13, 18); nut(19, 18); nut(16, 20);
    }
    b.outline();
    b.shadow(16, 46, 9, 2.4);
    return b;
  }

  reg('tree_pine', makePine(), 'bc');
  reg('tree_broad', makeBroad(), 'bc');
  reg('tree_palm', makePalm(true), 'bc');
  reg('tree_palm_empty', makePalm(false), 'bc');

  /* ── 16×16 소품 ── */
  const nat = (name, frames) => reg(name, frames, 'bc');
  const sh = (b, rx, ry) => b.shadow(8, 14.2, rx || 6, ry || 1.8);

  nat('stump', sh(gbo([
    '.....cccccc.....',
    '...cchhhhhhcc...',
    '...chhtbbthhc...',
    '...chtbhhbthc...',
    '...thhtbbthht...',
    '...btthhhhttd...',
    '...bdbbdbbbdK...',
    '...bdbbdbbbdK...',
    '..bbdbbdbbbdKK..',
    '................',
  ]), 7, 2));

  const ROCK = [
    '......1111......',
    '....11112222....',
    '...1112222223...',
    '..11122222233...',
    '..112222322333..',
    '.1122223222333..',
    '.1222232223333..',
    '.12222222233334.',
    '.22222222333344.',
    '.22322223333444.',
    '.23332233334444.',
    '..333333344444..',
    '................',
  ];
  nat('rock', sh(gbo(ROCK), 8, 2));
  {
    const b = gb(ROCK);
    // 철 반점(녹슨 주황 + 반짝임)
    const spot = (x, y) => { b.set(x, y, 'orange').set(x + 1, y, 'orange').set(x, y + 1, 'brown').set(x + 1, y + 1, 'dbrown'); };
    spot(5, 6); spot(9, 5); spot(4, 11); spot(8, 9); spot(11, 11); spot(12, 8);
    b.set(5, 6, 'yellow').set(8, 9, 'yellow').set(12, 8, 'yellow').set(9, 5, 'lyellow');
    nat('ore', sh(b.outline(), 8, 2));
  }

  const BUSH = [
    '.....ggg..gg....',
    '...gglllggglg...',
    '..gllgggmgggmm..',
    '..glggmggggmmm..',
    '.ggggmmggmggmmG.',
    '.gggmggggmmmmGG.',
    '.gmggggmmmmmGGG.',
    '.mmgmmmmmmmGGGG.',
    '.mmmmmmGmmGGGGG.',
    '..mGmmGGGGGGGG..',
    '...GGGpGGGGpGG..',
    '................',
  ];
  nat('bush', sh(gbo(BUSH), 7, 2));
  {
    const b = gb(BUSH);
    const berry = (x, y) => { b.set(x, y, 'pink').set(x + 1, y, 'red').set(x, y + 1, 'red').set(x + 1, y + 1, 'dred'); };
    berry(4, 7); berry(8, 6); berry(11, 9); berry(6, 11); berry(12, 6); berry(2, 10);
    nat('bush_berry', sh(b.outline(), 7, 2));
  }

  nat('mushroom', sh(gbo([
    '.....bbbb.......',
    '...bbtttbb......',
    '..bthcttbbb.....',
    '..btttbbbbd.....',
    '..dbbbbbbdd.tt..',
    '....ccchd..tctb.',
    '....cchh...bbbd.',
    '....cch.....ch..',
    '....cchh....ch..',
    '................',
  ]), 6, 1.6));

  {
    const rows = [
      '......XX........',
      '....XXXXXX......',
      '....XXyyXX.XX...',
      '....XxyYxXXXXX..',
      '.....xxxx.XyyX..',
      '......gm..xXXx..',
      '..ll..gm...mx...',
      '.llgm.gm..lm....',
      '...mmmgm.lgm....',
      '.....mmmmmm.....',
      '................',
    ];
    const vars = [{ X: 'pink', x: 'red' }, { X: 'lyellow', x: 'yellow' }, { X: 'lblue', x: 'blue' }];
    nat('flower', vars.map((v) => sh(gbo(rows, { legend: Object.assign({}, v, { y: 'yellow', Y: 'orange' }) }), 4, 1.4)));
    // 노란 꽃은 꽃술을 주황으로
  }

  {
    const rows = [
      '....l.....l.....',
      '....l..l..gl....',
      '...lg..l..gl....',
      '...lg.lg.lgg.l..',
      '..llg.lg.lgg.g..',
      '..lggglgglggglg.',
      '..lgggmgglgmglg.',
      '...ggmmgmggmgg..',
      '...gmgmgmmgmmg..',
      '....mmGmmGmmm...',
      '.....mGmmmGm....',
      '................',
    ];
    const a = gb(rows);
    // 두 번째 프레임: 윗부분이 오른쪽으로 1px 쏠림
    const b2 = new Buf(16, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = a.get(x, y); if (c) b2.set(x + (y < 9 ? 1 : 0), y, c); }
    nat('tallgrass', [sh(a.outline(), 5, 1.4), sh(b2.outline(), 5, 1.4)]);
  }

  nat('branch', gbo([
    '.........tt.....',
    '..........tb.lg.',
    '..tt.......tblg.',
    '.tbbtttttttbb...',
    '..bbbbbbbbbbbt..',
    '...........dbbt.',
    '................',
  ]));

  nat('pebble', sh(gbo([
    '......111.......',
    '.....11222......',
    '.....122223.....',
    '..11.222233.11..',
    '.1223.33333.123.',
    '.2333.......233.',
    '................',
  ]), 7, 1.4));

  nat('driftwood', sh(gbo([
    '..........h.....',
    '.........hht....',
    '..hhhhhhhhtt.h..',
    '.hcchhhhhthhhht.',
    '.htbhthhttthhtt.',
    '.tttttttbbtttb..',
    '..bbbbbbb..bb...',
    '................',
  ]), 7, 1.4));

  nat('shell', [
    gbo([
      '.....WiWiWi.....',
      '...cicicicici...',
      '..icicicicicic..',
      '..icicicicicic..',
      '...cicicicici...',
      '....icicicic....',
      '.....tttttt.....',
      '................',
    ]),
    gbo([
      '..........ccc...',
      '........ccvcc...',
      '......ccvccvc...',
      '....WcvccvccO...',
      '...WccvcvccOO...',
      '..cQQccvccOO....',
      '..cQQQcccOO.....',
      '...cccccO.......',
      '................',
    ]),
  ]);

  {
    // 표류 상자: 밧줄을 두른 나무 궤짝
    const b = new Buf(16, 16);
    b.rect(1, 4, 14, 11, 'brown');
    b.rect(1, 4, 14, 3, 'tan').rect(1, 4, 14, 1, 'khaki').rect(1, 6, 14, 1, 'dbrown'); // 뚜껑
    for (const x of [4, 11]) b.rect(x, 7, 1, 7, 'dbrown');                             // 판자 틈
    b.rect(1, 7, 1, 7, 'tan').rect(14, 5, 1, 10, 'dbrown').rect(1, 14, 14, 1, 'dbrown');
    b.rect(2, 10, 12, 1, 'dbrown');
    b.rect(7, 4, 2, 11, 'cream').rect(8, 4, 1, 11, 'khaki');                            // 세로 밧줄
    b.rect(1, 9, 14, 1, 'cream').rect(1, 10, 14, 1, 'khaki');                           // 가로 밧줄
    b.rect(6, 8, 4, 3, 'cream').set(9, 10, 'khaki').set(8, 10, 'khaki').set(7, 9, 'khaki'); // 매듭
    b.set(12, 13, 'mgreen').set(13, 13, 'green').set(13, 12, 'mgreen');                 // 붙어 온 해초
    b.outline();
    nat('crate', sh(b, 8, 1.8));
  }

  /* ════════════════ 2. 집 외관 ════════════════ */

  /* ── home0: 작은 A형 텐트 48×40 ── */
  function makeHome0() {
    const b = new Buf(48, 40);
    const L = 4, R = 44, BY = 37, AX = 24, FY = 12, D = 8;
    // 지붕 옆면(뒤로 뻗은 두께)
    b.poly([[AX, FY - D], [AX, FY], [L, BY], [L, BY - D]], 'orange');
    b.poly([[AX, FY - D], [R, BY - D], [R, BY], [AX, FY]], 'dred');
    // 옆면 밝은 능선과 밑단 줄무늬
    b.line(AX - 1, FY - D, L, BY - D - 1, (x, y, c) => (c === 'orange' ? 'yellow' : undefined));
    for (let i = 0; i < 2; i++) {
      b.line(AX - 1, FY - 3 + i, L, BY - 4 + i, (x, y, c) => (c === 'orange' ? 'cream' : undefined));
      b.line(AX, FY - 3 + i, R - 1, BY - 4 + i, (x, y, c) => (c === 'dred' ? 'khaki' : undefined));
    }
    // 앞면 천
    b.poly([[AX, FY], [R, BY], [L, BY]], 'cream');
    b.map((x, y, c) => {
      if (c !== 'cream') return;
      const half = (y - FY) / (BY - FY) * (R - AX);
      const u = (x + 0.5 - AX) / Math.max(1, half);
      if (u > 0.55) return 'khaki';
      if (u < -0.6 && y < BY - 2) return 'white';
      if (y >= BY - 1) return 'khaki';
    });
    // 문(안쪽이 보이는 틈)
    b.poly([[AX, 17], [AX + 8, BY], [AX - 8, BY]], 'night');
    b.poly([[AX, 22], [AX + 5, BY], [AX - 5, BY]], 'ink');
    b.rect(AX - 6, BY - 2, 12, 2, (x, y, c) => (c === 'ink' || c === 'night' ? 'dbrown' : undefined)); // 바닥 깔개
    b.rect(AX - 4, BY - 2, 5, 1, (x, y, c) => (c === 'dbrown' ? 'orange' : undefined));
    // 말아 올린 문자락
    b.line(AX - 1, 17, AX - 9, BY - 1, 'tan').line(AX, 17, AX + 8, BY - 1, 'tan');
    b.line(AX - 2, 18, AX - 10, BY - 1, 'white').line(AX + 1, 18, AX + 9, BY - 1, 'khaki');
    b.set(AX - 6, 28, 'orange').set(AX + 5, 28, 'orange'); // 묶는 끈
    b.set(AX - 1, 14, 'tan').set(AX, 14, 'tan').set(AX - 1, 15, 'tan').set(AX, 15, 'tan'); // 환기창
    // 폴대 끝
    b.rect(AX - 1, FY - D - 3, 2, 3, 'dbrown').set(AX - 1, FY - D - 3, 'brown');
    b.outline();
    // 로프와 팩(외곽선 없이 얇게)
    b.line(9, 27, 1, 37, 'cream').line(38, 27, 46, 37, 'khaki');
    b.rect(0, 37, 2, 2, 'outline').set(0, 36, 'dbrown').rect(46, 37, 2, 2, 'outline').set(47, 36, 'dbrown');
    b.shadow(24, 37.5, 23, 2.4);
    return b;
  }
  reg('home0', makeHome0(), 'bc');

  /* ── home1: 벨 텐트 64×56 ── */
  function makeHome1() {
    const b = new Buf(64, 56);
    const CX = 32, TOP = 8;
    const eaveY = (dx) => 31 + 3.4 * Math.sqrt(Math.max(0, 1 - (dx / 28.5) * (dx / 28.5)));
    const botY = (dx) => 46 + 6 * Math.sqrt(Math.max(0, 1 - (dx / 27) * (dx / 27)));
    const roofHalf = (y) => 1.6 + 26.4 * Math.pow(Math.max(0, (y - TOP) / 23), 1.18);
    // 벽(원통)
    for (let x = 6; x < 58; x++) {
      const dx = x + 0.5 - CX, u = dx / 26;
      for (let y = Math.floor(eaveY(dx)); y <= Math.round(botY(dx)); y++) {
        let c = u < -0.72 ? 'khaki' : u < -0.3 ? 'white' : u < 0.3 ? 'cream' : u < 0.7 ? 'khaki' : 'tan';
        if (y >= Math.round(botY(dx)) - 1) c = u < 0.3 ? 'khaki' : 'tan';
        b.set(x, y, c);
      }
    }
    // 지붕(원뿔)
    for (let y = TOP; y < 36; y++) {
      for (let x = 2; x < 62; x++) {
        const dx = x + 0.5 - CX;
        const half = Math.min(28, roofHalf(y));
        if (Math.abs(dx) > half || y > eaveY(dx)) continue;
        const u = dx / half;
        let c = u < -0.62 ? 'cream' : u < -0.15 ? 'white' : u < 0.3 ? 'cream' : u < 0.68 ? 'khaki' : 'tan';
        b.set(x, y, c);
      }
    }
    // 지붕 이음선(꼭대기에서 처마로)
    for (const u of [-0.72, -0.38, 0, 0.38, 0.72]) {
      for (let y = TOP + 3; y < 35; y++) {
        const half = Math.min(28, roofHalf(y));
        const x = Math.round(CX + u * half - 0.5);
        if (y > eaveY(x + 0.5 - CX) - 1) continue;
        b.set(x, y, (px, py, c) => (c === 'white' ? 'cream' : c === 'cream' ? 'khaki' : c === 'khaki' ? 'tan' : c === 'tan' ? 'brown' : undefined));
      }
    }
    // 처마 장식 띠(주황) + 그 아래 그늘
    for (let x = 3; x < 61; x++) {
      const dx = x + 0.5 - CX;
      if (Math.abs(dx) > 28.2) continue;
      const ey = Math.round(eaveY(dx));
      const dark = dx > 9;
      b.set(x, ey - 1, dark ? 'dred' : 'orange').set(x, ey, dark ? 'dred' : 'orange');
      if (((x % 4) + 4) % 4 < 2) b.set(x, ey + 1, dark ? 'dred' : 'orange'); // 물결 밑단
      else if (Math.abs(dx) < 26) b.set(x, ey + 1, (px, py, c) => (c ? 'tan' : undefined));
      if (Math.abs(dx) < 26) b.set(x, ey + 2, (px, py, c) => (c === 'white' || c === 'cream' ? 'khaki' : c === 'khaki' ? 'tan' : undefined));
      if (dx < -6 && x % 4 === 0) b.set(x, ey - 1, 'yellow');
    }
    // 문
    const DB = Math.round(botY(0));
    b.poly([[CX, 31], [CX + 8, DB + 1], [CX - 8, DB + 1]], 'night');
    b.poly([[CX, 37], [CX + 5, DB + 1], [CX - 5, DB + 1]], 'ink');
    b.rect(CX - 7, DB - 1, 14, 2, (x, y, c) => (c === 'ink' || c === 'night' ? 'dred' : undefined)); // 안쪽 러그
    b.rect(CX - 5, DB - 1, 4, 1, (x, y, c) => (c === 'dred' ? 'orange' : undefined));
    b.set(CX + 2, 40, 'glow').set(CX + 2, 41, 'yellow').set(CX + 2, 39, 'tan'); // 안에 걸린 랜턴
    // A자 문틀(나무)
    b.line(CX - 1, 30, CX - 9, DB, 'brown').line(CX, 30, CX + 8, DB, 'dbrown');
    b.line(CX - 2, 31, CX - 10, DB, 'tan').line(CX + 1, 31, CX + 9, DB, 'brown');
    // 걷어 묶은 문자락
    b.poly([[CX - 3, 36], [CX - 10, DB - 1], [CX - 13, DB - 1], [CX - 12, 44]], 'white');
    b.poly([[CX + 3, 36], [CX + 12, 44], [CX + 13, DB - 1], [CX + 10, DB - 1]], 'khaki');
    b.set(CX - 10, 44, 'orange').set(CX - 9, 44, 'orange').set(CX + 9, 44, 'dred').set(CX + 10, 44, 'dred');
    // 꼭대기 깃대와 깃발
    b.rect(CX - 1, 2, 2, 7, 'dbrown').set(CX - 1, 2, 'brown').set(CX - 1, 3, 'brown');
    b.poly([[CX + 1, 2], [CX + 8, 4.5], [CX + 1, 7]], 'orange');
    b.set(CX + 1, 2, 'yellow').set(CX + 2, 3, 'yellow').set(CX + 1, 3, 'yellow');
    b.rect(CX - 2, 8, 4, 2, 'tan');
    b.outline();
    // 로프와 팩
    b.line(5, 34, 1, 49, 'cream').line(58, 34, 62, 49, 'khaki');
    b.line(12, 35, 9, 52, 'cream').line(51, 35, 54, 52, 'khaki');
    for (const p of [[0, 49], [62, 49], [8, 52], [54, 52]]) b.rect(p[0], p[1], 2, 2, 'outline').set(p[0], p[1] - 1, 'dbrown');
    b.shadow(32, 51, 30, 4);
    return b;
  }
  reg('home1', makeHome1(), 'bc');

  /* ── home2: 통나무 오두막 80×72 ── */
  function makeHome2() {
    const b = new Buf(80, 72);
    // 지붕(앞으로 내려오는 경사면)
    const RT = 8, RB = 38;
    b.poly([[13, RT], [67, RT], [78, RB], [2, RB]], 'dred');
    for (let y = RT; y < RB; y++) {
      const t = (y - RT) / (RB - RT), x0 = Math.round(13 - 11 * t), x1 = Math.round(67 + 11 * t);
      const row = Math.floor((y - RT) / 5), k = (y - RT) % 5;
      for (let x = x0; x < x1; x++) {
        if (b.get(x, y) !== 'dred') continue;
        const u = (x - x0) / (x1 - x0);
        let c = 'dred';
        if (k === 0 && u < 0.62) c = 'red'; // 널 윗선 하이라이트
        if (k === 4) c = 'bark'; // 널 아래 그늘
        else if ((x + row * 3) % 6 === 0 && k > 0) c = 'bark'; // 널 사이 틈
        b.set(x, y, c);
      }
    }
    b.rect(11, RT - 2, 58, 2, 'brown').rect(11, RT - 2, 40, 1, 'tan').rect(60, RT - 2, 9, 2, 'dbrown'); // 용마루
    b.rect(2, RB, 76, 2, 'dbrown').rect(2, RB, 50, 1, 'brown'); // 처마 끝
    // 굴뚝(지붕을 뚫고 솟음)
    b.rect(55, 3, 11, 20, 'outline');
    b.rect(56, 3, 9, 19, 'stone');
    b.rect(56, 3, 2, 19, 'lstone').rect(63, 3, 2, 19, 'dstone');
    for (let y = 7; y < 22; y += 4) b.rect(56, y, 9, 1, 'dstone');
    for (let y = 3; y < 21; y += 4) { const x = 59 + ((y >> 2) % 2) * 3; b.set(x, y + 1, 'dstone').set(x, y + 2, 'dstone'); }
    b.rect(54, 1, 13, 3, 'lstone').rect(54, 3, 13, 1, 'stone').rect(65, 1, 2, 3, 'dstone').rect(57, 0, 7, 1, 'ddstone');
    b.rect(54, 4, 13, 1, 'ddstone');
    // 벽: 통나무 7단
    const WT = 40, WL = 6, WR = 74;
    for (let i = 0; i < 7; i++) {
      const y = WT + i * 4;
      b.rect(WL, y, WR - WL, 4, 'brown');
      b.rect(WL, y, WR - WL - 22, 1, 'tan');
      b.rect(WL, y + 3, WR - WL, 1, 'dbrown');
      b.rect(WR - 8, y, 8, 3, 'dbrown').rect(WR - 8, y + 3, 8, 1, 'bark'); // 오른쪽 그늘
      for (let x = WL + 5 + (i % 2) * 9; x < WR - 9; x += 17) b.rect(x, y + 1, 3, 1, 'dbrown'); // 나뭇결
    }
    b.rect(WL, WT, WR - WL, 2, 'bark'); // 처마 그늘
    // 모서리 통나무 마구리
    for (let i = 0; i < 7; i++) {
      const y = WT + i * 4;
      for (const x of [3, 73]) {
        b.rect(x, y, 4, 4, 'dbrown').rect(x, y, 4, 3, 'tan').rect(x + 1, y + 1, 2, 1, 'khaki');
        if (x > 40) b.rect(x, y, 4, 3, 'brown').rect(x + 1, y + 1, 2, 1, 'tan');
      }
    }
    // 돌 기초
    b.rect(4, 68, 72, 3, 'stone').rect(4, 68, 72, 1, 'lstone').rect(4, 70, 72, 1, 'dstone').rect(66, 68, 10, 3, 'dstone');
    for (let x = 9; x < 76; x += 7) b.rect(x, 68, 1, 3, 'ddstone');
    // 문(아래 가운데)
    b.rect(33, 45, 14, 26, 'bark');
    b.rect(34, 46, 12, 25, 'tan');
    for (let x = 37; x < 46; x += 3) b.rect(x, 46, 1, 25, 'brown');
    b.rect(34, 46, 12, 1, 'brown').rect(34, 57, 12, 1, 'brown');
    b.rect(34, 46, 1, 25, 'khaki');
    b.rect(37, 49, 6, 5, 'bark').rect(38, 50, 4, 3, 'lyellow').set(38, 50, 'white').rect(40, 50, 1, 3, 'bark'); // 문의 작은 창
    b.rect(43, 59, 2, 2, 'yellow').set(43, 59, 'lyellow'); // 손잡이
    b.rect(31, 70, 18, 2, 'khaki').rect(31, 71, 18, 1, 'tan'); // 문턱 디딤판
    // 창문 두 개
    for (const wx of [12, 55]) {
      b.rect(wx - 1, 45, 15, 14, 'bark');
      b.rect(wx, 46, 13, 12, 'cream');
      b.rect(wx + 1, 47, 11, 10, 'lblue');
      b.rect(wx + 1, 53, 11, 4, 'blue');
      b.line(wx + 2, 51, wx + 5, 48, 'white').line(wx + 8, 52, wx + 10, 50, 'white');
      b.rect(wx + 6, 47, 1, 10, 'cream').rect(wx + 1, 52, 11, 1, 'cream');
      // 커튼
      b.rect(wx + 1, 47, 2, 4, 'orange').set(wx + 1, 51, 'orange').rect(wx + 10, 47, 2, 4, 'orange').set(wx + 11, 51, 'orange');
      b.rect(wx - 2, 59, 17, 2, 'khaki').rect(wx - 2, 60, 17, 1, 'tan'); // 창턱
    }
    // 왼쪽 창 아래 화분 상자
    b.rect(11, 61, 15, 4, 'dbrown').rect(11, 61, 15, 1, 'brown');
    for (let x = 11; x < 26; x += 2) b.set(x, 60, 'mgreen').set(x + 1, 59, 'green');
    b.set(12, 58, 'red').set(13, 58, 'red').set(16, 58, 'yellow').set(17, 59, 'yellow').set(20, 58, 'pink').set(21, 58, 'pink').set(24, 58, 'red').set(23, 59, 'lyellow');
    // 문 옆 랜턴
    b.rect(49, 48, 1, 3, 'bark').rect(48, 51, 3, 1, 'ddstone').rect(48, 52, 3, 4, 'yellow').set(49, 53, 'lyellow').set(49, 54, 'white').rect(48, 56, 3, 1, 'ddstone');
    b.outline();
    b.shadow(40, 70, 39, 2.6);
    return b;
  }
  reg('home2', makeHome2(), 'bc');

  /* ════════════════ 3. 가구 (f_<id>, anchor 'bl') ════════════════ */
  const furn = (id, frames) => reg('f_' + id, frames, 'bl');

  /* 불꽃 4프레임 (12×14) — 모닥불·벽난로가 함께 쓴다 */
  const FLAMES = [
    [
      '.....e......',
      '.....ee.....',
      '....eOe.....',
      '....eOOe....',
      '...eOOOe.e..',
      '...eOyOe.ee.',
      '.e.eOyyOeOe.',
      '.eeOyyyOOOe.',
      '.eOOyYyyOOe.',
      'eOOyyYYyyOe.',
      'eOyyYYYYyOe.',
      'eOyYYWWYyOe.',
      '.eOyYWWYOe..',
      '..eOyYYOe...',
    ],
    [
      '......e.....',
      '......ee....',
      '.....eOe....',
      '..e..eOOe...',
      '..ee.eOOe...',
      '..eOeOyOOe..',
      '..eOOOyyOe..',
      '.eOOyyyyOe.e',
      '.eOyyYyyOOee',
      'eOOyYYYyyOe.',
      'eOyyYYYYyOe.',
      'eOyYWWYYyOe.',
      '.eOyYWWYOe..',
      '..eOyYYOe...',
    ],
    [
      '....e.......',
      '....ee..e...',
      '....eOe.e...',
      '...eOOeee...',
      '...eOOOOe...',
      '..eOOyOOe...',
      '..eOyyyOe.e.',
      '.eOOyyyOOee.',
      '.eOyyYyyOOe.',
      'eOOyYYYyyOe.',
      'eOyyYYYYyOe.',
      'eOyYYWWYyOe.',
      '.eOyYWWYOe..',
      '..eOyYYOe...',
    ],
    [
      '.......y....',
      '............',
      '....e.......',
      '...ee..e....',
      '...eOe.ee...',
      '...eOOeOe...',
      '..eOOyOOe...',
      '.eeOyyyOOe..',
      '.eOOyYyyOe..',
      'eOOyyYYyOOe.',
      'eOyyYYYYyOe.',
      'eOyYWWYYyOe.',
      '.eOyYWWYOe..',
      '..eOyYYOe...',
    ],
  ];

  /* 굵기 2px 통나무 선 */
  function logLine(b, x0, y0, x1, y1) {
    b.line(x0, y0, x1, y1, 'brown').line(x0, y0 + 1, x1, y1 + 1, 'dbrown');
  }

  /* ── 모닥불 (이 게임의 상징) 16×24, 4프레임 ── */
  function thickLog(x0, y0, x1, y1) {
    const l = new Buf(16, 24);
    l.line(x0, y0, x1, y1, 'tan').line(x0, y0 + 1, x1, y1 + 1, 'brown').line(x0, y0 + 2, x1, y1 + 2, 'dbrown');
    l.set(x1, y1, 'bark').set(x1, y1 + 1, 'bark').set(x1 + (x1 > x0 ? -1 : 1), y1 + 1, 'bark'); // 그을린 위쪽 끝
    return l.outline();
  }
  /* 타다 남은 장작: 불에 닿았던 위쪽은 숯, 바깥 끝만 나무색이 남는다 */
  function burntLog(x0, y0, x1, y1) {
    const l = new Buf(16, 24), dir = x1 > x0 ? 1 : -1;
    l.line(x0, y0, x1, y1, 'tan').line(x0, y0 + 1, x1, y1 + 1, 'brown').line(x0, y0 + 2, x1, y1 + 2, 'dbrown');
    l.map((x, y, c) => {
      const k = (x - x0) * dir;
      if (k < 4) return undefined;
      if (k === 4) return c === 'tan' ? 'dbrown' : 'bark';            // 그을린 경계
      return c === 'tan' ? 'dstone' : c === 'brown' ? 'ddstone' : 'bark';
    });
    l.set(x1, y1, 'stone').set(x1 - dir, y1 + 1, 'lstone');           // 하얗게 앉은 재
    return l.outline();
  }
  /* fl = 불꽃 격자(없으면 꺼진 모닥불: 같은 돌 둘레·장작 배치에 재와 잔불만) */
  function campfireBuf(fl, f) {
    const b = new Buf(16, 24);
    // 뒤쪽 돌
    stoneBlob(b, 4.2, 16.6, 1.6, 1.2, true);
    stoneBlob(b, 11.8, 16.6, 1.6, 1.2, true);
    stoneBlob(b, 8, 15.8, 1.8, 1.2, true);
    // 재가 깔린 바닥
    b.ell(8, 19.2, 6, 3, 'outline').ell(8, 19, 5.2, 2.4, 'bark');
    if (fl) {
      // 불꽃
      b.grid(fl, 2, 1);
      // 장작 사이에서 타오르는 불씨
      b.rect(6, 15, 4, 3, 'orange').rect(7, 14, 2, 4, 'yellow').rect(7, 15, 2, 2, 'lyellow');
      b.set(5, 17, 'ember').set(10, 17, 'ember').set(6, 18, 'ember').set(9, 18, 'ember');
    } else {
      // 식은 잿더미
      b.ell(8, 16.4, 3, 2.4, 'dstone').ell(7.7, 15.8, 2.2, 1.6, 'stone').rect(7, 14, 2, 1, 'lstone').set(6, 15, 'lstone');
    }
    // 엇갈린 장작(오른쪽 것이 뒤, 왼쪽 것이 앞)
    b.blit((fl ? thickLog : burntLog)(13, 19, 5, 13));
    b.blit((fl ? thickLog : burntLog)(2, 19, 10, 13));
    if (fl) {
      // 장작 틈으로 비치는 불빛
      const em = [[7, 19], [8, 20], [9, 19], [6, 20]];
      em.forEach((p, i) => b.set(p[0], p[1], (i + f) % 4 === 0 ? 'lyellow' : (i + f) % 4 === 1 ? 'yellow' : (i + f) % 4 === 2 ? 'ember' : 'orange'));
    } else {
      // 재 + 가느다란 잔불 두 점
      b.set(7, 19, 'ember').set(8, 19, 'dstone').set(9, 19, 'dred');
    }
    // 앞쪽 돌 둘레
    stoneBlob(b, 2.4, 20, 1.6, 1.5);
    stoneBlob(b, 13.6, 20, 1.6, 1.5);
    stoneBlob(b, 5.3, 21.5, 1.9, 1.4);
    stoneBlob(b, 10.7, 21.5, 1.9, 1.4);
    stoneBlob(b, 8, 21.9, 1.6, 1.1);
    // 불빛이 닿은 돌 윗면
    if (fl) for (const p of [[5, 20], [10, 20], [8, 21]]) b.set(p[0], p[1], (x, y, c) => (c === 'lstone' || c === 'stone' ? 'glow' : undefined));
    return b;
  }
  furn('campfire', FLAMES.map((fl, f) => campfireBuf(fl, f)));
  furn('campfire_out', campfireBuf(null, 0));

  /* ── 통나무 의자 16×16 ── */
  {
    const b = new Buf(16, 16);
    b.rect(3, 7, 12, 7, 'brown');                                      // 누운 통나무 몸통
    b.rect(3, 5, 12, 3, 'tan').rect(4, 5, 10, 1, 'khaki').rect(14, 6, 1, 2, 'brown'); // 평평하게 깎은 윗면
    b.rect(7, 6, 4, 1, 'khaki');
    b.rect(3, 8, 12, 1, 'dbrown');
    b.rect(7, 10, 3, 1, 'dbrown').rect(11, 11, 3, 1, 'dbrown').rect(8, 12, 2, 1, 'dbrown'); // 껍질 결
    b.rect(3, 13, 12, 1, 'dbrown').rect(14, 9, 1, 5, 'dbrown');
    b.ell(3.5, 9.5, 2.6, 4.2, 'khaki');                               // 왼쪽 마구리(나이테)
    b.ell(3.6, 9.8, 1.5, 2.6, 'tan');
    b.set(3, 9, 'khaki').set(3, 10, 'brown').set(2, 6, 'cream').set(3, 6, 'cream');
    b.set(14, 13, null).set(14, 5, null);
    b.outline().shadow(8, 14.5, 7.5, 1.6);
    furn('log_seat', b);
  }

  /* ── 작업대 32×24 ── */
  {
    const b = new Buf(32, 24);
    b.rect(1, 8, 30, 5, 'tan').rect(1, 8, 30, 1, 'khaki').rect(1, 13, 30, 2, 'brown').rect(1, 14, 30, 1, 'dbrown'); // 상판
    for (const x of [8, 17, 25]) b.rect(x, 9, 1, 4, 'brown');
    b.rect(2, 15, 3, 8, 'brown').rect(4, 15, 1, 8, 'dbrown').rect(27, 15, 3, 8, 'brown').rect(29, 15, 1, 8, 'dbrown'); // 다리
    b.rect(5, 19, 22, 2, 'brown').rect(5, 19, 22, 1, 'tan').rect(5, 15, 22, 1, 'bark'); // 아래 선반
    // 선반 위: 밧줄 타래, 상자
    b.rect(8, 16, 4, 3, 'khaki').set(9, 17, 'tan').set(10, 17, 'tan').rect(8, 18, 4, 1, 'tan');
    b.rect(18, 16, 6, 3, 'dbrown').rect(18, 16, 6, 1, 'brown');
    // 바이스(왼쪽 끝)
    b.rect(2, 4, 4, 4, 'dstone').rect(2, 4, 4, 1, 'lstone').rect(3, 6, 2, 2, 'ddstone').rect(6, 5, 2, 1, 'stone');
    // 망치
    b.rect(11, 6, 7, 2, 'brown').rect(11, 6, 7, 1, 'tan').rect(17, 4, 3, 5, 'dstone').rect(17, 4, 3, 1, 'lstone').set(19, 8, 'ddstone');
    // 통(도구 꽂이)
    b.rect(24, 4, 4, 5, 'dsea').rect(24, 4, 4, 1, 'sea').rect(27, 5, 1, 4, 'deep');
    b.rect(25, 1, 1, 3, 'tan').rect(26, 2, 1, 2, 'lstone').set(25, 1, 'red');
    b.outline().shadow(16, 22.5, 16, 1.6);
    furn('workbench', b);
  }

  /* ── 캠핑 의자 16×22 ── */
  {
    const b = new Buf(16, 22);
    b.rect(3, 2, 1, 13, 'dstone').rect(12, 2, 1, 13, 'ddstone');                 // 등받이 기둥
    b.rect(4, 3, 8, 7, 'orange').rect(4, 3, 8, 1, 'yellow').rect(4, 9, 8, 1, 'dred').rect(10, 4, 2, 5, 'dred'); // 등받이 천
    b.rect(5, 5, 4, 1, 'cream');
    b.rect(2, 11, 3, 1, 'stone').rect(11, 11, 3, 1, 'dstone');                    // 팔걸이
    b.poly([[3, 12], [13, 12], [14, 16], [2, 16]], 'orange');                     // 앉는 천
    b.rect(2, 15, 12, 1, 'dred').rect(4, 12, 8, 1, 'yellow').rect(11, 13, 2, 2, 'dred');
    b.line(3, 16, 12, 20, 'dstone').line(12, 16, 3, 20, 'ddstone');               // X자 다리
    b.rect(2, 20, 2, 1, 'ddstone').rect(12, 20, 2, 1, 'ddstone');
    b.outline().shadow(8, 20.5, 7, 1.5);
    furn('camp_chair', b);
  }

  /* ── 캠핑 롤 테이블 32×20 ── */
  {
    const b = new Buf(32, 20);
    b.rect(1, 6, 30, 5, 'khaki').rect(1, 6, 30, 1, 'cream').rect(1, 11, 30, 2, 'tan').rect(1, 12, 30, 1, 'brown');
    for (let x = 4; x < 30; x += 4) b.rect(x, 7, 1, 5, 'tan');                     // 롤 상판 살
    for (const x0 of [3, 21]) {                                                    // 접이식 X 다리
      b.line(x0, 13, x0 + 7, 18, 'dstone').line(x0 + 7, 13, x0, 18, 'ddstone');
      b.rect(x0 - 1, 18, 2, 1, 'ddstone').rect(x0 + 7, 18, 2, 1, 'ddstone');
    }
    b.rect(10, 15, 12, 1, 'ddstone');
    // 법랑 컵
    b.rect(19, 2, 5, 6, 'white').rect(19, 2, 5, 1, 'blue').rect(23, 3, 1, 5, 'cream').rect(20, 3, 3, 1, 'dbrown');
    b.set(24, 4, 'blue').set(25, 4, 'blue').set(25, 5, 'blue').set(24, 6, 'blue').set(25, 6, 'blue');
    // 접시와 열매
    b.rect(6, 7, 6, 2, 'white').rect(6, 8, 6, 1, 'lstone').set(8, 6, 'red').set(9, 6, 'red').set(8, 7, 'dred');
    b.outline().shadow(16, 18.5, 15, 1.5);
    furn('camp_table', b);
  }

  /* ── 랜턴 걸이 16×40, 2프레임 ── */
  furn('lantern_post', [0, 1].map((f) => {
    const b = new Buf(16, 40);
    b.rect(3, 5, 3, 33, 'brown').rect(3, 5, 1, 33, 'tan').rect(5, 5, 1, 33, 'dbrown');   // 기둥
    b.rect(3, 4, 3, 1, 'tan');
    b.rect(6, 7, 7, 2, 'brown').rect(6, 7, 7, 1, 'tan');                                  // 가로대
    b.line(6, 13, 10, 9, 'dbrown');                                                       // 버팀목
    b.rect(3, 9, 3, 1, 'cream').rect(3, 11, 3, 1, 'cream');                               // 밧줄 매듭
    stoneBlob(b, 2.5, 37.4, 1.6, 1.2); stoneBlob(b, 6.6, 37.6, 1.5, 1.1);
    b.outline();
    // 랜턴
    b.rect(11, 9, 1, 3, 'ddstone');
    const lx = 8, ly = 12;
    b.rect(lx, ly, 7, 11, 'outline');
    b.rect(lx + 1, ly, 5, 2, 'ddstone').rect(lx + 2, ly, 2, 1, 'dstone');
    b.rect(lx + 1, ly + 2, 5, 6, f ? 'lyellow' : 'yellow');
    b.rect(lx + 2, ly + 3, 3, 4, f ? 'white' : 'lyellow').rect(lx + 3, ly + 4, 1, 2, 'white');
    b.set(lx + 1, ly + 2, 'glow').set(lx + 5, ly + 7, f ? 'yellow' : 'orange').set(lx + 5, ly + 6, f ? 'yellow' : 'orange');
    b.rect(lx + 1, ly + 8, 5, 2, 'ddstone').rect(lx + 1, ly + 8, 3, 1, 'dstone');
    b.set(lx, ly, null).set(lx + 6, ly, null).set(lx, ly + 10, null).set(lx + 6, ly + 10, null).rect(lx, ly + 10, 7, 1, null).rect(lx + 1, ly + 10, 5, 1, 'outline');
    if (f) { b.set(lx - 1, ly + 3, 'glow').set(lx + 7, ly + 6, 'glow').set(lx + 3, ly + 12, 'glow'); } // 번지는 빛
    else { b.set(lx - 1, ly + 6, 'glow').set(lx + 7, ly + 3, 'glow'); }
    b.shadow(5, 38.5, 5, 1.4);
    return b;
  }));

  /* ── 해먹 32×26 ── */
  {
    const b = new Buf(32, 26);
    for (const x of [1, 28]) {
      b.rect(x, 3, 3, 21, 'brown').rect(x, 3, 1, 21, 'tan').rect(x + 2, 3, 1, 21, 'dbrown').rect(x, 2, 3, 1, 'tan');
      b.rect(x, 6, 3, 1, 'cream').rect(x, 8, 3, 1, 'cream');
    }
    // 천(초승달 모양으로 늘어짐)
    for (let x = 5; x < 27; x++) {
      const u = (x + 0.5 - 16) / 11;
      const top = Math.round(8 + 3 * (1 - u * u)), bot = Math.round(10 + 8.5 * (1 - u * u));
      const st = Math.floor((x - 5) / 3) % 2;
      for (let y = top; y <= bot; y++) {
        let c = st ? 'sea' : 'cream';
        if (y >= bot - 1) c = st ? 'dsea' : 'khaki';
        if (y === top) c = st ? 'aqua' : 'white';
        b.set(x, y, c);
      }
    }
    b.rect(6, 9, 5, 3, 'white').rect(6, 11, 5, 1, 'lstone').set(6, 9, null); // 베개
    b.outline();
    b.line(3, 7, 5, 9, 'cream').line(28, 7, 26, 9, 'khaki');                 // 매단 밧줄
    b.shadow(16, 24, 15, 1.8);
    furn('hammock', b);
  }

  /* ── 나무 울타리 16×18 (옆 칸과 가로대가 이어짐) ── */
  {
    const b = new Buf(16, 18);
    for (const y of [7, 12]) b.rect(0, y, 16, 2, 'tan').rect(0, y + 1, 16, 1, 'brown').rect(0, y - 1, 16, 1, 'outline').rect(0, y + 2, 16, 1, 'outline');
    for (const x of [2, 11]) {
      const p = new Buf(16, 18);
      p.rect(x, 4, 3, 13, 'tan').rect(x + 2, 4, 1, 13, 'brown').rect(x, 4, 1, 13, 'khaki').set(x + 1, 3, 'khaki').rect(x, 16, 3, 1, 'brown');
      p.set(x + 1, 8, 'dbrown').set(x + 1, 13, 'dbrown'); // 못
      b.blit(p.outline());
    }
    b.shadow(8, 16.6, 8, 1.2);
    furn('fence', b);
  }

  /* ── 꽃밭 16×18 ── */
  {
    const b = new Buf(16, 18);
    b.rect(1, 10, 14, 7, 'brown').rect(1, 10, 14, 1, 'tan').rect(1, 16, 14, 1, 'dbrown').rect(14, 11, 1, 6, 'dbrown');
    for (const x of [5, 10]) b.rect(x, 11, 1, 5, 'dbrown');
    b.rect(2, 8, 12, 2, 'bark');
    const leaves = [[2, 7], [3, 6], [5, 7], [6, 5], [8, 7], [9, 6], [11, 7], [12, 5], [13, 7], [4, 8], [7, 8], [10, 8], [12, 8], [3, 8]];
    for (const p of leaves) b.set(p[0], p[1], 'mgreen').set(p[0], p[1] + 1, 'green');
    const fl = [[3, 4, 'red', 'pink'], [6, 2, 'lyellow', 'yellow'], [9, 4, 'pink', 'white'], [12, 2, 'lblue', 'blue'], [12, 6, 'white', 'lyellow'], [5, 6, 'purple', 'pink']];
    for (const p of fl) { b.rect(p[0], p[1], 2, 2, p[2]).set(p[0], p[1], p[3]).set(p[0], p[1] + 2, 'mgreen'); }
    b.outline().shadow(8, 16.6, 8, 1.2);
    furn('flowerbed', b);
  }

  /* ── 디딤돌 16×16 (평면 바닥, 사이로 땅이 비침) ── */
  {
    const b = new Buf(16, 16);
    const inE = (x, y, cx, cy, rx, ry) => { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; return dx * dx + dy * dy <= 1; };
    const flat = (cx, cy, rx, ry) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        if (!inE(x, y, cx, cy, rx, ry)) continue;
        let c = 'stone';
        if (!inE(x, y - 1, cx, cy, rx, ry) || !inE(x - 1, y, cx, cy, rx, ry)) c = 'lstone';   // 위·왼쪽 모서리 빛
        if (!inE(x, y + 1, cx, cy, rx, ry) || !inE(x + 1, y, cx, cy, rx, ry)) c = 'dstone';   // 아래·오른쪽 모서리 그늘
        b.set(x, y, c);
      }
    };
    flat(6.5, 6, 5.6, 4.6); flat(12, 12, 3.4, 3); flat(3.6, 12.8, 2.8, 2.2);
    b.set(5, 5, 'lstone').set(6, 5, 'lstone').set(8, 7, 'dstone').set(4, 7, 'dstone').set(12, 12, 'lstone');
    furn('stone_path', b);
  }

  /* ── 나무 데크 16×16 (이어 붙는 평면 바닥) ── */
  {
    const b = new Buf(16, 16);
    for (let i = 0; i < 4; i++) {
      const y = i * 4;
      b.rect(0, y, 16, 4, 'tan').rect(0, y, 16, 1, 'khaki').rect(0, y + 3, 16, 1, 'brown');
      const sx = (i * 7 + 3) % 16;
      b.rect(sx, y, 1, 3, 'brown').set((sx + 1) % 16, y + 1, 'dbrown');
    }
    furn('wood_deck', b);
  }

  /* ── 나무 표지판 16×22 ── */
  {
    const b = new Buf(16, 22);
    b.rect(7, 9, 2, 12, 'brown').rect(8, 9, 1, 12, 'dbrown');
    b.poly([[1, 2], [12, 2], [15, 5.5], [12, 9], [1, 9]], 'tan');
    b.rect(1, 2, 11, 1, 'khaki').rect(1, 8, 12, 1, 'brown').set(13, 7, 'brown').set(14, 6, 'brown');
    // 새긴 무늬: 작은 텐트와 불꽃
    b.set(5, 4, 'dbrown').set(4, 5, 'dbrown').set(6, 5, 'dbrown').set(3, 6, 'dbrown').set(7, 6, 'dbrown').set(5, 6, 'dbrown');
    b.set(10, 4, 'ember').set(10, 5, 'orange').set(11, 5, 'ember').set(10, 6, 'yellow').set(11, 6, 'orange').set(9, 6, 'ember');
    b.set(2, 3, 'dbrown').set(2, 7, 'dbrown'); // 못
    b.set(6, 20, 'mgreen').set(5, 19, 'green').set(9, 20, 'mgreen').set(10, 19, 'green').set(10, 20, 'mgreen');
    b.outline().shadow(8, 20.5, 5, 1.3);
    furn('signpost', b);
  }

  /* ── 조개 전구 줄 32×40, 2프레임 ── */
  furn('string_lights', [0, 1].map((f) => {
    const b = new Buf(32, 40);
    for (const x of [1, 29]) {
      b.rect(x, 4, 2, 34, 'brown').rect(x, 4, 1, 34, 'tan').rect(x, 3, 2, 1, 'khaki');
      b.rect(x, 7, 2, 1, 'cream');
      stoneBlob(b, x + 1, 37.6, 1.8, 1.1);
    }
    b.outline();
    const wy = (x) => Math.round(7 + 7.5 * (1 - Math.pow((x - 15.5) / 13.5, 2)));
    for (let x = 3; x < 29; x++) b.set(x, wy(x), 'outline');
    const cols = [['lyellow', 'yellow'], ['pink', 'red'], ['foam', 'aqua'], ['lyellow', 'yellow'], ['pink', 'red'], ['foam', 'aqua']];
    [5, 9, 13, 18, 22, 26].forEach((x, i) => {
      const y = wy(x) + 1, on = (i + f) % 2 === 0, c = cols[i];
      b.rect(x - 2, y, 5, 5, 'outline').set(x - 2, y, null).set(x + 2, y, null).set(x - 2, y + 4, null).set(x + 2, y + 4, null);
      b.rect(x - 1, y + 1, 3, 3, on ? c[0] : c[1]).set(x, y, 'ddstone');
      if (on) { b.set(x, y + 2, 'white').set(x - 1, y + 1, 'white'); b.set(x - 3, y + 2, 'glow').set(x + 3, y + 2, 'glow').set(x, y + 6, 'glow'); }
      else b.set(x + 1, y + 3, c[1] === 'yellow' ? 'orange' : c[1] === 'red' ? 'dred' : 'sea');
    });
    b.shadow(16, 38.4, 16, 1.4);
    return b;
  }));

  /* ── 생선 건조대 32×28 ── */
  {
    const b = new Buf(32, 28);
    for (const x of [4, 27]) {                                   // A자 받침
      b.line(x, 3, x - 3, 26, 'brown').line(x + 1, 3, x - 2, 26, 'dbrown');
      b.line(x, 3, x + 3, 26, 'tan').line(x + 1, 3, x + 4, 26, 'brown');
    }
    b.rect(2, 5, 28, 2, 'tan').rect(2, 6, 28, 1, 'brown');        // 가로 장대
    b.rect(3, 4, 3, 4, 'cream').rect(3, 6, 3, 1, 'khaki').rect(26, 4, 3, 4, 'cream').rect(26, 6, 3, 1, 'khaki'); // 밧줄 매듭
    b.outline();
    // 매달린 생선(꼬리가 위)
    const fish = (x, y, c1, c2) => {
      const p = new Buf(32, 28);
      p.set(x, y, 'khaki');
      p.set(x - 1, y + 1, c2).set(x + 1, y + 1, c2).set(x, y + 2, c2);
      p.rect(x - 1, y + 3, 3, 6, c1).rect(x + 1, y + 3, 1, 6, c2).set(x - 1, y + 3, null).set(x + 1, y + 3, c2);
      p.rect(x - 1, y + 9, 3, 2, c1).set(x + 1, y + 10, null).set(x - 1, y + 10, null).set(x, y + 10, c2);
      p.set(x - 1, y + 5, 'white').set(x, y + 9, 'ink');
      p.set(x, y + 3, c1);
      b.blit(p.outline());
      b.set(x, y - 1, 'cream');
    };
    fish(9, 8, 'lstone', 'dsea'); fish(14, 9, 'cream', 'tan'); fish(19, 8, 'lstone', 'dsea'); fish(23, 9, 'pink', 'dred');
    b.shadow(16, 26.4, 15, 1.4);
    furn('drying_rack', b);
  }

  /* ── 장작 더미 16×20 ── */
  {
    const b = new Buf(16, 20);
    const lg = (x, y) => {                                            // 장작 단면(둥근 4×4)
      b.rect(x, y, 4, 4, 'khaki').rect(x + 1, y + 1, 2, 2, 'cream').set(x + 2, y + 2, 'tan');
      b.rect(x, y + 3, 4, 1, 'tan').rect(x + 3, y + 1, 1, 3, 'tan');
      b.set(x, y, 'dbrown').set(x + 3, y, 'dbrown').set(x, y + 3, 'dbrown').set(x + 3, y + 3, 'dbrown');
    };
    b.rect(2, 6, 12, 12, 'bark');
    for (let i = 0; i < 3; i++) lg(2 + i * 4, 14);
    lg(4, 10); lg(8, 10); b.rect(2, 10, 2, 4, 'brown').rect(12, 10, 2, 4, 'brown').set(2, 10, 'tan').set(12, 10, 'tan'); // 옆으로 누운 장작 끝
    for (let i = 0; i < 3; i++) lg(2 + i * 4, 6);
    lg(4, 2); lg(8, 2);
    b.rect(1, 4, 1, 14, 'dbrown').rect(14, 4, 1, 14, 'bark').set(1, 4, 'brown').rect(1, 18, 14, 1, 'dbrown');
    b.outline().shadow(8, 19, 8, 1.2);
    furn('firewood_rack', b);
  }

  /* ── 나무 상자(궤) 16×16 ── */
  {
    const b = new Buf(16, 16);
    b.rect(1, 4, 14, 11, 'brown');
    b.rect(1, 3, 14, 5, 'tan').rect(2, 2, 12, 1, 'tan').rect(2, 3, 12, 1, 'khaki').rect(1, 7, 14, 1, 'dbrown'); // 뚜껑
    b.rect(1, 14, 14, 1, 'dbrown').rect(14, 8, 1, 7, 'dbrown');
    b.rect(6, 9, 1, 5, 'dbrown').rect(10, 9, 1, 5, 'dbrown');
    for (const x of [3, 11]) b.rect(x, 2, 2, 13, 'dstone').rect(x, 2, 1, 13, 'stone').set(x, 2, 'lstone').set(x, 3, 'lstone').rect(x, 7, 2, 1, 'ddstone'); // 쇠띠
    b.rect(7, 6, 2, 4, 'yellow').set(7, 6, 'lyellow').set(8, 9, 'orange').set(7, 8, 'dbrown'); // 걸쇠
    b.outline().shadow(8, 14.6, 8, 1.4);
    furn('chest', b);
  }

  /* ── 반려동물 집 16×24 ── */
  {
    const b = new Buf(16, 24);
    b.rect(2, 12, 12, 10, 'tan').rect(2, 12, 1, 10, 'khaki').rect(12, 12, 2, 10, 'brown').rect(2, 21, 12, 1, 'brown');
    for (const y of [15, 18]) b.rect(2, y, 12, 1, 'brown');
    b.rect(5, 15, 6, 7, 'ink').rect(6, 14, 4, 1, 'ink').rect(6, 16, 4, 6, 'night').rect(6, 20, 4, 2, 'dred').rect(6, 20, 2, 1, 'orange'); // 문 + 안쪽 방석
    b.rect(4, 15, 1, 7, 'dbrown').rect(11, 15, 1, 7, 'dbrown').rect(5, 14, 1, 1, 'dbrown').rect(10, 14, 1, 1, 'dbrown').rect(6, 13, 4, 1, 'dbrown');
    // 지붕
    b.poly([[8, 2], [16, 12], [0, 12]], 'red');
    b.poly([[8, 2], [16, 12], [8, 12]], 'dred');
    b.line(7, 3, 0, 11, 'orange').line(8, 3, 15, 11, 'dred');
    b.rect(0, 11, 16, 2, 'dred').rect(0, 11, 8, 1, 'red').rect(0, 12, 16, 1, 'bark');
    b.poly([[8, 6], [11, 10.5], [5, 10.5]], 'tan');                 // 박공 판자
    b.set(7, 8, 'pink').set(9, 8, 'pink').rect(7, 9, 3, 1, 'red').set(8, 10, 'red').set(8, 8, 'tan'); // 하트
    b.outline().shadow(8, 22.5, 8, 1.4);
    furn('pet_house', b);
  }

  /* ── 침낭 16×32 (위에서 본 모습, 머리가 위) ── */
  {
    const b = new Buf(16, 32);
    b.ell(8, 8, 6, 6.5, 'dred');                                    // 머리 쪽 후드
    b.rect(2, 8, 12, 18, 'orange');
    b.ell(8, 25.5, 6, 5, 'orange');
    b.rect(4, 4, 8, 6, 'cream').rect(5, 3, 6, 1, 'cream').rect(5, 4, 5, 1, 'white').rect(4, 9, 8, 1, 'khaki').rect(11, 5, 1, 4, 'khaki'); // 베개
    b.rect(2, 11, 12, 2, 'cream').rect(2, 12, 12, 1, 'khaki');      // 접힌 안감
    for (const y of [16, 20, 24, 28]) b.rect(2, y, 12, 1, (x, yy, c) => (c === 'orange' ? 'dred' : undefined)); // 누빔선
    b.map((x, y, c) => { if (c === 'orange' && x <= 3 && y > 12) return 'yellow'; if (c === 'orange' && x >= 12 && y > 12) return 'dred'; });
    for (let y = 13; y < 29; y += 2) b.set(10, y, (x, yy, c) => (c ? 'lyellow' : undefined)); // 지퍼
    b.outline();
    furn('sleeping_bag', b);
  }

  /* ── 나무 침대 16×36 (머리판이 위) ── */
  {
    const b = new Buf(16, 36);
    b.rect(1, 6, 14, 28, 'brown');                                   // 틀
    b.rect(1, 1, 14, 7, 'brown').rect(1, 1, 14, 1, 'tan').rect(2, 2, 12, 1, 'tan').rect(1, 7, 14, 1, 'dbrown'); // 머리판
    b.rect(4, 3, 1, 4, 'dbrown').rect(8, 3, 1, 4, 'dbrown').rect(11, 3, 1, 4, 'dbrown').rect(14, 1, 1, 33, 'dbrown');
    b.rect(2, 8, 12, 24, 'cream');                                   // 매트리스
    b.rect(3, 9, 10, 5, 'white').rect(3, 13, 10, 1, 'lstone').rect(12, 10, 1, 4, 'lstone').set(3, 9, 'cream').set(12, 9, 'cream'); // 베개
    b.rect(2, 16, 12, 16, 'mgreen');                                 // 이불(체크)
    b.rect(2, 15, 12, 2, 'white').rect(2, 17, 12, 1, 'khaki');
    for (let y = 20; y < 32; y += 4) b.rect(2, y, 12, 1, 'dgreen');
    for (let x = 4; x < 14; x += 4) b.rect(x, 18, 1, 14, 'dgreen');
    for (let y = 20; y < 32; y += 4) for (let x = 4; x < 14; x += 4) b.set(x, y, 'pine');
    b.rect(2, 18, 1, 14, 'green').rect(13, 18, 1, 14, 'dgreen');
    b.rect(1, 32, 14, 2, 'brown').rect(1, 32, 14, 1, 'tan').rect(1, 34, 14, 1, 'dbrown'); // 발판
    b.outline();
    furn('bed', b);
  }

  /* ── 러그 32×32 (평면 바닥) ── */
  {
    const b = new Buf(32, 32);
    b.rect(1, 1, 30, 30, 'dred');
    for (let x = 1; x < 31; x += 2) { b.set(x, 0, 'cream'); b.set(x, 31, 'khaki'); } // 술
    b.rect(1, 1, 30, 1, 'red').rect(1, 30, 30, 1, 'bark');
    b.rect(3, 3, 26, 26, 'cream').rect(4, 4, 24, 24, 'orange').rect(5, 5, 22, 22, 'dred');
    b.rect(6, 6, 20, 20, 'red');
    // 가운데 마름모
    b.poly([[16, 8], [24, 16], [16, 24], [8, 16]], 'cream');
    b.poly([[16, 10], [22, 16], [16, 22], [10, 16]], 'dred');
    b.poly([[16, 13], [19, 16], [16, 19], [13, 16]], 'yellow');
    b.rect(15, 15, 2, 2, 'cream');
    for (const p of [[8, 8], [23, 8], [8, 23], [23, 23]]) { b.rect(p[0] - 1, p[1], 3, 1, 'yellow').rect(p[0], p[1] - 1, 1, 3, 'yellow'); } // 모서리 무늬
    furn('rug', b);
  }

  /* ── 벽 선반 16×16 (벽걸이) ── */
  {
    const b = new Buf(16, 16);
    b.rect(1, 10, 14, 2, 'tan').rect(1, 10, 14, 1, 'khaki').rect(1, 11, 14, 1, 'brown');
    b.rect(3, 12, 1, 2, 'dbrown').set(4, 12, 'dbrown').rect(12, 12, 1, 2, 'dbrown').set(11, 12, 'dbrown');
    b.rect(2, 7, 3, 3, 'orange').rect(4, 7, 1, 3, 'dred').set(3, 5, 'green').set(2, 4, 'mgreen').set(4, 4, 'green').set(3, 6, 'mgreen').set(3, 3, 'lgreen'); // 화분
    b.rect(7, 6, 2, 4, 'lblue').set(7, 6, 'white').rect(7, 5, 2, 1, 'cream').set(8, 9, 'blue');   // 유리병
    b.rect(10, 5, 2, 5, 'blue').set(10, 5, 'lblue').rect(12, 6, 2, 4, 'yellow').set(13, 6, 'orange').rect(12, 8, 2, 1, 'orange'); // 책
    b.outline();
    furn('shelf', b);
  }

  /* ── 꽃 액자 16×16 (벽걸이) ── */
  {
    const b = new Buf(16, 16);
    b.rect(2, 3, 12, 12, 'brown').rect(2, 3, 12, 1, 'tan').rect(2, 3, 1, 12, 'tan').rect(2, 14, 12, 1, 'dbrown').rect(13, 4, 1, 11, 'dbrown');
    b.rect(4, 5, 8, 8, 'cream').rect(4, 5, 8, 1, 'khaki').rect(4, 5, 1, 8, 'khaki');
    b.line(6, 12, 6, 9, 'mgreen').line(8, 12, 8, 8, 'mgreen').line(10, 12, 10, 10, 'mgreen').set(7, 11, 'green').set(9, 11, 'green');
    b.rect(5, 7, 2, 2, 'pink').set(6, 8, 'red').rect(8, 6, 2, 2, 'lyellow').set(8, 7, 'orange').rect(10, 8, 2, 2, 'purple').set(10, 8, 'pink');
    b.set(7, 1, 'ddstone').set(8, 1, 'ddstone').set(7, 2, 'tan').set(8, 2, 'tan');
    b.outline();
    furn('picture', b);
  }

  /* ── 나무 책상 32×24 ── */
  {
    const b = new Buf(32, 24);
    b.rect(1, 8, 30, 4, 'tan').rect(1, 8, 30, 1, 'khaki').rect(1, 12, 30, 2, 'brown').rect(1, 13, 30, 1, 'dbrown'); // 상판
    b.rect(2, 14, 11, 9, 'brown').rect(2, 14, 1, 9, 'tan').rect(12, 14, 1, 9, 'dbrown').rect(2, 22, 11, 1, 'dbrown'); // 서랍장
    b.rect(3, 15, 9, 3, 'tan').rect(3, 19, 9, 3, 'tan').rect(3, 17, 9, 1, 'brown').rect(3, 21, 9, 1, 'brown');
    b.rect(7, 16, 2, 1, 'yellow').rect(7, 20, 2, 1, 'yellow');
    b.rect(27, 14, 3, 9, 'brown').rect(29, 14, 1, 9, 'dbrown');      // 오른쪽 다리
    b.rect(13, 14, 14, 1, 'bark');
    // 펼친 수첩
    b.rect(11, 6, 9, 3, 'white').rect(15, 6, 1, 3, 'lstone').rect(11, 8, 9, 1, 'cream').set(12, 7, 'lblue').set(13, 7, 'lblue').set(17, 7, 'lblue').set(18, 7, 'lblue');
    b.rect(21, 7, 3, 1, 'yellow').set(24, 7, 'dbrown');              // 연필
    // 잉크병과 깃펜
    b.rect(4, 5, 3, 4, 'night').rect(4, 5, 3, 1, 'blue').set(5, 4, 'ddstone');
    b.line(6, 4, 8, 1, 'white').set(8, 2, 'lstone');
    // 머그
    b.rect(26, 4, 3, 5, 'red').rect(26, 4, 3, 1, 'pink').rect(28, 5, 1, 4, 'dred').set(29, 6, 'dred');
    b.outline().shadow(16, 22.5, 16, 1.5);
    furn('desk', b);
  }

  /* ── 스툴 16×16 ── */
  {
    const b = new Buf(16, 16);
    for (const sx of [0, 1]) {                                       // 벌어진 앞다리 둘
      const x0 = sx ? 11 : 4, x1 = sx ? 13 : 2;
      b.line(x0, 9, x1, 14, sx ? 'dbrown' : 'brown').line(x0 + (sx ? -1 : 1), 9, x1 + (sx ? -1 : 1), 14, sx ? 'brown' : 'dbrown');
    }
    b.ell(8, 7.2, 5.6, 2.3, 'brown');
    b.ell(8, 5.8, 5.6, 2.3, 'tan');
    b.ell(7.2, 5.4, 3.6, 1.1, 'khaki');
    b.outline();
    b.rect(7, 10, 2, 3, 'bark');                                      // 뒤쪽 다리
    b.rect(5, 12, 6, 1, 'dbrown');                                    // 가로대
    b.shadow(8, 14.6, 6.5, 1.3);
    furn('stool', b);
  }

  /* ── 화분 16×24 ── */
  {
    const b = new Buf(16, 24);
    const lf = (cx, cy, rx, ry, c, hi) => { b.ell(cx, cy, rx + 0.8, ry + 0.8, 'outline'); b.ell(cx, cy, rx, ry, c); b.ell(cx - rx * 0.3, cy - ry * 0.3, rx * 0.55, ry * 0.5, hi); };
    b.rect(7, 9, 2, 7, 'dgreen');
    lf(4.5, 10.5, 2.6, 3.4, 'dgreen', 'mgreen');
    lf(11.5, 10, 2.6, 3.6, 'dgreen', 'mgreen');
    lf(8, 5.5, 3, 4, 'mgreen', 'green');
    lf(5, 5.5, 2.2, 2.8, 'mgreen', 'green');
    lf(11, 5, 2.2, 2.6, 'mgreen', 'green');
    lf(8, 11.5, 2.6, 2.6, 'green', 'lgreen');
    b.set(8, 4, 'lgreen').set(7, 3, 'lgreen').line(8, 6, 8, 9, 'dgreen');
    const p = new Buf(16, 24);
    p.poly([[4, 16], [12, 16], [11, 23], [5, 23]], 'orange');
    p.rect(3, 14, 10, 2, 'orange').rect(3, 14, 10, 1, 'yellow').rect(3, 16, 10, 1, 'dred');
    p.map((x, y, c) => { if (y > 16 && x >= 10) return 'dred'; if (y > 16 && x <= 5) return 'yellow'; });
    p.rect(5, 22, 6, 1, 'dred');
    b.blit(p.outline());
    b.shadow(8, 22.6, 6, 1.3);
    furn('plant_pot', b);
  }

  /* ── 스탠드 조명 16×28 ── */
  {
    const b = new Buf(16, 28);
    b.ell(8, 25, 4.5, 1.6, 'ddstone').ell(8, 24.4, 4.5, 1.4, 'dstone').rect(6, 23, 3, 1, 'stone');
    b.rect(7, 12, 2, 12, 'dstone').rect(7, 12, 1, 12, 'stone');
    b.poly([[5, 2], [11, 2], [14, 12], [2, 12]], 'lyellow');
    b.map((x, y, c) => {
      if (c !== 'lyellow') return;
      if (y === 2) return 'cream';
      if (y >= 11) return 'yellow';
      if (x >= 11) return 'yellow';
      if (x >= 6 && x <= 8 && y >= 5 && y <= 9) return 'white';
    });
    b.rect(3, 12, 10, 1, 'orange');
    b.outline();
    b.set(10, 14, 'khaki').set(10, 15, 'khaki').set(10, 16, 'yellow');   // 당김줄
    b.set(1, 6, 'glow').set(14, 6, 'glow').set(4, 14, 'glow').set(12, 15, 'glow');
    b.shadow(8, 26, 6, 1.4);
    furn('table_lamp', b);
  }

  /* ── 벽난로 32×40, 4프레임 ── */
  /* fl = 불꽃 격자(없으면 불 꺼진 벽난로: 형태는 그대로, 검은 아궁이에 재와 숯) */
  function fireplaceBuf(fl, f) {
    const b = new Buf(32, 40);
    const stones = (x0, y0, w, h, off) => {
      b.rect(x0, y0, w, h, 'stone');
      for (let y = y0; y < y0 + h; y += 4) {
        const r = ((y - y0) >> 2) + off;
        b.rect(x0, y, w, 1, 'lstone');
        if (y + 3 < y0 + h) b.rect(x0, y + 3, w, 1, 'dstone');
        for (let x = x0 + (r % 2 ? 2 : 5); x < x0 + w; x += 7) b.rect(x, y, 1, Math.min(4, y0 + h - y), 'dstone');
      }
      b.rect(x0 + w - 2, y0, 2, h, (x, y, c) => (c === 'lstone' ? 'stone' : c === 'stone' ? 'dstone' : c === 'dstone' ? 'ddstone' : undefined));
    };
    stones(6, 1, 20, 14, 0);                                        // 굴뚝 가슴
    stones(2, 18, 28, 19, 1);                                       // 몸통
    b.rect(1, 14, 30, 4, 'brown').rect(1, 14, 30, 1, 'tan').rect(1, 17, 30, 1, 'dbrown').rect(28, 15, 3, 2, 'dbrown'); // 선반(맨틀)
    b.rect(0, 37, 32, 2, 'lstone').rect(0, 38, 32, 1, 'dstone').rect(1, 37, 30, 1, 'lstone'); // 받침돌
    // 아궁이
    b.rect(8, 23, 16, 14, 'ink').rect(9, 21, 14, 2, 'ink').rect(10, 20, 12, 1, 'ink');
    b.rect(9, 24, 14, 13, 'night').rect(10, 22, 12, 2, 'night');
    if (fl) b.rect(8, 23, 1, 14, 'dred').rect(23, 23, 1, 14, 'dred'); // 불빛 받은 안쪽 벽
    // 불
    if (fl) b.grid(fl, 10, 21);
    b.rect(10, 35, 12, 2, 'bark');
    if (!fl) b.rect(11, 35, 10, 1, 'ddstone').rect(13, 34, 6, 1, 'ddstone').rect(14, 34, 3, 1, 'dstone').set(12, 35, 'dstone').set(19, 35, 'dstone'); // 잿더미
    const lg = new Buf(32, 40);
    logLine(lg, 10, 35, 18, 32); logLine(lg, 21, 35, 13, 32);
    lg.set(10, 35, 'khaki').set(21, 35, 'tan');
    if (!fl) lg.map((x, y, c) => (x >= 12 && x <= 19 ? (c === 'brown' ? 'dstone' : 'ddstone') : undefined)).set(18, 32, 'stone').set(13, 32, 'stone'); // 가운데는 숯
    lg.outline();
    if (fl) lg.set(15, 34, 'yellow').set(16, 34, 'lyellow').set(15, 35, 'orange').set(16, 35, 'yellow').set(f % 2 ? 13 : 18, 35, 'ember');
    else lg.set(15, 35, 'ember').set(17, 36, 'dred');               // 잔불
    b.blit(lg);
    // 선반 위 소품
    b.rect(2, 11, 3, 3, 'orange').rect(4, 11, 1, 3, 'dred').set(3, 9, 'green').set(2, 8, 'mgreen').set(4, 8, 'green').set(3, 10, 'mgreen'); // 작은 화분
    b.rect(27, 10, 2, 4, 'cream').rect(28, 10, 1, 4, 'khaki');                                                                              // 양초
    if (fl) b.set(27, 8, f % 2 ? 'yellow' : 'lyellow').set(27, 9, 'orange'); else b.set(27, 9, 'ddstone');
    b.outline();
    return b;
  }
  furn('fireplace', FLAMES.map((fl, f) => fireplaceBuf(fl, f)));
  furn('fireplace_out', fireplaceBuf(null, 0));

  /* ── 반려동물 방석 16×16 ── */
  {
    const b = new Buf(16, 16);
    b.ell(8, 10.5, 7, 4.4, 'dred');
    b.ell(8, 9.6, 7, 4, 'red');
    b.ell(8, 9.6, 5, 2.6, 'cream');
    b.ell(8.6, 10.2, 4.2, 1.9, 'khaki');
    b.ell(7.6, 9.4, 4.2, 1.9, 'cream');
    b.rect(3, 6, 5, 1, (x, y, c) => (c === 'red' ? 'pink' : undefined)).set(2, 7, 'pink').set(2, 8, 'pink');
    b.set(7, 9, 'pink').set(9, 9, 'pink').set(8, 8, 'pink').rect(7, 10, 3, 1, 'pink').set(8, 11, 'pink'); // 발바닥 무늬
    b.outline().shadow(8, 13.6, 7.5, 1.6);
    furn('pet_bed', b);
  }

  /* ── 책장 32×36 ── */
  {
    const b = new Buf(32, 36);
    b.rect(1, 1, 30, 33, 'brown').rect(1, 1, 30, 1, 'tan').rect(1, 1, 1, 33, 'tan').rect(29, 2, 2, 32, 'dbrown').rect(1, 33, 30, 1, 'dbrown');
    b.rect(2, 34, 3, 1, 'bark').rect(27, 34, 3, 1, 'bark');
    const rows = [3, 13, 23];
    for (const y of rows) { b.rect(3, y, 26, 9, 'bark'); b.rect(3, y + 9, 26, 1, 'tan'); b.rect(3, y, 26, 1, 'ink'); }
    const book = (x, y, w, h, c, d) => { b.rect(x, y + 9 - h, w, h, c); b.rect(x + w - 1, y + 9 - h, 1, h, d); b.set(x, y + 9 - h, 'white'); if (h > 5) b.rect(x, y + 9 - h + 2, w - 1, 1, 'cream'); };
    // 위 칸
    book(4, 3, 2, 7, 'red', 'dred'); book(6, 3, 3, 8, 'blue', 'deep'); book(9, 3, 2, 6, 'yellow', 'orange'); book(11, 3, 2, 7, 'mgreen', 'dgreen'); book(13, 3, 3, 8, 'purple', 'night');
    b.rect(20, 9, 5, 3, 'orange').rect(24, 9, 1, 3, 'dred').set(22, 7, 'green').set(21, 6, 'mgreen').set(23, 6, 'green').set(22, 8, 'mgreen').set(22, 5, 'lgreen').set(20, 7, 'mgreen').set(24, 7, 'mgreen'); // 화분
    // 가운데 칸
    book(4, 13, 3, 8, 'sea', 'dsea'); book(7, 13, 2, 7, 'cream', 'khaki'); book(9, 13, 2, 8, 'orange', 'dred');
    b.line(12, 21, 14, 14, 'pink').line(13, 21, 15, 14, 'red');     // 기울어진 책
    b.rect(19, 18, 8, 2, 'blue').rect(19, 19, 8, 1, 'deep').rect(20, 16, 6, 2, 'yellow').rect(20, 17, 6, 1, 'orange').rect(21, 14, 2, 2, 'pink').set(22, 15, 'cream'); // 눕힌 책 + 조개
    // 아래 칸
    book(4, 23, 2, 6, 'purple', 'night'); book(6, 23, 3, 8, 'red', 'dred'); book(9, 23, 2, 7, 'lblue', 'blue'); book(11, 23, 3, 8, 'mgreen', 'dgreen'); book(14, 23, 2, 6, 'yellow', 'orange');
    b.rect(19, 26, 8, 6, 'tan').rect(19, 26, 8, 1, 'khaki').rect(26, 27, 1, 5, 'brown').rect(22, 28, 2, 1, 'dbrown'); // 상자
    b.outline().shadow(16, 34.4, 16, 1.4);
    furn('bookshelf', b);
  }

  /* ── 조개 모빌 16×16 (벽걸이) ── */
  {
    const b = new Buf(16, 16);
    b.rect(2, 3, 12, 2, 'tan').rect(2, 3, 12, 1, 'khaki').set(13, 4, 'brown').set(2, 4, 'brown');
    const sh2 = (x, y, c, d) => { b.rect(x - 1, y, 3, 2, c).set(x, y + 2, c).set(x + 1, y + 1, d).set(x - 1, y, 'white'); };
    sh2(3, 8, 'pink', 'red'); sh2(6, 12, 'cream', 'tan'); sh2(10, 9, 'lblue', 'blue'); sh2(13, 12, 'lyellow', 'yellow');
    b.outline();
    b.line(3, 5, 3, 7, 'cream').line(6, 5, 6, 11, 'cream').line(10, 5, 10, 8, 'cream').line(13, 5, 13, 11, 'cream');
    b.line(4, 2, 7, 0, 'khaki').line(11, 2, 8, 0, 'khaki');
    furn('shell_mobile', b);
  }

  /* ════════════════ 3-2. 2차 확장: 야생 생활 가구 · 유리병 ════════════════ */

  /* ── 상자 덫 16×24, 2프레임 (0 = 문이 올라간 빈 덫 / 1 = 문이 내려오고 틈으로 눈만 빼꼼) ── */
  furn('snare', [0, 1].map((f) => {
    const b = new Buf(16, 24);
    // 나뭇가지를 엮은 문짝(8×8). 세로 살 사이는 어두운 틈
    const door = (y, gap) => {
      b.rect(4, y, 8, 8, gap);
      b.rect(4, y, 1, 8, 'khaki').rect(7, y, 1, 8, 'tan').rect(8, y, 1, 8, 'brown').rect(11, y, 1, 8, 'tan');
      b.rect(4, y, 8, 1, 'khaki').rect(4, y + 7, 8, 1, 'brown').set(4, y + 7, 'tan');
      b.rect(5, y + 5, 2, 1, 'brown').rect(9, y + 5, 2, 1, 'brown');
    };
    // 문이 오르내리는 홈대 + 위 가로대
    b.rect(3, 2, 1, 9, 'tan').rect(12, 2, 1, 9, 'brown').rect(3, 1, 10, 1, 'khaki').set(12, 1, 'tan');
    // 상자 윗면(가지 끝이 나란히)
    for (let x = 1; x <= 14; x++) { b.set(x, 11, x % 2 ? 'khaki' : 'tan').set(x, 12, x % 2 ? 'khaki' : 'tan').set(x, 13, x % 2 ? 'tan' : 'brown'); }
    b.rect(1, 11, 14, 1, (x, y, c) => (x % 2 ? 'cream' : 'khaki'));
    // 앞면: 세로 살 + 위아래 가로대
    b.rect(1, 14, 14, 8, 'bark');
    for (const x of [1, 3, 12, 14]) b.rect(x, 14, 1, 8, x === 14 ? 'brown' : 'tan');
    b.rect(1, 14, 14, 1, 'brown').rect(1, 21, 14, 1, 'dbrown').set(1, 14, 'tan');
    b.set(1, 17, 'cream').set(14, 17, 'cream').set(1, 18, 'khaki').set(14, 18, 'khaki');   // 밧줄 매듭
    if (f === 0) {
      door(2, 'bark');                                              // 들린 문
      b.rect(4, 15, 8, 6, 'ink').rect(4, 21, 8, 1, 'bark');          // 열린 입구
      b.rect(5, 19, 6, 2, 'night');
      b.rect(7, 19, 2, 2, 'red').set(7, 19, 'pink').set(8, 20, 'dred').set(8, 18, 'green').set(9, 17, 'lgreen'); // 미끼 열매
    } else {
      door(14, 'ink');                                              // 닫힌 문
      b.rect(5, 16, 2, 2, 'white').set(6, 17, 'ink');               // 틈으로 보이는 눈
      b.rect(9, 16, 2, 2, 'white').set(9, 17, 'ink');
    }
    b.outline().shadow(8, 22.4, 8, 1.4);
    return b;
  }));

  /* ── 훈제소 32×40, 2프레임 (0 = 잔불만 은은히 / 1 = 문틈·창살로 주황 불빛) ── */
  furn('smokehouse', [0, 1].map((f) => {
    const b = new Buf(32, 40), hot = f === 1;
    // 짧은 돌 굴뚝(지붕 뒤)
    b.rect(22, 3, 5, 10, 'stone').rect(22, 3, 1, 10, 'lstone').rect(26, 3, 1, 10, 'dstone');
    b.rect(23, 5, 3, 1, 'dstone').set(24, 4, 'dstone').set(23, 7, 'dstone').set(25, 7, 'dstone').rect(23, 8, 3, 1, 'dstone');
    b.rect(21, 1, 7, 2, 'lstone').rect(21, 2, 7, 1, 'stone').set(27, 1, 'stone').set(27, 2, 'dstone');
    // 판자 벽(박공 포함)
    const roofY = (x) => 3 + Math.round((x < 16 ? 15 - x : x - 16) * 14 / 15);
    for (let x = 3; x <= 28; x++) {
      const k = (x - 3) % 4;
      for (let y = roofY(x) + 3; y <= 36; y++) {
        let c = k === 3 ? 'brown' : k === 0 ? 'khaki' : 'tan';
        if (y < roofY(x) + 5) c = k === 3 ? 'dbrown' : 'brown';       // 처마 그늘
        if (x >= 27) c = c === 'khaki' ? 'tan' : c === 'tan' ? 'brown' : 'dbrown';
        b.set(x, y, c);
      }
    }
    // 돌 기초
    for (let x = 2; x <= 29; x++) for (let y = 31; y <= 37; y++) {
      const r = y < 34 ? 0 : 1, ry = r ? y - 34 : y - 31;
      let c = ry === 0 ? 'lstone' : 'stone';
      if ((r === 0 && ry === 2) || (r === 1 && ry === 3)) c = 'dstone';
      if ((x + (r ? 3 : 0)) % 6 === 0) c = 'dstone';
      if (x >= 28) c = c === 'lstone' ? 'stone' : c === 'stone' ? 'dstone' : 'ddstone';
      b.set(x, y, c);
    }
    // 지붕(나무 너와, 왼쪽 물매가 밝다)
    for (let x = 0; x <= 31; x++) {
      const y = roofY(x), left = x < 16;
      b.set(x, y, left ? ((x % 3) ? 'brown' : 'tan') : 'dbrown');
      b.set(x, y + 1, left ? 'dbrown' : ((x % 3) ? 'bark' : 'dbrown'));
      b.set(x, y + 2, 'bark');
    }
    b.rect(15, 2, 2, 2, 'tan').set(16, 2, 'brown').set(16, 3, 'brown');   // 용마루 끝
    // 박공의 물고기 표식
    b.rect(12, 13, 8, 1, 'dbrown').rect(13, 12, 4, 1, 'dbrown').rect(13, 14, 4, 1, 'dbrown').set(19, 12, 'dbrown').set(19, 14, 'dbrown').set(13, 13, 'khaki');
    // 문(두 짝) + 문틀
    b.rect(11, 20, 11, 17, 'dbrown');
    b.rect(12, 21, 9, 16, 'brown').rect(12, 21, 1, 16, 'tan').rect(17, 21, 1, 16, 'tan').rect(12, 24, 9, 1, 'dbrown').rect(12, 33, 9, 1, 'dbrown');
    b.set(15, 29, 'ddstone').set(17, 29, 'lstone').set(15, 28, 'ddstone').set(17, 28, 'ddstone');
    // 문틈 불빛
    b.rect(16, 21, 1, 16, hot ? 'orange' : 'bark').rect(12, 36, 9, 1, hot ? 'orange' : 'bark');
    if (hot) {
      b.rect(16, 25, 1, 10, 'yellow').rect(16, 28, 1, 5, 'lyellow').rect(14, 36, 5, 1, 'yellow').set(16, 36, 'lyellow');
      b.rect(15, 30, 1, 3, 'dred').rect(17, 30, 1, 3, 'orange');
    } else {
      b.rect(16, 33, 1, 3, 'dred').set(16, 35, 'ember').rect(15, 36, 3, 1, 'dred');
    }
    // 디딤돌
    b.rect(10, 37, 13, 1, 'lstone').set(10, 37, 'stone').set(22, 37, 'dstone');
    if (hot) b.rect(15, 37, 3, 1, 'glow');
    // 왼쪽 벽: 살창(연기 구멍)
    b.rect(5, 22, 5, 6, 'dbrown').rect(6, 23, 3, 4, 'bark');
    if (hot) b.rect(6, 23, 3, 1, 'orange').rect(6, 25, 3, 1, 'yellow').set(7, 25, 'lyellow');
    else b.rect(6, 23, 3, 1, 'ink').rect(6, 25, 3, 1, 'ink').set(7, 25, 'dred');
    b.outline();
    // 오른쪽 벽에 걸어 둔 생선
    {
      const p = new Buf(32, 40), x = 25, y = 21;
      p.set(x - 1, y + 1, 'dsea').set(x + 1, y + 1, 'dsea').set(x, y + 2, 'dsea');
      p.rect(x - 1, y + 3, 3, 5, 'lstone').rect(x + 1, y + 3, 1, 5, 'dsea').set(x - 1, y + 3, null);
      p.set(x, y + 8, 'lstone').set(x, y + 7, 'ink').set(x - 1, y + 5, 'white');
      b.blit(p.outline());
      b.set(x, y, 'cream').set(x, y - 1, 'ddstone');
    }
    b.shadow(16, 38.4, 16, 1.5);
    return b;
  }));

  /* ── 사냥 은신처 16×32, 2프레임 (0 = 비어 있음 / 1 = 관찰 구멍에 눈 두 개) ── */
  furn('hunting_hide', [0, 1].map((f) => {
    const b = new Buf(16, 32);
    // 꼭대기로 삐져나온 뼈대 장대
    b.line(6, 8, 4, 2, 'brown').line(7, 8, 5, 2, 'tan');
    b.line(9, 8, 11, 1, 'brown').line(10, 8, 12, 1, 'dbrown');
    b.rect(8, 3, 1, 5, 'tan');
    // 마른 풀을 엮은 둥근 움막
    b.ell(8, 17, 7, 10, 'khaki').rect(1, 17, 14, 14, 'khaki');
    b.map((x, y, c) => (c !== 'khaki' ? undefined : x >= 12 ? ((x + (y >> 1)) % 3 ? 'tan' : 'brown') : ((x * 3 + (y >> 2)) % 4 === 0 ? 'tan' : (x <= 3 && y % 5 === 1) ? 'cream' : 'khaki')));
    for (const y of [22, 27]) b.rect(1, y, 14, 1, (x, y2, c) => (c ? (x >= 12 ? 'dbrown' : 'brown') : undefined)); // 가로로 두른 가지
    // 덮어 씌운 잎 뭉치(군데군데)
    const leaf = { mgreen: 1, dgreen: 1, green: 1, lgreen: 1 };
    const tufts = [[8, 10, 3.6], [3.4, 19.5, 2.4], [12.4, 20.5, 2.2], [5.5, 25.4, 2.8], [11.5, 26.6, 2.4], [8.4, 30, 1.8], [2.6, 29.4, 1.6]];
    for (const o of tufts) b.ell(o[0] + 0.5, o[1] + 0.8, o[2] + 0.5, o[2] + 0.4, (x, y, c) => (c ? 'dgreen' : undefined));
    for (const o of tufts) b.ell(o[0], o[1], o[2], o[2], (x, y, c) => (c ? 'mgreen' : undefined));
    for (const o of tufts) b.ell(o[0] - o[2] * 0.25, o[1] - o[2] * 0.3, o[2] * 0.62, o[2] * 0.55, (x, y, c) => (leaf[c] ? 'green' : undefined));
    for (const o of tufts) b.ell(o[0] - o[2] * 0.4, o[1] - o[2] * 0.5, o[2] * 0.34, o[2] * 0.26, (x, y, c) => (c === 'green' ? 'lgreen' : undefined));
    // 관찰 구멍(가지로 짠 틀)
    b.rect(3, 13, 10, 1, 'brown').rect(3, 13, 6, 1, 'tan').rect(3, 18, 10, 1, 'dbrown').rect(3, 18, 6, 1, 'brown');
    b.rect(3, 14, 1, 4, 'brown').rect(12, 14, 1, 4, 'dbrown');
    b.rect(4, 14, 8, 4, 'ink');
    b.set(4, 14, 'dgreen').set(5, 14, 'mgreen').set(11, 14, 'dgreen').set(11, 17, 'pine');      // 틈으로 늘어진 잎
    if (f === 1) { b.rect(5, 15, 2, 2, 'white').set(6, 16, 'ink'); b.rect(9, 15, 2, 2, 'white').set(9, 16, 'ink'); }
    // 꼭대기 묶음
    b.rect(6, 7, 5, 1, 'cream').rect(6, 8, 5, 1, 'khaki');
    // 밑동 풀
    for (const x of [1, 6, 10, 14]) b.set(x, 30, 'lgreen').set(x, 29, (px, py, c) => (c ? 'green' : undefined));
    b.outline().shadow(8, 30.4, 8, 1.5);
    return b;
  }));

  /* ── 돌 화덕 16×25, 4프레임 + 꺼진 모습 ── */
  const OVEN_FLAMES = [
    ['..e...', '..eO..', '.eOOe.', '.eOyOe', 'eOyYOe', 'eOYWyO', '.OYWYO'],
    ['...e..', '.e.Oe.', '.eOOe.', 'eOyOe.', 'eOYyOe', 'OyWYOe', '.OYWYO'],
    ['.e....', '.Oe.e.', '.eOeO.', '.eOyOe', 'eOyYOe', 'eOYWyO', '.OWYYO'],
    ['....e.', '..e...', '.eOe..', '.eOOOe', 'eOyYOe', 'OyYWOe', '.OYWYO'],
  ];
  function stoneOvenBuf(fl, f) {
    const b = new Buf(16, 28);
    const darker = (c) => (c === 'lstone' ? 'stone' : c === 'stone' ? 'dstone' : c === 'dstone' ? 'ddstone' : undefined);
    // 짧은 굴뚝(돔 한가운데)
    b.rect(6, 6, 4, 3, 'stone').rect(6, 6, 1, 3, 'lstone').rect(9, 6, 1, 3, 'dstone');
    b.rect(5, 4, 6, 2, 'lstone').rect(5, 5, 6, 1, 'stone').set(10, 4, 'stone').set(10, 5, 'dstone');
    // 돌을 쌓은 둥근 몸통
    const dome = new Buf(16, 28);
    dome.ell(8, 14.5, 7, 7.4, 'stone').rect(1, 14, 14, 10, 'stone');
    dome.map((x, y) => {
      const row = (y - 7) >> 2, ry = (y - 7) & 3;
      if (ry === 3) return 'dstone';                                  // 가로 줄눈
      if ((x + [1, 4, 0, 3, 1][row % 5]) % 6 === 0) return 'dstone';  // 엇갈린 세로 줄눈
      return ry === 0 ? 'lstone' : 'stone';
    });
    for (const p of [[2, 12, 3], [10, 16, 2], [1, 20, 2]]) dome.rect(p[0], p[1], p[2], 2, (x, y, c) => (c === 'stone' || c === 'lstone' ? 'dstone' : undefined)); // 짙은 돌 몇 개
    dome.map((x, y, c) => (x >= 12 || (x >= 11 && y < 11) ? darker(c) : undefined));
    b.blit(dome);
    // 받침돌
    b.rect(0, 24, 16, 3, 'stone').rect(0, 24, 16, 1, 'lstone').rect(0, 26, 16, 1, 'dstone').set(5, 25, 'dstone').set(11, 25, 'dstone').rect(14, 24, 2, 3, (x, y, c) => darker(c));
    // 아치형 아궁이 + 둘레돌
    const hole = (c, grow) => { b.rect(5 - grow, 17, 6 + grow * 2, 7, c).rect(6 - grow, 16 - grow, 4 + grow * 2, 1, c); if (grow) b.rect(5, 15, 6, 1, c).rect(7, 14, 2, 1, c); else b.rect(7, 15, 2, 1, c); };
    hole('lstone', 1);
    for (const p of [[4, 19], [4, 22], [11, 19], [11, 22], [5, 15], [10, 15], [6, 14], [9, 14]]) b.set(p[0], p[1], 'dstone');
    b.rect(11, 16, 1, 8, (x, y, c) => darker(c));
    hole('ink', 0);
    b.rect(6, 19, 4, 5, 'night');
    if (fl) {
      b.grid(fl, 5, 17);
      b.set(5, 23, 'ember').set(10, 23, 'ember');
      b.set(4, 23, 'glow').set(11, 23, 'glow').set(4, 21, 'lyellow').rect(5, 24, 6, 1, 'glow').rect(6, 25, 4, 1, 'lyellow'); // 돌에 어린 불빛
      b.set(f % 2 ? 7 : 8, 15, 'dred');
    } else {
      b.rect(5, 23, 6, 1, 'dstone').rect(6, 22, 4, 1, 'ddstone').set(7, 22, 'stone').set(8, 23, 'lstone').set(6, 23, 'bark').set(9, 22, 'bark'); // 재와 숯
      b.set(9, 23, 'ember');
    }
    b.outline().shadow(8, 26.5, 8, 1.3);
    return new Buf(16, 25).blit(b, 0, -3);                            // 위쪽 빈 줄을 잘라 16×25
  }
  furn('stone_oven', OVEN_FLAMES.map((fl, f) => stoneOvenBuf(fl, f)));
  furn('stone_oven_out', stoneOvenBuf(null, 0));

  /* ── 나무 그네 32×40 (통나무 A자 틀 + 밧줄에 매단 앉을판) ── */
  {
    const b = new Buf(32, 40);
    for (const m of [0, 1]) {                                      // 양쪽 A자 다리 (m = 좌우 뒤집기)
      const X = (x) => (m ? 31 - x : x);
      for (let y = 8; y <= 34; y++) {                              // 뒷다리(짙고 가늘다)
        const x = Math.round(5.4 + 2.4 * (y - 8) / 26);
        b.set(X(x), y, m ? 'bark' : 'dbrown').set(X(x + 1), y, m ? 'dbrown' : 'bark');
      }
      b.rect(m ? 24 : 3, 25, 5, 2, 'brown').rect(m ? 24 : 3, 25, 5, 1, 'tan');   // 가로 버팀목
      for (let y = 7; y <= 37; y++) {                              // 앞다리(굵은 통나무)
        const x = Math.round(4 - 3 * (y - 7) / 30);
        const c = m ? ['dbrown', 'brown', 'tan'] : ['tan', 'brown', 'dbrown'];   // 화면 왼쪽이 밝게
        b.set(X(x), y, c[0]).set(X(x + 1), y, c[1]).set(X(x + 2), y, c[2]);
      }
    }
    b.rect(1, 3, 30, 4, 'tan').rect(1, 3, 30, 1, 'khaki').rect(1, 5, 30, 1, 'brown').rect(1, 6, 30, 1, 'dbrown'); // 위 통나무
    b.rect(1, 3, 2, 4, 'khaki').set(1, 4, 'cream').set(2, 5, 'tan').set(1, 6, 'tan').rect(29, 4, 2, 3, 'brown').set(30, 6, 'dbrown');
    for (const x of [13, 17]) b.rect(x, 4, 2, 1, 'brown');
    for (const x of [3, 7, 24, 28]) b.rect(x, 3, 1, 4, 'cream').set(x, 6, 'khaki');   // 밧줄로 묶은 자리
    // 앉을판
    b.rect(6, 27, 20, 4, 'tan').rect(6, 27, 20, 1, 'khaki').rect(6, 29, 20, 1, 'brown').rect(6, 30, 20, 1, 'dbrown');
    b.rect(8, 27, 7, 1, 'cream').rect(13, 28, 6, 1, 'brown').set(6, 28, 'khaki').set(25, 28, 'brown').set(25, 27, 'tan');
    // 밧줄
    for (const x of [10, 21]) {
      for (let y = 7; y <= 27; y++) b.set(x, y, (y % 3) ? 'cream' : 'khaki');
      b.rect(x - 1, 7, 3, 2, 'cream').set(x + 1, 8, 'khaki').set(x - 1, 9, 'khaki');   // 위 매듭
      b.rect(x - 1, 31, 3, 1, 'cream').set(x + 1, 31, 'khaki').set(x, 28, 'khaki');     // 판 아래 매듭
    }
    b.outline().shadow(16, 37.6, 16, 1.6);
    furn('swing', b);
  }

  /* ── 통나무 벤치 32×18 (반으로 켠 통나무 + 받침 통나무 둘) ── */
  {
    const b = new Buf(32, 18);
    for (const cx of [7, 25]) {                                    // 받침 통나무 마구리
      b.ell(cx, 13, 3.2, 3.2, 'dbrown').ell(cx - 0.2, 12.8, 2.2, 2.2, 'khaki').ell(cx, 13, 1.2, 1.2, 'tan');
      b.set(cx - 2, 11, 'brown');
    }
    b.rect(1, 9, 30, 4, 'brown');                                  // 껍질 쪽(둥근 아랫면)
    b.rect(1, 9, 30, 1, 'tan').rect(2, 12, 28, 1, 'dbrown').set(1, 12, null).set(30, 12, null).rect(29, 10, 2, 2, 'dbrown');
    for (const p of [[5, 10, 3], [12, 11, 4], [19, 10, 3], [24, 11, 3]]) b.rect(p[0], p[1], p[2], 1, 'dbrown');
    b.rect(1, 6, 30, 3, 'khaki').rect(2, 6, 27, 1, 'cream').rect(1, 8, 30, 1, 'tan');  // 켠 면(앉는 자리)
    for (const p of [[4, 7, 6], [14, 7, 9], [26, 7, 3]]) b.rect(p[0], p[1], p[2], 1, 'tan');
    b.set(30, 6, 'tan').set(30, 7, 'tan').set(10, 7, 'brown').set(22, 7, 'brown');
    b.rect(1, 9, 2, 3, 'khaki').set(1, 10, 'tan').set(2, 11, 'tan');                    // 왼쪽 마구리
    b.outline().shadow(16, 16.4, 15.5, 1.5);
    furn('log_bench', b);
  }

  /* ── 사슴뿔 장식 16×16 (벽걸이) ── */
  furn('antler_mount', gbo([
    '................',
    '.c..c......c..c.',
    '.c..c......c..c.',
    '.ch.c......c.hc.',
    '..hcc..c...cch..',
    '...hc..c.c.ch...',
    '...hhc.c.cchh...',
    '....hc....ch....',
    '.....hbttbh.....',
    '....bttttttd....',
    '....bthttttd....',
    '....btttttbd....',
    '.....bttbbd.....',
    '......bbdd......',
    '.......dd.......',
    '................',
  ]));

  /* ── 유리병 편지 16×16 (모래에 반쯤 박힌 코르크 마개 병 + 돌돌 만 종이) ── */
  nat('bottle', sh(gbo([
    '................',
    '...........tb...',
    '...........tb...',
    '..........fL....',
    '..........fL....',
    '.........fLLa...',
    '........fWLLas..',
    '........fLccas..',
    '.......fWcrcas..',
    '.......fLccaas..',
    '......fLLLaas...',
    '......fLLaaas...',
    '....nnnLaaasnn..',
    '...nnnnnuunnnnu.',
    '...unnuuwwuuuw..',
    '................',
  ], null, [
    '................',
    '................',
    '................',
    '.....W..........',
    '....WWW.......W.',
    '.....W..........',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ]), 6, 1.6));

  /* ════════════════ 4. 아이템 아이콘 (i_<id>, 16×16, anchor 'tl') ════════════════ */
  /** rows: 속 색만 그린 격자(외곽선 자동). over: 외곽선 뒤에 얹는 격자(김·낚싯줄·반짝임) */
  const icon = (id, rows, over, legend) => reg('i_' + id, gbo(rows, { align: 'c', legend }, over), 'tl');

  /* ── 도구 ── */
  icon('axe', [
    '........33......',
    '.......32211....',
    '........322111..',
    '.........tb2211.',
    '........tb.2221.',
    '.......tb..2221.',
    '......tb...322..',
    '.....tb.....3...',
    '....tb..........',
    '...tb...........',
    '..tb............',
    '..b.............',
  ]);
  icon('pickaxe', [
    '.....111122.....',
    '...1122..t222...',
    '..12....tb.223..',
    '..2....tb...23..',
    '......tb.....3..',
    '.....tb......3..',
    '....tb..........',
    '...tb...........',
    '..tb............',
    '..b.............',
  ]);
  icon('rod', [
    '............b...',
    '...........b....',
    '..........b.....',
    '.........b......',
    '........b.......',
    '.......b........',
    '......b.........',
    '.....b..........',
    '....tb.......r..',
    '...t2b......rrr.',
    '..tb........WWW.',
    '..b..........W..',
  ], [
    '.............1..',
    '.............1..',
    '.............1..',
    '.............1..',
    '.............1..',
    '.............1..',
    '.............1..',
    '................',
    '................',
    '................',
    '................',
    '................',
  ]);
  icon('bow', [
    '......tb........',
    '....ttb.........',
    '...tb...........',
    '..tb............',
    '..tb............',
    '.tb.........2...',
    '.tbhhhhhhhhh22..',
    '.tb.........2...',
    '..tb............',
    '..tb............',
    '...tb...........',
    '....ttb.........',
    '......tb........',
  ], [
    '................',
    '.......1........',
    '.......1........',
    '.......1........',
    '.......1........',
    '.......1........',
    '................',
    '.......1........',
    '.......1........',
    '.......1........',
    '.......1........',
    '.......1........',
    '................',
  ]);
  icon('pot', [
    '.......33.......',
    '....33333333....',
    '...3222222223...',
    '..444444444444..',
    '.4.3233333334.4.',
    '.4.3233333334.4.',
    '...3233333344...',
    '...3323333344...',
    '....33333344....',
    '.....444444.....',
  ]);
  icon('handlamp', [
    '......3333......',
    '.....3....3.....',
    '.....3....3.....',
    '......4444......',
    '.....444444.....',
    '.....YyyyyY.....',
    '....3YyYYyY3....',
    '....3yYWWYy3....',
    '....3yYWWYy3....',
    '....3YyYYyY3....',
    '.....444444.....',
    '....44444444....',
  ]);

  /* ── 재료 ── */
  icon('wood', [
    '.....bb.........',
    '...tttttttt.....',
    '..tbbbbbbbbhh...',
    '..bbbdbbbbhcch..',
    '..bbbbbbdbhtch..',
    '..bdbbbbbbhcch..',
    '..dbbbbdbbdhh...',
    '...dddddddd.....',
  ]);
  icon('branch', [
    '.............t..',
    '....t.......tb..',
    '....tb.....tb...',
    '.....tb...tb....',
    '......tb.tb.....',
    '.......tbb..gl..',
    '.......tbbbglg..',
    '......tb...gg...',
    '.....tb.........',
    '....tb..........',
    '...tb...........',
  ]);
  icon('stone', [
    '.....11111......',
    '...1111222222...',
    '..11122222223...',
    '..1122222222333.',
    '.11222223222333.',
    '.12222222223333.',
    '.2222222233334..',
    '..22233333344...',
    '...3333334......',
  ]);
  icon('fiber', [
    '...l....g...l...',
    '...lg..lg..lg...',
    '....g..lg..g....',
    '....lg.lg.lg....',
    '.....g.lg.g.....',
    '.....lglggg.....',
    '.....hhhhhh.....',
    '.....tttttt.....',
    '.....glgmgg.....',
    '....lg.lg.gm....',
    '....g..lm..g....',
  ]);
  icon('shell', [
    '.....WiWiWi.....',
    '...cicicicici...',
    '..icicicicicic..',
    '.cicicicicicici.',
    '.cicicicicicici.',
    '..icicicicicic..',
    '...cicicicici...',
    '....icicicic....',
    '.....tttttt.....',
    '......tttt......',
  ]);
  icon('flower', [
    '.....ii..ii.....',
    '....iiiiiiii....',
    '....iiiyyiii....',
    '...iiiyOOyiii...',
    '...iiiyOOyiii...',
    '....iiiyyiii....',
    '....iiiiiiii....',
    '.....ii.gii.....',
    '........g..ll...',
    '...ll...g.lgg...',
    '...lgl..glg.....',
    '....ggg.gg......',
    '......gggg......',
  ]);
  icon('iron', [
    '......3333......',
    '....3322223.....',
    '...322O2223333..',
    '..3222Oy223334..',
    '..322222333344..',
    '.3322O33334444..',
    '.332Oy333O4444..',
    '.333333334O444..',
    '..33334444444...',
    '...444444444....',
  ]);
  icon('hide', [
    '..bb........bb..',
    '..btb......btb..',
    '...bttttttttb...',
    '....tthhhhtt....',
    '....thhhhhht....',
    '...bthhdhhhtb...',
    '...bthhhhdhtb...',
    '....thdhhhht....',
    '....tthhhhtt....',
    '...bttttttttb...',
    '..btb.tttt.btb..',
    '..bb...bb...bb..',
  ]);
  icon('feather', [
    '...........WW...',
    '.........WWWc...',
    '........WWtcc...',
    '.......WWtcc....',
    '......W.tcch....',
    '.....WWtOch.....',
    '....WWtOc.......',
    '....WtOhh.......',
    '...ctOh.........',
    '...th...........',
    '..t.............',
  ]);
  icon('rope', [
    '....hhhhhhhh....',
    '..hhcccccccchh..',
    '.hcchttttttthch.',
    '.hchtt....tthch.',
    '.hcchttttttchht.',
    '.thccccccccchtt.',
    '.hthhhhhhhhhtht.',
    '.hcttttttttttch.',
    '.thccccccccchtt.',
    '..tthhhhhhhhtt..',
    '....tttttttt....',
  ]);
  icon('plank', [
    '..hhhhhhhhhhh...',
    '..htttttttttb...',
    '..httbttttttb...',
    '..tbbbbbbbbbb...',
    '....hhhhhhhhhhh.',
    '....httttttbttb.',
    '....htttttttttb.',
    '....tbbbbbbbbbb.',
  ]);
  icon('cloth', [
    '..ccccccccccc...',
    '.cWWWWWWWWWWWc..',
    '.cOOOOOOOOOOOh..',
    '.cWWWWWWWWWWWh..',
    '.hccccccccccch..',
    '.thhhhhhhhhhht..',
    '.cWWWWWWWWWWWc..',
    '.cOOOOOOOOOOOh..',
    '.cWWWWWWWWWWWh..',
    '.hhhhhhhhhhhht..',
  ]);

  /* ── 날것 ── */
  icon('berry', [
    '.......gg.......',
    '......glgg......',
    '.....gg.b.......',
    '....rr..b.rr....',
    '...rirr.brirr...',
    '...rrrR.rrrrR...',
    '...rrRRrrrrRR...',
    '....RRrirrRR....',
    '......rrrrR.....',
    '......rrrRR.....',
    '.......RRR......',
  ]);
  const MUSH = [
    '.....bbbbbb.....',
    '...bbtttttbbb...',
    '..bttchtttbbbb..',
    '.btthhttttbbbbb.',
    '.bttttttbbbbbbd.',
    '.bbbbbbbbbbbddd.',
    '..ddccccccchdd..',
    '.....cccchh.....',
    '.....ccchh......',
    '.....cccchh.....',
    '....ccccchhh....',
  ];
  icon('mushroom', MUSH);
  icon('coconut', [
    '....bbbbbbbb....',
    '..bbWWWWWWWWbb..',
    '.bWWWccccccWWWb.',
    '.bWWccffffccWWb.',
    '.bbWWWccccWWWbb.',
    '.bdbbWWWWWWbbdb.',
    '.bbbbbbbbbbbbdd.',
    '.bbtbbbbbbbbddd.',
    '..bbbbbbbbbddd..',
    '...dbbbbbdddd...',
    '.....dddddd.....',
  ]);
  icon('meat_raw', [
    '..........WW....',
    '.........WWWW...',
    '.......rrrWW.W..',
    '.....rriirr.WW..',
    '....riiiirrr....',
    '...riiWiirrrR...',
    '...riiiirrrRR...',
    '...rriirrrRRR...',
    '....rrrrrRRR....',
    '.WW.crrRRRR.....',
    '.WWWcRRR........',
    '..WW............',
  ]);
  icon('crab', [
    '..rr........rr..',
    '.rOOr......rOOr.',
    '.rr.r......r.rr.',
    '..rr.k....k.rr..',
    '...r.rrrrrr.r...',
    '...rrOOOOOOrr...',
    '..rrOOrOOrOOrr..',
    '..rOOOOOOOOOOr..',
    '..rrOOOOOOOOrr..',
    '.r.rrrrrrrrrr.r.',
    '.r.r..r..r..r.r.',
  ]);
  icon('marshmallow', [
    '..WWWWWW........',
    '.WWWWWWWW.......',
    '.cWWWWWWc.WWWW..',
    '.WccccccWWWWWWW.',
    '.WWWWWWWccWWWWc.',
    '.WWWWWWWcWccccc.',
    '.WWWWWWWcWWWWWc.',
    '.cWWWWWccWWWWWc.',
    '..cccccc.cWWWc..',
    '..........ccc...',
  ]);
  icon('cocoa', [
    '....bbbbbbbb....',
    '...bttttttttb...',
    '...dbbbbbbbbd...',
    '...rrrrrrrrRR...',
    '...rccccccccR...',
    '...rccbbbbccR...',
    '...rcbbdbbdcR...',
    '...rccbbbbccR...',
    '...rccccccccR...',
    '...rrrrrrrrRR...',
    '...RRRRRRRRRR...',
  ]);

  /* ── 요리 ── */
  const STEAM = (n, dx) => [dx ? '...W....W.......' : '.....W....W.....', dx ? '..W....W........' : '....W....W......', dx ? '...W....W.......' : '.....W....W.....'].concat(new Array(n).fill('................'));
  icon('grilled_fish', [
    '......OOOO...O..',
    '....OOyyyOO.OO..',
    '...OyybybyOOOO..',
    '.tOkyybybyyOOtt.',
    '...OyybybyOOOO..',
    '....OOyyyOO.OO..',
    '......OOOO...O..',
  ]);
  icon('skewer', [
    '.......t........',
    '.......t........',
    '....bbbbbbb.....',
    '...bttbbbbbd....',
    '...bbbbbbbdd....',
    '....lggggmm.....',
    '....ggggmmm.....',
    '....irrrrRR.....',
    '....rrrrRRR.....',
    '....bbbbbbb.....',
    '...bttbbbbbd....',
    '...bbbbbbddd....',
    '....ddddddd.....',
    '.......t........',
    '.......t........',
    '.......b........',
  ]);
  icon('grilled_mushroom', [
    '................',
    '................',
    '................',
    '................',
    '.....bbbbbb.....',
    '...bbtdtdtbbb...',
    '..btdtdtdbdbbb..',
    '.btdtdtdbdbdbbb.',
    '.bbbbbbbbbbbddd.',
    '..ddhhhhhhhtdd..',
    '.....hhhhtt.....',
    '.....hhhtt......',
    '....hhhhhtt.....',
  ], STEAM(10));
  icon('grilled_crab', [
    '................',
    '..OO........OO..',
    '.OyyO......OyyO.',
    '.OO.O......O.OO.',
    '..OO.k....k.OO..',
    '...O.OOOOOO.O...',
    '...OOyyyyyyOO...',
    '..OOyyOyyOyyOO..',
    '..OyyyyyyyyyyO..',
    '..OOyyyyyyyyOO..',
    '.gggOOOOOOOOggg.',
    '..gmmmmmmmmmmg..',
  ]);
  icon('seafood_stew', [
    '................',
    '................',
    '................',
    '................',
    '..444444444444..',
    '.43rrOrrcrrrr34.',
    '.43rcrrrrrgrO34.',
    '.443rrrgrrrr344.',
    '..3444444444433.',
    '..323333333334..',
    '..323333333334..',
    '...3233333344...',
    '....33333344....',
    '.....444444.....',
  ], STEAM(11));
  icon('roasted_marshmallow', [
    '.........dbbd...',
    '........dbttbb..',
    '........bthhtt..',
    '........thWWhh..',
    '........hWWWWc..',
    '........WWWWWc..',
    '.......tcWWWcc..',
    '......tb.ccc....',
    '.....tb.........',
    '....tb..........',
    '...tb...........',
    '..tb............',
  ]);
  icon('hot_cocoa', [
    '................',
    '................',
    '................',
    '................',
    '..cccccccc......',
    '..cdddWWdc.rr...',
    '..rddddddrr..r..',
    '..rirrrrrRr..r..',
    '..rirrrrrRr..r..',
    '..rirrrrrRrrr...',
    '..rrrrrrrRR.....',
    '...rrrrrRR......',
    '...RRRRRRR......',
  ], STEAM(10, 1));
  icon('berry_tea', [
    '................',
    '................',
    '................',
    '................',
    '..BBBBBBBBB.....',
    '..WiiiriiiW.BB..',
    '..WWiiiiiWWB..B.',
    '..WcWWWWWcW...B.',
    '..WcWWWWWcW..B..',
    '..WWcWWWcWWBB...',
    '...WWWWWWW......',
    '.LLcccccccLL....',
    '..LLLLLLLLL.....',
  ], STEAM(10, 1));

  /* ── 물고기 10종 (머리가 왼쪽) ── */
  icon('horse_mackerel', [   // 전갱이: 작고 날씬, 노란 옆줄
    '......SSSS......',
    '....SSssssSS..S.',
    '..SSsssssssSSSS.',
    '.SkssyyyyyysSS..',
    '.1111111111SSSS.',
    '...11111111...S.',
    '......111.......',
  ]);
  icon('mackerel', [         // 고등어: 푸른 등에 물결무늬
    '.....AAAAAA.....',
    '...AABABABAAA.A.',
    '..ABABABABABAAA.',
    '.BBkBBBBBBBBBAA.',
    '.BWBLLLLLLLLBA..',
    '.LWWWWWWWWWLAAA.',
    '..WWWWWWWWW..AA.',
    '....WWWWW.....A.',
  ]);
  icon('flounder', [         // 광어: 납작한 타원, 두 눈이 한쪽에, 지느러미 테두리
    '....hwhwhw......',
    '..hwttttttwh....',
    '.httbtttcttth...',
    '.tkWttbtttttt.h.',
    '.ttttttttbttthh.',
    '.tkWtcttttttt.h.',
    '.httttbtttctth..',
    '..hwttttttwh....',
    '....hwhwhw......',
  ], null, { t: 'brown', b: 'dbrown', c: 'tan', h: 'khaki', w: 'cream' });
  icon('squid', [            // 오징어: 세모 지느러미 + 다리
    '.......WW.......',
    '......WWWW......',
    '....iWWWWWWi....',
    '...iiWWWWWWii...',
    '....iWWrWWWi....',
    '.....WWWWWi.....',
    '.....WWWrWi.....',
    '.....WWWWWi.....',
    '.....WrWWWi.....',
    '.....kWWWki.....',
    '.....WWWWWW.....',
    '....W.W.WW.W....',
    '....W.W.W..W....',
    '...W..W.W...W...',
  ]);
  icon('seabream', [         // 참돔: 키 큰 붉은 몸, 푸른 점
    '....r.r.r.......',
    '...rrrrrrrr.....',
    '..rriiiiiirr..r.',
    '.rrikiiLiiirrrr.',
    '.riiiiiiiLiirr..',
    '.rriiLiiiiirrrr.',
    '..WiiiiiiiWr..r.',
    '...WWWWWWW......',
    '.....W.W........',
  ]);
  icon('crucian', [          // 붕어: 둥글고 은회색
    '......333.......',
    '....33222333....',
    '..3322222223..3.',
    '.32k22212122333.',
    '.22221212122233.',
    '.1112121212123..',
    '..1111111111.33.',
    '....t11tt.....3.',
  ]);
  icon('sweetfish', [        // 은어: 가늘고 올리브색 등, 노란 무늬
    '......GGG.......',
    '...GGGmmmGGG..G.',
    '.GmkmyymmmmmGGG.',
    '.fffyyffffffmG..',
    '..ffffffffff.GG.',
    '.....ff.........',
  ]);
  const CARP = [             // 잉어: 크고 통통, 비늘과 수염
    '.....ddddd......',
    '...ddbbbbbdd....',
    '..dbbtbtbtbbd.d.',
    '.dbkbtbtbtbtbdd.',
    '.bbbtbtbtbtbbd..',
    '.tbbbtbtbtbtbdd.',
    '.t.hhhhhhhhhd.d.',
    '...hhhhhhhh.....',
    '.....h..h.......',
  ];
  icon('carp', CARP);
  icon('catfish', [          // 메기: 넓적한 머리, 수염, 길게 빠지는 꼬리
    '....44444.......',
    '..443333444.....',
    '.443k3344444..4.',
    '.44444444444444.',
    '.hhh444444444.4.',
    '.c.hhhhh444.....',
    '.c...hhh........',
  ]);
  icon('goldcarp', CARP, [   // 황금잉어: 금빛 + 반짝임
    '............W...',
    '...........WWW..',
    '............W...',
    '................',
    '................',
    '................',
    '................',
    '..W.............',
    '................',
  ], { d: 'orange', b: 'yellow', t: 'lyellow', h: 'white', k: 'ink' });
  const FISH_ANY = [         // 아무 물고기(제작 재료 표기용)
    '.....SSSS.......',
    '...SSssssSS...S.',
    '..SsssssssaS.SS.',
    '.SskssssssaaSSS.',
    '.saasssssaaaSSS.',
    '..aaaaaaaaaS.SS.',
    '...ffaaaaff...S.',
    '.....ffff.......',
  ];
  icon('fish_any', FISH_ANY);
  icon('@fish', FISH_ANY); // G.sprites.iconURL('@fish') 로 바로 찾을 수 있게 같은 그림을 한 번 더 등록

  /* ── 덤: 16×16으로 줄이면 뭉개지는 길쭉한 가구 3종의 전용 아이콘 (iconURL은 i_<id>를 먼저 찾는다) ── */
  icon('campfire', [
    '.......e........',
    '.......ee.......',
    '......eOe.e.....',
    '.....eOOOeee....',
    '....eeOyOOOe....',
    '....eOyyyOOe....',
    '...eOOyYYyOe....',
    '...eOyYWWYyOe...',
    '..tteOyWWYOett..',
    '...bttOyyObtb...',
    '.11.bbttttbb.11.',
    '.1233bbddbb1233.',
    '.223.123123.223.',
    '.....2331233....',
  ]);
  icon('lantern_post', [
    '..tttttttttb....',
    '..tbbbbbbbbb....',
    '..tb....4.......',
    '..tb...444......',
    '..tb..44444.....',
    '..tb..yYYYy.....',
    '..tb..yYWYy.....',
    '..tb..yYWYy.....',
    '..tb..yYYYy.....',
    '..tb..44444.....',
    '..tb...444......',
    '..tb............',
    '..tb............',
    '.2tb3...........',
  ]);
  icon('string_lights', [
    '.tb..........tb.',
    '.tb..........tb.',
    '.tb..........tb.',
    '.tb.YY....aa.tb.',
    '.tb.YY.ii.aa.tb.',
    '.tb....ii....tb.',
    '.tb..........tb.',
    '.tb..........tb.',
    '.tb..........tb.',
    '.tb..........tb.',
    '.tb..........tb.',
    '.tb..........tb.',
  ], [
    '................',
    '...k........k...',
    '....kk....kk....',
    '......kkkk......',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ]);

  /* ════════════════ 4-2. 2차 확장 아이콘 ════════════════ */
  icon('smoked_fish', [       // 훈제 생선: 장대에 나란히 매단 노릇한 생선 두 마리
    '.tttttttttttttb.',
    '...OO......OO...',
    '..OkOb....OkOb..',
    '..yOObb...yOObb.',
    '..yOObb...yOObb.',
    '..yObOb...yObOb.',
    '..yOObb...yOObb.',
    '..yObOb...yObOb.',
    '...yOb.....yOb..',
    '...yOb.....yOb..',
    '....O.......O...',
    '...bOb.....bOb..',
    '..bb.bb...bb.bb.',
  ]);
  icon('jerky', [             // 육포: 구불구불 말린 고기 두 가닥
    '.RRRR....RRRR...',
    '.RrrrRRRRrrrrRR.',
    '.RrirrrrrrirrrR.',
    '.RRRrrrRRRrrcrR.',
    '....RRR...RRRRR.',
    '................',
    '..RRRR....RRRR..',
    '.RRrrrRRRRrrrRR.',
    '.RrcrirrrrrirrR.',
    '.RrrRRrrrRRrrRR.',
    '.RRR..RRR..RRR..',
  ], null, { R: 'dbrown', r: 'dred', i: 'red', c: 'tan' });
  icon('antler', [            // 사슴뿔: 가지가 셋 뻗은 뿔 하나
    '..........c.....',
    '......c...c..c..',
    '......c..cc..c..',
    '..c...cc.ch.cc..',
    '..c....cchhcc...',
    '..cc...cchhh....',
    '...cc.cchh......',
    '...hccchh.......',
    '....hhhh........',
    '...hhh..........',
    '..thh...........',
    '.ttt............',
    '..t.............',
  ]);

  /* ── 물고기 6종 (머리가 왼쪽) ── */
  icon('rockfish', [          // 우럭: 거무스름하고 통통, 가시 등지느러미, 큰 입
    '....3.3.3.3.....',
    '...343434343....',
    '..444N444N444.4.',
    '.44yk4N444N4444.',
    '.4444444N444444.',
    '.k4334443344.44.',
    '..2233332233..4.',
    '...22222222.....',
    '.....3..3.......',
  ]);
  icon('puffer', [            // 복어: 동그란 몸에 가시
    '....c..c..c.....',
    '....hhhhhhh.....',
    '..chhdhhhdhhc...',
    '..hhhhhdhhhhh.h.',
    '.chkWhhhhhdhhhh.',
    '..hkkhhhhhhhhhh.',
    '.iWWWhhhhhhhW.h.',
    '..WWWWWWWWWWW...',
    '..cWWWWWWWWWc...',
    '....WWWWWWW.....',
    '....c..c..c.....',
  ]);
  icon('seabass', [           // 농어: 길쭉한 은빛 몸, 가시 등지느러미, 큰 입
    '.....3.3.3......',
    '....33333..33...',
    '..NNNNNNNNNNN.3.',
    '.N1k11N1N1N1NN3.',
    '.111111111111N3.',
    '.WWWWWWWWWWW.33.',
    '..3WWWWWWW....3.',
    '.....3...3......',
  ]);
  icon('octopus', [           // 문어: 둥근 머리와 말린 다리
    '.....vvvvv......',
    '....vvvvvvv.....',
    '...vviivvvvv....',
    '...vivvvvvvv....',
    '...vvvvvvvvv....',
    '...vWkvvvWkv....',
    '...vvvvvvvvv....',
    '..vvvvvvvvvvv...',
    '.vv.vv.vv.vvvv..',
    '.v..v..v...v.v..',
    '.vi.vi.vi..v.vi.',
    '..v..v..vv.i..v.',
  ]);
  icon('trout', [             // 송어: 점박이 등, 분홍 옆줄
    '.....GGG........',
    '...GGmmmGG....G.',
    '..GmGmmGmmG..GG.',
    '.mmkmmGmmGmmGGG.',
    '.iiiiiiiiiiiiG..',
    '.cckcccckccc.GG.',
    '..ccccccccc...G.',
    '....tc..t.......',
  ]);
  icon('eel', [               // 뱀장어: 구불구불 긴 몸
    '..KKKKK.........',
    '.KcdddKKKK......',
    '.hhhhddddKK.....',
    '....hhhhddK.....',
    '.......hhdK.....',
    '.....KKddd......',
    '...KKdddhh......',
    '..KKddhh........',
    '..Kdh.......K...',
    '..Kddd.....KK...',
    '...hdddKKKKd....',
    '....hhhhhhh.....',
  ]);

  /* ── 덤: 16×16으로 줄이면 뭉개지는 새 가구 2종의 전용 아이콘 ── */
  icon('smokehouse', [
    '..........11....',
    '.......bb.12....',
    '......bttb12....',
    '.....bthhdb2....',
    '....bthhhhdb....',
    '...bthddddhdb...',
    '..bthhhhhhhhdb..',
    '.bbhhhhhhhhhhdd.',
    '..thhbbObbhht...',
    '..thhbbObbhht...',
    '..thhbbybbhtt...',
    '..thhbbybbhtt...',
    '..122bbybb233...',
    '..111bOyOb223...',
  ]);
  icon('hunting_hide', [
    '.....b....b.....',
    '......b..b......',
    '......cccc......',
    '....mggggmhh....',
    '...mgllggmhht...',
    '..hhmggggmhhtt..',
    '..tbbbbbbbbbbd..',
    '..hbkkkkkkkkdt..',
    '..hbkkkkkkkkdt..',
    '..hbbbbbbbbbdt..',
    '.mgghhhhmggmtt..',
    '.gllghhmgllgmt..',
    '.mggmhhhmggmmt..',
    '.hmmhhthhmmhtt..',
  ]);
})();

