// QA: 실제 키 입력으로 걷고 행동하는 '플레이어 봇' 도우미
// 경로 탐색만 페이지 상태를 읽고(사용자가 화면을 보는 것에 해당), 조작은 전부 page.keyboard 로 한다.

export async function inject(q) {
  await q.page.evaluate(() => {
    const TS = 16;
    window.QA = {
      pos() { const p = G.game.player; return { x: p.x, y: p.y, dir: p.dir, tx: Math.floor(p.x / TS), ty: Math.floor((p.y - 5) / TS), mode: G.mode, map: G.world.cur }; },
      free(tx, ty) { return !G.world.blocked(tx * TS + 8, ty * TS + 8, 5); },
      // BFS: 현재 타일 → 목표 타일(또는 목표의 이웃). 반환: [[tx,ty],...]
      path(gx, gy, adjacent) {
        const m = G.world.map, W = m.w, H = m.h;
        const s = this.pos();
        const start = s.ty * W + s.tx;
        const prev = new Int32Array(W * H).fill(-1);
        const q = [start]; prev[start] = start;
        const isGoal = (tx, ty) => adjacent ? (Math.abs(tx - gx) + Math.abs(ty - gy) === 1) : (tx === gx && ty === gy);
        let found = -1;
        for (let h = 0; h < q.length; h++) {
          const i = q[h], tx = i % W, ty = (i / W) | 0;
          if (isGoal(tx, ty)) { found = i; break; }
          for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
            const nx = tx + dx, ny = ty + dy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
            const j = ny * W + nx;
            if (prev[j] >= 0 || !this.free(nx, ny)) continue;
            prev[j] = i; q.push(j);
          }
        }
        if (found < 0) return null;
        const out = [];
        for (let i = found; i !== start; i = prev[i]) out.push([i % W, (i / W) | 0]);
        return out.reverse();
      },
      nearest(type, exclude) {
        const p = this.pos(); let best = null, bd = 1e9;
        for (const n of G.world.nodes) {
          if (n.type !== type || n.empty) continue;
          if (exclude && exclude.some((e) => e[0] === n.tx && e[1] === n.ty)) continue;
          const d = Math.hypot(n.tx * TS + 8 - p.x, n.ty * TS + 8 - p.y);
          if (d < bd) { bd = d; best = { tx: n.tx, ty: n.ty, d: Math.round(d / TS * 10) / 10 }; }
        }
        return best;
      },
      hint() { const h = document.querySelector('.hud-hint'); return h && !h.hidden && !h.dataset.off ? h.textContent.trim() : null; },
      quest() { const e = document.querySelector('.hud-quest'); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; },
      toasts() { return [...document.querySelectorAll('.toasts-side > *, .toasts-top > *')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()); },
      inv() { return JSON.stringify(G.state.inv); },
      clock() { return G.state.time.day + '일 ' + G.time.label() + ' 포만' + Math.round(G.state.player.hunger) + ' 기력' + Math.round(G.state.player.energy); },
    };
  });
}

const KEY = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' };

export function bot(q) {
  const page = q.page;
  const downKeys = new Set();
  const setKeys = async (want) => {
    for (const k of [...downKeys]) if (!want.has(k)) { await page.keyboard.up(k); downKeys.delete(k); }
    for (const k of want) if (!downKeys.has(k)) { await page.keyboard.down(k); downKeys.add(k); }
  };
  const stop = async () => setKeys(new Set());
  const pos = () => page.evaluate('QA.pos()');

  // 타일 중심(충돌 상자 기준)까지 키로 걷기
  async function stepTo(tx, ty, tol = 2.2, timeout = 5000) {
    const gx = tx * 16 + 8, gy = ty * 16 + 13;
    const t0 = Date.now();
    let last = null, stuck = 0;
    while (Date.now() - t0 < timeout) {
      const p = await pos();
      if (p.mode !== 'play' && p.mode !== 'build') { await stop(); return 'mode:' + p.mode; }
      const dx = gx - p.x, dy = gy - p.y;
      if (Math.abs(dx) <= tol && Math.abs(dy) <= tol) { return 'ok'; }
      const want = new Set();
      if (dx > tol) want.add(KEY.right); else if (dx < -tol) want.add(KEY.left);
      if (dy > tol) want.add(KEY.down); else if (dy < -tol) want.add(KEY.up);
      await setKeys(want);
      if (last && Math.abs(last.x - p.x) < 0.2 && Math.abs(last.y - p.y) < 0.2) { if (++stuck > 25) { await stop(); return 'stuck'; } } else stuck = 0;
      last = p;
      await page.waitForTimeout(16);
    }
    await stop();
    return 'timeout';
  }
  async function walkTo(gx, gy, adjacent = false) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const path = await page.evaluate(([gx, gy, adj]) => QA.path(gx, gy, adj), [gx, gy, adjacent]);
      if (!path) { await stop(); return 'nopath'; }
      let res = 'ok';
      for (const [tx, ty] of path) { res = await stepTo(tx, ty); if (res !== 'ok') break; }
      await stop();
      if (res === 'ok') return 'ok';
      if (res.startsWith('mode')) return res;
    }
    return 'fail';
  }
  async function face(dir) {
    // 살짝 눌러 방향만 바꾼다
    await page.keyboard.down(KEY[dir]); await page.waitForTimeout(50); await page.keyboard.up(KEY[dir]); await page.waitForTimeout(60);
  }
  async function faceTile(tx, ty) {
    const p = await pos();
    const dx = tx - p.tx, dy = ty - p.ty;
    const dir = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
    await face(dir);
    return dir;
  }
  async function act(ms = 60, wait = 350) { await page.keyboard.down('Space'); await page.waitForTimeout(ms); await page.keyboard.up('Space'); await page.waitForTimeout(wait); }
  // 노드 하나 채집. 반환 {res, hint}
  async function gather(type, solid, exclude) {
    const n = await page.evaluate(([t, ex]) => QA.nearest(t, ex), [type, exclude || []]);
    if (!n) return { res: 'none' };
    const r = await walkTo(n.tx, n.ty, solid);
    if (r !== 'ok') return { res: r, n };
    if (solid) await faceTile(n.tx, n.ty);
    await page.waitForTimeout(80);
    const hint = await page.evaluate('QA.hint()');
    await act();
    return { res: 'ok', hint, n };
  }
  return { stepTo, walkTo, face, faceTile, act, gather, stop, pos };
}
