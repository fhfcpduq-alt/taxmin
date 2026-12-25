// 게임플레이 섹터 자동 검수
// 사용: node tools/test_game.mjs [--stub] [--only 이름일부] [--long]
//   --stub : 실제 index.html 대신 tools/game_stub.html(간이 월드)로 검사
//   --long : 연속 플레이 시뮬레이션을 실시간 30초로(기본은 실시간 30초 + 가속 3분)
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const stub = args.includes('--stub');
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const pageFile = stub ? 'tools/game_stub.html' : 'index.html';
const query = stub && args.includes('--noui') ? '?noui' : '';

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
// 폰트 CDN은 이 작업 환경에서 막혀 있으므로 로컬 fonts/ 로 대신 응답한다(shot.mjs와 같은 방식)
await page.route('**/cdn.jsdelivr.net/**', (r) => { const f = path.join(root, 'fonts', path.basename(new URL(r.request().url()).pathname)); r.fulfill({ path: f, contentType: 'font/woff2' }).catch(() => r.abort()); });
await page.goto(pathToFileURL(path.join(root, pageFile)).href + query);
await page.waitForTimeout(500);

const results = [];
let group = '';
function check(name, ok, detail) {
  results.push({ group, name, ok: !!ok, detail });
  console.log((ok ? '  ok   ' : '  FAIL ') + name + (detail !== undefined ? '  → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''));
}
const ev = (fn, arg) => page.evaluate(fn, arg);
async function waitFor(fn, timeout = 6000, arg) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await page.evaluate(fn, arg)) return true;
    await page.waitForTimeout(60);
  }
  return false;
}

/* 페이지 안 도우미 */
async function install() {
  await ev(() => {
    const TILE = 16;
    const D = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
    const dbg = () => G.debug.game;
    const T = (window.T = {
      ev: [], toasts: [], hints: [], confirms: [],
      standable(tx, ty) {
        if (G.world.isWater(tx, ty)) return false;
        if (G.world.nodeAt(tx, ty) || G.world.placedAt(tx, ty)) return false;
        return !G.world.blocked(tx * TILE + 8, ty * TILE + 12 - 5, 5);
      },
      /** type 노드 옆에 서서 바라본다 */
      near(type, pick) {
        const p = G.state.player;
        const list = G.world.nodes.filter((n) => n.type === type && !n.empty)
          .sort((a, b) => Math.hypot(a.tx * 16 - p.x, a.ty * 16 - p.y) - Math.hypot(b.tx * 16 - p.x, b.ty * 16 - p.y));
        for (const n of list) {
          for (const [dir, back] of [['right', 'left'], ['left', 'right'], ['up', 'down'], ['down', 'up']]) {
            const sx = n.tx + D[back][0], sy = n.ty + D[back][1];
            if (!T.standable(sx, sy)) continue;
            // 주변에 다른 노드가 끼어들지 않는 자리만
            dbg().tp(sx, sy); dbg().face(dir);
            const t = dbg().target();
            if (t && t.kind === 'node' && t.type === type) return { tx: n.tx, ty: n.ty, dir, hp: n.hp };
          }
        }
        return null;
      },
      /** kind('sea'|'pond') 물가에 서서 물을 바라본다 */
      shore(kind) {
        const m = G.world.map, p = G.state.player;
        let best = null, bd = 1e9;
        for (let ty = 1; ty < m.h - 1; ty++) for (let tx = 1; tx < m.w - 1; tx++) {
          if (!T.standable(tx, ty)) continue;
          for (const dir in D) {
            const wx = tx + D[dir][0], wy = ty + D[dir][1];
            if (G.world.waterKind(wx, wy) !== kind) continue;
            const d = Math.hypot(tx * 16 - p.x, ty * 16 - p.y);
            if (d < bd) { bd = d; best = { tx, ty, dir }; }
          }
        }
        if (!best) return null;
        dbg().tp(best.tx, best.ty); dbg().face(best.dir);
        return best;
      },
      /** 주변이 트인 풀밭 칸(가로 n칸이 연속으로 비어 있는 곳) */
      open(n) {
        const m = G.world.map, p = G.state.player, door = G.world.homeDoor();
        for (let w = n; w >= 3; w--) {
          let best = null, bd = 1e9, near = null, nd = 1e9;
          for (let ty = 2; ty < m.h - 2; ty++) for (let tx = 2; tx < m.w - w - 1; tx++) {
            let ok = true;
            if (Math.abs(ty - door.ty) <= 2 && door.tx >= tx - 2 && door.tx <= tx + w + 1) continue; // 문 앞은 가구를 못 놓는다
            for (let i = -1; i <= w && ok; i++) for (let j = -1; j <= 1 && ok; j++) if (!T.standable(tx + i, ty + j)) ok = false;
            if (!ok) continue;
            const d = Math.hypot(tx * 16 - p.x, ty * 16 - p.y);
            if (d > 60 && d < bd) { bd = d; best = { tx, ty, w }; }
            if (d < nd) { nd = d; near = { tx, ty, w }; }
          }
          if (best || near) return best || near; // 되도록 지금 자리에서 조금 떨어진 곳, 없으면 가장 가까운 곳
        }
        return null;
      },
      press(a) { G.input.press(a); },
      release(a) { G.input.release(a); },
      tap(a) { G.input.press(a); dbg().step(1 / 60); G.input.release(a); },
      hint() { const t = dbg().target(); return t ? t.text : null; },
      snap() {
        const s = G.state;
        return { inv: Object.assign({}, s.inv), stats: Object.assign({}, s.stats), day: s.time.day, min: s.time.minutes, energy: s.player.energy, hunger: s.player.hunger, map: s.player.map, aff: s.pet.affection, petted: s.pet.pettedToday, fishdex: JSON.parse(JSON.stringify(s.fishdex)) };
      },
    });
    G.bus.on('fish:caught', (e) => T.ev.push(e));
    G.bus.on('toast', (e) => T.toasts.push(e.text));
    G.bus.on('hint', (e) => T.hints.push(e ? e.text : null));
    G.bus.on('ui:confirm', (e) => T.confirms.push(e));
    T.sfx = [];
    G.bus.on('sfx', (e) => { T.sfx.push(e); if (T.sfx.length > 300) T.sfx.shift(); });
  });
}
await install();

/* 새 게임으로 초기화. 실제 UI가 있어도 확인창·페이드를 기다리지 않도록 테스트 동안은 바로 진행시킨다 */
async function fresh(opts) {
  await ev((o) => {
    try { localStorage.clear(); } catch (e) { /* 무시 */ }
    G.debug.start(Object.assign({ petKind: 'dog' }, o || {}));
    T.ev.length = 0; T.toasts.length = 0; T.hints.length = 0; T.confirms.length = 0;
    G.input.clear();
  }, opts);
  await page.waitForTimeout(120);
}
/* ui:confirm 이 뜨면 '예'를 고른 것으로 처리 */
async function answerYes() {
  const had = await ev(() => {
    const c = T.confirms.shift();
    if (!c) return false;
    // 실제 UI가 띄운 대화상자가 있으면 진짜 '예' 버튼을 누른다
    const btn = document.querySelector('.cf-yes');
    if (btn && btn.offsetParent !== null) { if (typeof btn._act === 'function') btn._act(); else btn.click(); return 'button'; }
    if (G.debug.ui && G.debug.ui.close) G.debug.ui.close();
    c.onYes();
    return true;
  });
  return had;
}
async function settle() {
  // 전환 연출(cut)·패널이 끝나 play로 돌아올 때까지
  const ok = await waitFor(() => G.mode === 'play', 9000);
  if (!ok) {
    await ev(() => { if (G.mode !== 'play') { G.input.press('cancel'); } });
    await page.waitForTimeout(200);
    await ev(() => { G.input.release('cancel'); if (G.mode === 'panel') G.setMode('play'); });
  }
  return ok;
}
const run = async (name, fn) => {
  if (only && !name.includes(only)) return;
  group = name;
  console.log('\n■ ' + name);
  try { await fn(); } catch (e) { check('예외 없이 끝남', false, String(e && e.message || e).slice(0, 300)); }
};

const hasWorld = await ev(() => !!(G.world && G.world.nodes && G.world.blocked));
console.log('page:', pageFile, '| world:', hasWorld, '| ui:', await ev(() => !!G.ui), '| sprites_chars:', await ev(() => G.sprites.has('p0_down')));
if (!hasWorld) { console.log('G.world 가 없어 검사를 진행할 수 없어요 (--stub 로 실행해 보세요)'); await browser.close(); process.exit(2); }

/* ───────── 1. 이동 ───────── */
await run('이동', async () => {
  await fresh();
  const spot = await ev(() => { const o = T.open(4); if (o) G.debug.game.tp(o.tx, o.ty); return o; });
  check('트인 자리 찾음', !!spot, spot);
  const a = await ev(() => ({ x: G.state.player.x, y: G.state.player.y }));
  await page.keyboard.down('KeyD'); await page.waitForTimeout(500); await page.keyboard.up('KeyD');
  const b = await ev(() => ({ x: G.state.player.x, y: G.state.player.y, dir: G.state.player.dir }));
  check('오른쪽 키로 x 증가(약 31px)', b.x - a.x > 18 && b.x - a.x < 45, +(b.x - a.x).toFixed(1));
  check('방향 = right', b.dir === 'right', b.dir);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(300); await page.keyboard.up('KeyW');
  const c = await ev(() => ({ y: G.state.player.y, dir: G.state.player.dir, moving: G.debug.game.info().player.moving }));
  check('위쪽 키로 y 감소', c.y < b.y - 8, +(c.y - b.y).toFixed(1));
  await page.waitForTimeout(100);
  check('키를 떼면 멈춤', !(await ev(() => G.debug.game.info().player.moving)));

  // 물에 막힘
  const sh = await ev(() => T.shore('sea'));
  check('바닷가 찾음', !!sh, sh);
  const key = { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS' }[sh.dir];
  await page.keyboard.down(key); await page.waitForTimeout(900); await page.keyboard.up(key);
  const w = await ev(() => { const p = G.state.player; return { water: G.world.isWater(Math.floor(p.x / 16), Math.floor((p.y - 5) / 16)), x: p.x, y: p.y }; });
  check('물속으로 못 들어감', !w.water, w);

  // 나무에 막힘
  const tr = await ev(() => T.near('tree_pine') || T.near('tree_broad'));
  check('나무 옆 자리 찾음', !!tr, tr);
  const key2 = { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS' }[tr.dir];
  await page.keyboard.down(key2); await page.waitForTimeout(700); await page.keyboard.up(key2);
  const t2 = await ev((t) => { const p = G.state.player; return { tx: Math.floor(p.x / 16), ty: Math.floor((p.y - 5) / 16), nx: t.tx, ny: t.ty }; }, tr);
  check('나무 칸으로 못 들어감', !(t2.tx === t2.nx && t2.ty === t2.ny), t2);
});

/* ───────── 2. 채집 ───────── */
await run('채집·벌목·채광', async () => {
  await fresh();
  const s0 = await ev(() => T.snap());
  const br = await ev(() => T.near('branch'));
  check('나뭇가지 옆에 섬', !!br, br);
  check('힌트 = 나뭇가지 줍기', (await ev(() => T.hint())) === '나뭇가지 줍기', await ev(() => T.hint()));
  await ev(() => { T.tap('act'); G.debug.game.step(0.5); });
  const s1 = await ev(() => T.snap());
  check('나뭇가지 +1', (s1.inv.branch | 0) === (s0.inv.branch | 0) + 1, [s0.inv.branch, s1.inv.branch]);
  check('stats.forage = 1', s1.stats.forage === 1, s1.stats.forage);
  check('그 자리 노드 사라짐', await ev((n) => !G.world.nodeAt(n.tx, n.ty), br));

  const bb = await ev(() => T.near('bush_berry'));
  if (bb) {
    check('힌트 = 산딸기 따기', (await ev(() => T.hint())) === '산딸기 따기');
    await ev(() => { T.tap('act'); G.debug.game.step(0.5); });
    const s = await ev(() => T.snap());
    check('산딸기 +2~3', s.inv.berry - s0.inv.berry >= 2 && s.inv.berry - s0.inv.berry <= 3, s.inv.berry - s0.inv.berry);
    check('딴 덤불은 빈 상태로 남고 다시 못 땀', await ev((n) => { const x = G.world.nodeAt(n.tx, n.ty); return !!x && x.empty === true && T.hint() !== '산딸기 따기'; }, bb));
  } else check('산딸기 덤불 있음', false);

  // 나무 베기 (도끼는 처음부터 있음)
  const tr = await ev(() => T.near('tree_pine'));
  check('소나무 옆에 섬', !!tr, tr);
  check('힌트 = 나무 베기', (await ev(() => T.hint())) === '나무 베기');
  const e0 = (await ev(() => T.snap())).energy;
  await ev(() => { T.press('act'); G.debug.game.step(3.2); T.release('act'); G.debug.game.step(0.3); });
  const s2 = await ev(() => T.snap());
  check('나무 +2~3', (s2.inv.wood | 0) >= 2 && (s2.inv.wood | 0) <= 3, s2.inv.wood);
  check('stats.chop = 1', s2.stats.chop === 1, s2.stats.chop);
  check('기력 4.8 소모(4타×1.2)', Math.abs(e0 - s2.energy - 4.8) < 0.3, +(e0 - s2.energy).toFixed(2));
  check('나무 노드 제거됨(누른 채로 옆 나무를 더 베지 않음)', await ev((n) => { const x = G.world.nodeAt(n.tx, n.ty); return !x || x.empty; }, tr));

  // 곡괭이 없이 바위
  const rk = await ev(() => T.near('rock'));
  check('바위 옆에 섬', !!rk, rk);
  check('힌트 = 곡괭이가 필요해요', (await ev(() => T.hint())) === '곡괭이가 필요해요', await ev(() => T.hint()));
  await ev(() => { T.toasts.length = 0; T.tap('act'); G.debug.game.step(0.6); });
  const s3 = await ev(() => T.snap());
  check('돌 안 늘어남 + 안내 토스트', (s3.inv.stone | 0) === (s2.inv.stone | 0) && (await ev(() => T.toasts.includes('곡괭이가 필요해요'))), await ev(() => T.toasts));
  check('바위 hp 그대로', await ev((n) => G.world.nodeAt(n.tx, n.ty).hp === n.hp, rk));
  // 곡괭이가 생기면 깬다
  await ev(() => { G.inv.add('pickaxe', 1, true); });
  check('곡괭이 있으면 힌트 = 바위 깨기', (await ev(() => T.hint())) === '바위 깨기');
  await ev(() => { T.press('act'); G.debug.game.step(3); T.release('act'); G.debug.game.step(0.2); });
  const s4 = await ev(() => T.snap());
  check('돌 +2~3, stats.mine = 1', (s4.inv.stone | 0) - (s3.inv.stone | 0) >= 2 && s4.stats.mine === 1, [(s4.inv.stone | 0) - (s3.inv.stone | 0), s4.stats.mine]);
});

/* ───────── 3. 낚시 ───────── */
await run('낚시', async () => {
  await fresh();
  const sh = await ev(() => T.shore('sea'));
  check('낚싯대 없으면 물가 힌트 없음', (await ev(() => T.hint())) === null, await ev(() => T.hint()));
  await ev(() => G.inv.add('rod', 1, true));
  check('낚싯대 있으면 힌트 = 낚시하기', (await ev(() => T.hint())) === '낚시하기', await ev(() => T.hint()));
  await ev(() => { T.tap('act'); });
  check('mode = fishing', (await ev(() => G.mode)) === 'fishing');
  await ev(() => G.debug.game.step(0.6));
  check('던진 뒤 기다림 단계', (await ev(() => G.debug.game.info().fishing.phase)) === 'wait');
  const w = await ev(() => G.debug.game.info().fishing.wait);
  check('기다림 2~6초', w >= 1.3 && w <= 6, +w.toFixed(2));
  const t0 = await ev(() => G.state.time.minutes);
  // 실제로 입질이 올 때까지 기다린다
  await ev(() => { const g = G.debug.game; for (let i = 0; i < 420 && g.info().fishing.phase === 'wait'; i++) g.step(1 / 60); });
  check('기다리면 입질이 옴', (await ev(() => G.debug.game.info().fishing.phase)) === 'bite');
  check('낚시 중에도 시간이 흐름', (await ev(() => G.state.time.minutes)) > t0);
  // 입질을 놓치면 벌칙 없이 다시 기다림
  await ev(() => G.debug.game.step(1.6));
  check('놓치면 다시 기다림', (await ev(() => G.debug.game.info().fishing.phase)) === 'wait' && (await ev(() => G.mode)) === 'fishing');
  // 다시 입질 → 챔질 → 줄다리기를 실제로 조작(표시가 초록 칸보다 낮으면 누르고, 높으면 뗀다)
  await ev(() => { G.debug.game.forceFish('mackerel'); G.debug.game.fishBite(); G.debug.game.step(0.05); });
  check('입질 단계', (await ev(() => G.debug.game.info().fishing.phase)) === 'bite');
  await ev(() => { T.tap('act'); });
  check('챔질 → 줄다리기 단계', (await ev(() => G.debug.game.info().fishing.phase)) === 'reel');
  const played = await ev(() => {
    const g = G.debug.game; let n = 0;
    while (g.info().fishing && g.info().fishing.phase === 'reel' && n < 60 * 20) {
      const f = g.info().fishing;
      if (f.pos < f.zc) G.input.press('act'); else G.input.release('act');
      g.step(1 / 60); n++;
    }
    G.input.release('act');
    return n / 60;
  });
  const s = await ev(() => T.snap());
  const e = await ev(() => T.ev[0]);
  check('줄다리기를 직접 조작해 성공(초)', !!e && played < 12, +played.toFixed(2));
  check('fish:caught 이벤트 {id,size,isNew,isBest}', !!e && e.id === 'mackerel' && e.size >= 20 && e.size <= 40 && e.isNew === true && e.isBest === false, e);
  check('fishdex 갱신', s.fishdex.mackerel && s.fishdex.mackerel.n === 1 && s.fishdex.mackerel.best === e.size, s.fishdex);
  check('인벤토리 고등어 1, stats.fish 1', s.inv.mackerel === 1 && s.stats.fish === 1, [s.inv.mackerel, s.stats.fish]);
  check('mode = play 복귀', (await ev(() => G.mode)) === 'play');

  // 두 번째: 같은 종 → isNew false, 최고 기록 판정
  await ev(() => { G.debug.game.step(0.2); T.tap('act'); G.debug.game.step(0.6); G.debug.game.forceFish('mackerel'); G.debug.game.fishBite(); G.debug.game.step(0.05); T.tap('act'); G.debug.game.fishWin(); G.debug.game.step(0.05); });
  const e2 = await ev(() => T.ev[1]);
  const s2 = await ev(() => T.snap());
  check('두 번째는 isNew=false, isBest는 크기 비교', !!e2 && e2.isNew === false && e2.isBest === (e2.size > e.size) && s2.fishdex.mackerel.n === 2 && s2.fishdex.mackerel.best === Math.max(e.size, e2.size), e2);

  // 가만히 두면(줄다리기 실패) 달아나도 계속 낚시
  await ev(() => { G.debug.game.step(0.2); T.tap('act'); G.debug.game.step(0.6); G.debug.game.fishBite(); G.debug.game.step(0.05); T.tap('act'); G.debug.game.step(9); });
  check('줄다리기 실패 → 벌칙 없이 다시 기다림', ['wait', 'bite'].includes(await ev(() => (G.debug.game.info().fishing || {}).phase)), await ev(() => G.debug.game.info().fishing));
  // 취소
  await ev(() => { T.tap('cancel'); G.debug.game.step(0.1); });
  check('cancel로 중단 → play', (await ev(() => G.mode)) === 'play' && (await ev(() => G.debug.game.info().fishing)) === null);

  // 연못 + 밤 물고기 추첨
  const pond = await ev(() => T.shore('pond'));
  check('연못가 찾음', !!pond, pond);
  const kinds = await ev(() => {
    const g = G.debug.game, got = {};
    g.setTime(22);
    for (let i = 0; i < 25; i++) {
      T.tap('act'); g.step(0.6); if (!g.info().fishing) break;
      g.fishBite(); g.step(0.05); T.tap('act'); g.fishWin(); g.step(0.05); g.step(0.2);
      G.state.player.energy = 100;
    }
    for (const e of T.ev.slice(2)) got[e.id] = (got[e.id] || 0) + 1;
    return got;
  });
  const ids = Object.keys(kinds);
  // 2차 확장으로 뱀장어(밤 연못)가 늘었다. 낮 물고기(은어·송어)는 안 나와야 한다
  check('연못·밤에는 연못 물고기만(은어·송어 제외)', ids.length > 0 && ids.every((id) => ['crucian', 'carp', 'catfish', 'goldcarp', 'eel'].includes(id)), kinds);
});

/* ───────── 4. 사냥 ───────── */
await run('활 사냥·게 잡기', async () => {
  await fresh();
  const spot = await ev(() => { const o = T.open(6); G.debug.game.tp(o.tx, o.ty); G.debug.game.face('right'); G.debug.game.noSpawn(true); G.debug.game.clearAnimals(); return o; });
  // 활이 없으면 안내만
  await ev(() => { T.toasts.length = 0; G.debug.game.spawnAnimal('rabbit', G.state.player.x + 70, G.state.player.y); T.tap('tool'); G.debug.game.step(0.5); });
  check('활 없으면 화살 안 나감', (await ev(() => (G.state.stats.hunt | 0))) === 0 && (await ev(() => T.toasts.length)) === 1, await ev(() => T.toasts));
  await ev(() => { G.inv.add('bow', 1, true); });
  const s0 = await ev(() => T.snap());
  await ev(() => { T.tap('tool'); G.debug.game.step(0.9); });
  const s1 = await ev(() => T.snap());
  check('토끼 사냥 → stats.hunt 1', s1.stats.hunt === 1, s1.stats.hunt);
  check('생고기 드롭', (s1.inv.meat_raw | 0) === (s0.inv.meat_raw | 0) + 1, s1.inv.meat_raw);
  check('동물 사라짐', (await ev(() => G.debug.game.info().animals.length)) === 0);
  // 살짝 비껴 있어도 자동 조준
  await ev(() => { G.debug.game.spawnAnimal('pheasant', G.state.player.x + 70, G.state.player.y - 18); G.debug.game.step(0.7); T.tap('tool'); G.debug.game.step(0.9); });
  const s2 = await ev(() => T.snap());
  check('비껴 선 꿩도 자동 조준으로 맞음(깃털 2~3)', s2.stats.hunt === 2 && (s2.inv.feather | 0) >= 2, [s2.stats.hunt, s2.inv.feather]);
  // 멧돼지는 3대
  const shots = await ev(() => {
    const g = G.debug.game; let n = 0;
    g.spawnAnimal('boar', G.state.player.x + 50, G.state.player.y);
    for (let i = 0; i < 12 && g.info().animals.some((a) => a.kind === 'boar'); i++) {
      // 달아나는 쪽을 바라보고 쏜다
      const a = g.info().animals.find((a) => a.kind === 'boar'), p = G.state.player;
      const dx = a.x - p.x, dy = a.y - p.y;
      if (Math.hypot(dx, dy) > 100) g.tpx(a.x - 50, a.y);
      g.face(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down'));
      T.tap('tool'); n++; g.step(0.75);
    }
    return n;
  });
  const s3 = await ev(() => T.snap());
  check('멧돼지는 3대 이상 맞혀야 잡힘', s3.stats.hunt === 3 && shots >= 3, { shots, hunt: s3.stats.hunt, hide: s3.inv.hide });
  check('재장전 0.6초: 연타해도 화살 1발', await ev(() => { const g = G.debug.game; g.clearAnimals(); T.tap('tool'); g.step(0.15); T.tap('tool'); g.step(0.1); return g.info().arrows; }) === 1);

  // 동물은 다가가면 달아난다
  const flee = await ev(() => {
    const g = G.debug.game; g.clearAnimals(); g.step(1);
    const p = G.state.player;
    g.spawnAnimal('rabbit', p.x + 30, p.y);
    g.step(0.5);
    const a = g.info().animals[0];
    return { state: a.state, dist: Math.hypot(a.x - p.x, a.y - p.y) };
  });
  check('가까이 가면 도망', flee.state === 'flee' && flee.dist > 34, flee);

  // 게 맨손 포획
  const crab = await ev(() => {
    const g = G.debug.game; g.clearAnimals();
    const sh = T.shore('sea'); // 모래사장
    const p = G.state.player;
    const back = { left: [1, 0], right: [-1, 0], up: [0, 1], down: [0, -1] }[sh.dir];
    // 게를 바로 앞(뒤돌아선 방향)에 놓는다
    g.face({ left: 'right', right: 'left', up: 'down', down: 'up' }[sh.dir]);
    g.spawnAnimal('crab', p.x + back[0] * 13, p.y + back[1] * 13 + 1);
    const hint = T.hint();
    T.tap('act'); g.step(0.5);
    g.noSpawn(false);
    return { hint, crab: G.state.inv.crab | 0, left: g.info().animals.length };
  });
  check('게 잡기 힌트·포획', crab.hint === '게 잡기' && crab.crab === 1 && crab.left === 0, crab);
});

/* ───────── 5. 반려동물 ───────── */
await run('반려동물', async () => {
  await fresh();
  const spot = await ev(() => { const o = T.open(8); G.debug.game.tp(o.tx, o.ty); G.debug.game.step(0.2); return o; });
  // 따라오기: 오른쪽으로 걸어간다
  const follow = await ev(() => {
    const g = G.debug.game;
    const p0 = g.info().pet;
    G.input.setStick(1, 0); g.step(1.6); G.input.setStick(0, 0);
    const mid = g.info();
    g.step(1.5);
    const end = g.info();
    return { petMoved: end.pet.x - p0.x, playerMoved: mid.player.x - p0.x, dist: Math.hypot(end.pet.x - end.player.x, end.pet.y - end.player.y), state: end.pet.state };
  });
  check('주인을 따라옴(2칸 이내)', follow.petMoved > 40 && follow.dist < 34, follow);
  check('주인이 멈추면 앉음', follow.state === 'sit', follow.state);
  // 10칸 넘게 벌어지면 순간이동
  const tele = await ev(() => {
    const g = G.debug.game; const p = G.state.player;
    const pet = G.game.pet; pet.x = p.x - 200; pet.y = p.y;
    g.step(0.1);
    const i = g.info();
    return Math.hypot(i.pet.x - i.player.x, i.pet.y - i.player.y);
  });
  check('10칸 넘게 벌어지면 곁으로 순간이동', tele < 40, +tele.toFixed(1));

  // 쓰다듬기
  const pat = await ev(() => {
    const g = G.debug.game; const p = G.state.player;
    g.face('right');
    const pet = G.game.pet; pet.x = p.x + 12; pet.y = p.y; pet.state = 'sit';
    const hint = T.hint();
    const a0 = G.state.pet.affection;
    const out = [];
    for (let i = 0; i < 7; i++) { T.tap('act'); g.step(0.8); out.push(G.state.pet.affection - a0); }
    return { hint, out, petted: G.state.pet.pettedToday, stat: G.state.stats.petpet };
  });
  check('힌트 = 쓰다듬기', pat.hint === '쓰다듬기', pat.hint);
  check('친밀도 +2씩, 하루 5번까지만', JSON.stringify(pat.out) === JSON.stringify([2, 4, 6, 8, 10, 10, 10]) && pat.petted === 5, pat.out);
  check('stats.petpet 은 7', pat.stat === 7, pat.stat);

  // 반려동물이 앞에 끼어 있으면 쓰다듬기, 옆으로 비켜 있으면 앞의 대상이 우선
  const prio = await ev(() => {
    const g = G.debug.game; const save = { x: G.state.player.x, y: G.state.player.y };
    const n = T.near('branch');
    const D = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[n.dir];
    const p = G.state.player; const pet = G.game.pet;
    pet.x = p.x + D[0] * 11; pet.y = p.y + D[1] * 11; g.step(1 / 60);
    const between = T.hint();
    pet.x = p.x + D[1] * 14 + D[0] * 2; pet.y = p.y + D[0] * 14 + D[1] * 2; g.step(1 / 60);
    const beside = T.hint();
    g.tpx(save.x, save.y); g.step(0.5);
    return { between, beside };
  });
  check('사이에 끼면 쓰다듬기, 옆에 있으면 나뭇가지 줍기', prio.between === '쓰다듬기' && prio.beside === '나뭇가지 줍기', prio);

  // 선물: 물고 오는 과정 → 쓰다듬으면 받음
  const gift = await ev(() => {
    const g = G.debug.game;
    const inv0 = Object.assign({}, G.state.inv);
    g.petFetch();
    const st0 = g.info().pet.state;
    let n = 0;
    while (g.info().pet.state === 'fetch' && n++ < 600) g.step(1 / 60);
    const i = g.info();
    const d = Math.hypot(i.pet.x - i.player.x, i.pet.y - i.player.y);
    const giftId = i.pet.gift;
    // 받기
    const p = G.state.player; const pet = G.game.pet; pet.x = p.x + 12; pet.y = p.y; g.face('right'); g.step(1.2);
    const hint = T.hint();
    T.tap('act'); g.step(0.8);
    return { st0, sec: n / 60, d, giftId, hint, got: (G.state.inv[giftId] | 0) - (inv0[giftId] | 0), after: g.info().pet.gift, stat: G.state.stats.petgift };
  });
  check('선물을 찾으러 갔다가 물고 돌아옴', gift.st0 === 'fetch' && !!gift.giftId && gift.d < 44 && gift.sec < 9, gift);
  check('강아지 선물 목록 안의 아이템', ['branch', 'stone', 'shell', 'mushroom', 'iron'].includes(gift.giftId), gift.giftId);
  check('힌트 = 선물 받기 → 쓰다듬으면 인벤토리로', gift.hint === '선물 받기' && gift.got === 1 && gift.after === null, gift);

  // 선물 타이머가 실제로 돈다(90~150초)
  const timer = await ev(() => { const g = G.debug.game; const t0 = g.info().pet.giftT; g.step(2); return { t0, d: t0 - g.info().pet.giftT }; });
  check('선물 타이머 90~150초 범위에서 흐름', timer.t0 >= 55 && timer.t0 <= 150 && Math.abs(timer.d - 2) < 0.2, timer);

  // 다음 날이 되면 쓰다듬기 횟수 초기화
  await ev(() => { G.time.nextDay(420); });
  check('다음 날 pettedToday = 0', (await ev(() => G.state.pet.pettedToday)) === 0);
  // 고양이
  await fresh({ petKind: 'cat', petVariant: 1 });
  check('고양이로도 시작됨', (await ev(() => G.state.pet.kind)) === 'cat' && (await ev(() => !!G.game.pet)));
});

/* ───────── 5b. 사냥감 물어 오기·기척 알림·pet:nudge ───────── */
await run('물어 오기·기척 알림', async () => {
  await fresh();
  await ev(() => { const g = G.debug.game; const o = T.open(6); g.tp(o.tx, o.ty); g.face('right'); g.noSpawn(true); g.clearAnimals(); G.inv.add('bow', 1, true); g.step(0.5); });

  // pet:nudge — 월드가 반려동물을 밀어내면 런타임 좌표도 따라간다
  const nudge = await ev(() => {
    const g = G.debug.game, p = G.state.player;
    const to = { x: p.x - 22, y: p.y + 6 };
    G.state.pet.x = to.x; G.state.pet.y = to.y; // 월드가 상태를 먼저 고치고 이벤트를 보낸다
    G.bus.emit('pet:nudge', to);
    const now = g.info().pet;
    g.step(1 / 60);
    return { to, x: now.x, y: now.y, sx: G.state.pet.x, sy: G.state.pet.y };
  });
  check('pet:nudge → 런타임 반려동물 좌표 이동(되돌아가지 않음)', nudge.x === nudge.to.x && nudge.y === nudge.to.y && nudge.sx === nudge.to.x && nudge.sy === nudge.to.y, nudge);

  // 친밀도 0단계: 기존대로 즉시 지급
  const lv0 = await ev(() => {
    const g = G.debug.game, p = G.state.player;
    g.face('right'); g.spawnAnimal('rabbit', p.x + 70, p.y);
    const m0 = G.state.inv.meat_raw | 0;
    T.tap('tool');
    let n = 0; while ((G.state.stats.hunt | 0) < 1 && n++ < 90) g.step(1 / 60);
    return { got: (G.state.inv.meat_raw | 0) - m0, ret: g.info().pet.ret, hunt: G.state.stats.hunt };
  });
  check('친밀도 0단계: 잡는 즉시 지급(물어 오기 없음)', lv0.hunt === 1 && lv0.got === 1 && lv0.ret === null, lv0);

  // 친밀도 1단계: 달려가 물고 돌아와 건넨다
  const fetch1 = await ev(() => {
    const g = G.debug.game, p = G.state.player;
    G.state.pet.affection = 25; g.step(0.8);
    g.face('right'); g.spawnAnimal('pheasant', p.x + 72, p.y); // 깃털 2~3 + 생고기 1
    const inv0 = { m: G.state.inv.meat_raw | 0, f: G.state.inv.feather | 0 };
    T.tap('tool');
    let n = 0; while ((G.state.stats.hunt | 0) < 2 && n++ < 90) g.step(1 / 60);
    const at = g.info().pet;
    const mid = { m: (G.state.inv.meat_raw | 0) - inv0.m, f: (G.state.inv.feather | 0) - inv0.f };
    let far = 0, t = 0, carried = false;
    while (g.info().pet.ret && t < 8) {
      g.step(1 / 60); t += 1 / 60;
      const i = g.info();
      far = Math.max(far, Math.hypot(i.pet.x - i.player.x, i.pet.y - i.player.y));
      if (i.pet.ret && i.pet.ret.phase === 2) carried = true;
    }
    const end = g.info();
    return { hunt: G.state.stats.hunt, state: at.state, items: at.ret && at.ret.items, mid, t, far, carried,
      got: { m: (G.state.inv.meat_raw | 0) - inv0.m, f: (G.state.inv.feather | 0) - inv0.f },
      petfetch: G.state.stats.petfetch | 0, happy: end.pet.happy, pstate: end.pet.state,
      hearts: T.sfx.filter((e) => e.name === 'bark').length };
  });
  check('잡는 순간에는 지급하지 않고 반려동물이 물어 오기 시작', fetch1.hunt === 2 && fetch1.state === 'retrieve' && fetch1.mid.m === 0 && fetch1.mid.f === 0 && Array.isArray(fetch1.items) && fetch1.items.length >= 2, fetch1);
  check('잡은 자리까지 달려갔다가(40px↑) 물고 돌아옴, 6초 이내', fetch1.far > 40 && fetch1.carried && fetch1.t < 6, { far: +fetch1.far.toFixed(1), t: +fetch1.t.toFixed(2) });
  check('도착하면 자동 지급 + happy + stats.petfetch', fetch1.got.m === 1 && fetch1.got.f >= 2 && fetch1.petfetch === 1 && fetch1.happy === true && fetch1.pstate === 'follow', fetch1);

  // 못 돌아오면 6초 뒤 그냥 지급 (아이템 유실 없음)
  const late = await ev(() => {
    const g = G.debug.game, p = G.state.player;
    g.step(1.5); g.face('right'); g.spawnAnimal('rabbit', p.x + 70, p.y);
    const m0 = G.state.inv.meat_raw | 0;
    T.tap('tool');
    let n = 0; while ((G.state.stats.hunt | 0) < 3 && n++ < 90) g.step(1 / 60);
    const started = !!g.info().pet.ret;
    let t = 0;
    while (g.info().pet.ret && t < 9) { const pet = G.game.pet; pet.x = p.x - 60; pet.y = p.y; g.step(1 / 60); t += 1 / 60; } // 계속 붙잡아 둔다
    return { started, t, got: (G.state.inv.meat_raw | 0) - m0, petfetch: G.state.stats.petfetch | 0, state: g.info().pet.state };
  });
  check('6초 안에 못 돌아오면 즉시 지급(유실 없음, petfetch는 안 오름)', late.started && late.t > 5.5 && late.t < 6.6 && late.got === 1 && late.petfetch === 1 && late.state !== 'retrieve', late);

  // 물어 오는 중에 저장하면 저장본에 아이템이 들어 있다
  const saved = await ev(() => {
    const g = G.debug.game, p = G.state.player;
    g.tp(Math.floor(p.x / 16), Math.floor((p.y - 5) / 16)); g.step(1.5); g.face('right'); g.spawnAnimal('rabbit', p.x + 70, p.y);
    const m0 = G.state.inv.meat_raw | 0;
    T.tap('tool');
    let n = 0; while ((G.state.stats.hunt | 0) < 4 && n++ < 90) g.step(1 / 60);
    const started = !!g.info().pet.ret;
    G.save();
    const r = G.readSave();
    return { started, saved: (r.inv.meat_raw | 0) - m0, now: (G.state.inv.meat_raw | 0) - m0, ret: g.info().pet.ret };
  });
  check('물어 오는 중 저장 → 저장본에도 포함(유실 없음)', saved.started && saved.saved === 1 && saved.now === 1 && saved.ret === null, saved);

  // 잠든 반려동물·선물 운반 중이면 즉시 지급
  const busy = await ev(() => {
    const g = G.debug.game, p = G.state.player, out = {};
    for (const mode of ['sleep', 'gift']) {
      g.step(1.5); g.face('right');
      const pet = G.game.pet;
      g.setTime(mode === 'sleep' ? 22 : 10); // 밤이어야 계속 잔다
      if (mode === 'sleep') pet.state = 'sleep'; else { pet.state = 'sit'; pet.gift = 'branch'; }
      g.spawnAnimal('rabbit', p.x + 70, p.y);
      const m0 = G.state.inv.meat_raw | 0, h0 = G.state.stats.hunt | 0;
      T.tap('tool');
      let n = 0; while ((G.state.stats.hunt | 0) === h0 && n++ < 90) g.step(1 / 60);
      out[mode] = { got: (G.state.inv.meat_raw | 0) - m0, ret: g.info().pet.ret, state: g.info().pet.state };
      pet.gift = null; pet.state = 'follow'; g.setTime(10);
    }
    return out;
  });
  check('잠든 반려동물 / 선물 운반 중 → 즉시 지급', busy.sleep.got === 1 && busy.sleep.ret === null && busy.sleep.state === 'sleep' && busy.gift.got === 1 && busy.gift.ret === null, busy);

  // 물어 오는 중 집에 들어가면 바로 받는다
  const door = await ev(() => {
    const g = G.debug.game;
    const d = G.world.homeDoor(); g.tp(d.tx, d.ty + 1); g.step(1.5); g.face('down');
    const p = G.state.player;
    g.spawnAnimal('rabbit', p.x, p.y + 60);
    const m0 = G.state.inv.meat_raw | 0, h0 = G.state.stats.hunt | 0;
    T.tap('tool');
    let n = 0; while ((G.state.stats.hunt | 0) === h0 && n++ < 90) g.step(1 / 60);
    const started = !!g.info().pet.ret;
    g.tp(d.tx, d.ty); g.face('up', false); T.tap('act');
    return { started, m0 };
  });
  await waitFor(() => G.world.cur === 'home', 5000); await settle();
  const door2 = await ev((m0) => ({ got: (G.state.inv.meat_raw | 0) - m0, ret: G.debug.game.info().pet.ret, state: G.debug.game.info().pet.state }), door.m0);
  check('물어 오는 중 집에 들어가도 유실 없음', door.started && door2.got >= 1 && door2.ret === null && door2.state !== 'retrieve', { door, door2 });
  await ev(() => { const e = G.world.homeExit(); G.debug.game.tp(e.tx, e.ty - 1); G.debug.game.face('down'); T.tap('act'); });
  await waitFor(() => G.world.cur === 'island', 5000); await settle();

  // ── 기척 알림(강아지)
  const alert = await ev(() => {
    const g = G.debug.game, out = {};
    const o = T.open(6); g.tp(o.tx, o.ty); g.clearAnimals(); g.step(1.5);
    const p = G.state.player, pet = G.game.pet;
    const bark = () => T.sfx.filter((e) => e.name === 'bark');
    pet.alertCd = 0; T.sfx.length = 0;
    // 범위 밖(9칸 = 144px)에서는 조용
    g.spawnAnimal('pheasant', pet.x + 200, pet.y - 20);
    g.step(0.5);
    out.far = g.info().pet.alert;
    // 범위 안으로 들어오면 그쪽을 보며 느낌표 + 작게 짖음
    const a = G.game.animals[0]; a.x = pet.x + 110; a.y = pet.y - 10; a.state = 'idle'; a.t = 99;
    g.step(0.1);
    const i1 = g.info().pet;
    out.near = { alert: i1.alert, dir: i1.dir, barks: bark().length, vol: bark()[0] && bark()[0].vol };
    g.step(1.3);
    out.after = g.info().pet.alert; // 1.2초 뒤 사라짐
    // 쿨다운 25초: 다른 동물이 들어와도 조용
    g.spawnAnimal('rabbit', pet.x - 200, pet.y); const b = G.game.animals[1]; g.step(0.1); b.x = pet.x - 100; b.state = 'idle'; b.t = 99; g.step(0.2);
    out.cooldown = { alert: g.info().pet.alert, cd: pet.alertCd };
    // 쿨다운이 끝나면 다시 알림. 왼쪽이니 왼쪽을 본다
    pet.alertCd = 0; b.x = pet.x - 200; g.step(0.1); b.x = pet.x - 100; g.step(0.1);
    out.again = { alert: g.info().pet.alert, dir: g.info().pet.dir };
    g.step(1.4);
    // 게(맨손 포획)는 알리지 않음
    pet.alertCd = 0; g.spawnAnimal('crab', pet.x + 200, pet.y); const c = G.game.animals[2]; g.step(0.1); c.x = pet.x + 90; c.state = 'idle'; c.t = 99; g.step(0.2);
    out.crab = g.info().pet.alert;
    // 친밀도 0단계면 알리지 않음
    G.state.pet.affection = 0; pet.alertCd = 0; a.x = pet.x + 300; g.step(0.1); a.x = pet.x + 100; g.step(0.2);
    out.lv0 = g.info().pet.alert;
    G.state.pet.affection = 25;
    return out;
  });
  check('범위(9칸) 밖 동물에는 조용', alert.far === null, alert.far);
  check('새로 들어오면 그쪽을 보고 느낌표 + bark(작게)', alert.near.alert === 'bang' && alert.near.dir === 'right' && alert.near.barks === 1 && alert.near.vol > 0 && alert.near.vol < 1, alert.near);
  check('느낌표는 1.2초 뒤 사라짐', alert.after === null, alert.after);
  check('25초 쿨다운 동안은 다시 알리지 않음', alert.cooldown.alert === null && alert.cooldown.cd > 20 && alert.cooldown.cd <= 25, alert.cooldown);
  check('쿨다운 뒤에는 다시 알림(왼쪽 동물 → 왼쪽을 봄)', alert.again.alert === 'bang' && alert.again.dir === 'left', alert.again);
  check('게(맨손 포획)·친밀도 0단계는 알리지 않음', alert.crab === null && alert.lv0 === null, { crab: alert.crab, lv0: alert.lv0 });

  // 앉아 있을 때는 알리지 않음
  const sitA = await ev(() => {
    const g = G.debug.game, p = G.state.player, pet = G.game.pet;
    g.clearAnimals(); g.step(1.5);
    const bx = Math.floor(p.x / 16), by = Math.floor((p.y - 5) / 16);
    const seat = G.world.place('log_seat', bx + 1, by);
    g.face('right'); T.tap('act'); g.step(0.5);
    const sitting = g.info().player.sit;
    pet.alertCd = 0;
    g.spawnAnimal('rabbit', pet.x + 200, pet.y - 30); const a = G.game.animals[0]; g.step(0.1); a.x = pet.x + 110; a.state = 'idle'; a.t = 99; g.step(0.3);
    const r = { seat: !!seat, sitting, alert: g.info().pet.alert };
    G.input.setStick(-1, 0); g.step(0.4); G.input.setStick(0, 0);
    return r;
  });
  check('주인이 앉아 있으면 알리지 않음', sitA.seat && sitA.sitting && sitA.alert === null, sitA);

  // ── 고양이: 물어 오기(조금 느긋하게) + 물가에서 갸웃
  await fresh({ petKind: 'cat', petVariant: 0 });
  const cat = await ev(() => {
    const g = G.debug.game, out = {};
    const o = T.open(6); g.tp(o.tx, o.ty); g.face('right'); g.noSpawn(true); g.clearAnimals(); G.inv.add('bow', 1, true);
    G.state.pet.affection = 25; g.step(1.5);
    const p = G.state.player, pet = G.game.pet;
    // 고양이는 동물 기척에 느낌표를 띄우지 않는다
    pet.alertCd = 0; g.spawnAnimal('pheasant', pet.x + 200, pet.y); const a = G.game.animals[0]; g.step(0.1); a.x = p.x + 72; a.y = p.y; a.state = 'idle'; a.t = 99; g.step(0.2);
    out.bang = g.info().pet.alert;
    const f0 = G.state.inv.feather | 0;
    g.face('right'); T.tap('tool');
    let n = 0; while (!(G.state.stats.hunt | 0) && n++ < 90) g.step(1 / 60);
    out.started = !!g.info().pet.ret; out.mid = (G.state.inv.feather | 0) - f0;
    let t = 0; while (g.info().pet.ret && t < 8) { g.step(1 / 60); t += 1 / 60; }
    out.t = t; out.got = (G.state.inv.feather | 0) - f0; out.petfetch = G.state.stats.petfetch | 0;
    return out;
  });
  check('고양이도 물어 옴(6초 이내, 강아지보다 느긋)', cat.started && cat.mid === 0 && cat.got >= 2 && cat.petfetch === 1 && cat.t < 6, cat);
  check('고양이는 동물 기척 느낌표 없음', cat.bang === null, cat.bang);
  const water = await ev(() => {
    const g = G.debug.game, pet = G.game.pet, out = {};
    g.clearAnimals();
    // 물에서 먼 곳: 갸웃하지 않음
    pet.waterCd = 0; g.step(6);
    out.inland = { alert: g.info().pet.alert, wd: G.world.waterDist(pet.x, pet.y) };
    // 물가
    const sh = g.goShore('sea'); pet.waterCd = 99; g.step(1.2);
    pet.alert = null; pet.waterCd = 0;
    let t = 0, seen = null, dir = null;
    while (t < 30 && !seen) { g.step(0.1); t += 0.1; seen = g.info().pet.alert; dir = g.info().pet.dir; }
    out.shore = { seen, t, dir, sh: sh.dir, cd: pet.waterCd, wd: G.world.waterDist(pet.x, pet.y) };
    return out;
  });
  check('고양이: 물에서 멀면 조용(이 자리 물까지 거리)', water.inland.alert === null || water.inland.wd <= 64, water.inland);
  check('고양이: 물가 4칸 안에서 물 쪽을 보며 물음표, 40초 쿨다운', water.shore.seen === 'question' && water.shore.cd > 35 && water.shore.cd <= 40, water.shore);
});

/* ───────── 6. 집 드나들기·잠 ───────── */
await run('집·잠자기', async () => {
  await fresh();
  const door = await ev(() => { const d = G.world.homeDoor(); G.debug.game.tp(d.tx, d.ty); G.debug.game.face('up'); return d; });
  check('문 앞 힌트 = 들어가기', (await ev(() => T.hint())) === '들어가기', await ev(() => T.hint()));
  await ev(() => { T.tap('act'); });
  await waitFor(() => G.world.cur === 'home', 5000); await settle();
  const inH = await ev(() => { const i = G.debug.game.info(); const e = G.world.homeExit(); return { map: G.state.player.map, cur: G.world.cur, px: i.player.x, py: i.player.y, ex: e.tx * 16 + 8, ey: e.ty * 16, petd: Math.hypot(i.pet.x - i.player.x, i.pet.y - i.player.y), blocked: G.world.blocked(i.player.x, i.player.y - 5, 5) }; });
  check('집 안으로 이동(state.player.map = home)', inH.map === 'home' && inH.cur === 'home', inH);
  check('출구 매트 바로 위에 섬, 막힌 칸 아님', Math.abs(inH.px - inH.ex) < 10 && inH.py < inH.ey + 2 && inH.py > inH.ey - 20 && !inH.blocked, inH);
  check('반려동물도 함께 들어옴', inH.petd < 30, +inH.petd.toFixed(1));
  const petIn = await ev(() => { const i = G.debug.game.info(); return { dx: Math.abs(i.pet.x - i.player.x), dy: i.pet.y - i.player.y, blocked: G.world.blocked(i.pet.x, i.pet.y - 4, 4), sx: G.state.pet.x === i.pet.x }; });
  check('들어온 직후 반려동물은 옆으로 16px 이상 떨어진 빈 곳(겹쳐 그려지지 않음)', petIn.dx >= 16 && !petIn.blocked && petIn.sx, petIn);

  // 낮잠 (아침 8시)
  const bed = await ev(() => {
    const b = G.state.placed.home.find((o) => G.FURN[o.id].kind === 'bed');
    const g = G.debug.game;
    // 침낭 위에 선다
    g.tpx(b.tx * 16 + 8, b.ty * 16 + 20);
    return { b, hint: T.hint() };
  });
  check('침낭 힌트(아침) = 낮잠 자기', bed.hint === '낮잠 자기', bed);
  await ev(() => { G.state.player.energy = 30; });
  // 섬에 켜진 모닥불과 훈제 중인 훈제소가 있다 치고(SPEC 11: 낮잠 동안 불은 1/4 속도, 훈제는 그대로 진행)
  await ev(() => {
    const isl = G.state.placed.island;
    window.NAPF = { id: 'campfire', tx: 2, ty: 2, fuel: 400 };
    window.NAPS = { id: 'smokehouse', tx: 4, ty: 2, slots: [{ in: 'meat_raw', out: 'meat_raw', left: 150, total: 180 }] };
    isl.push(NAPF, NAPS);
  });
  const n0 = await ev(() => T.snap());
  await ev(() => { T.tap('act'); });
  await page.waitForTimeout(150);
  if (await ev(() => !!G.ui)) check('낮 침낭 안내에 "저녁 6시부터 잘 수 있어요"', await ev(() => !!T.confirms[0] && T.confirms[0].text.includes('아직 잘 시간이 아니에요') && T.confirms[0].text.includes('저녁 6시부터 잘 수 있어요')), await ev(() => T.confirms[0] && T.confirms[0].text));
  if (await ev(() => !!G.ui)) check('확인창 요청(ui:confirm)', (await ev(() => T.confirms.length)) === 1, await ev(() => T.confirms.map((c) => c.text)));
  else console.log('  (UI 없음: 확인창 없이 바로 진행)');
  await answerYes();
  await waitFor((m) => G.state.time.minutes >= m + 119, 6000, n0.min); await settle();
  const n1 = await ev(() => T.snap());
  check('낮잠: 2시간 경과, 기력 +40, 날짜 그대로', Math.abs(n1.min - n0.min - 120) < 3 && Math.abs(n1.energy - 70) < 1 && n1.day === n0.day, { min: [n0.min, n1.min], energy: n1.energy });
  const napFx = await ev(() => {
    const isl = G.state.placed.island;
    const r = { fuel: NAPF.fuel, left: NAPS.slots[0].left };
    for (const o of [NAPF, NAPS]) { const i = isl.indexOf(o); if (i >= 0) isl.splice(i, 1); }
    return r;
  });
  check('낮잠 동안 불은 1/4 속도로 탐(400 → 약 370, G.time.nap)', napFx.fuel <= 371 && napFx.fuel >= 352, napFx);
  check('낮잠 동안 훈제는 2시간만큼 진행(150 → 약 30)', napFx.left <= 30.5 && napFx.left >= 12, napFx);

  // 밤에 잠자기
  await ev(() => { G.debug.game.setTime(21); G.state.player.energy = 40; });
  check('침낭 힌트(밤) = 잠자기', (await ev(() => T.hint())) === '잠자기', await ev(() => T.hint()));
  await ev(() => { T.confirms.length = 0; T.tap('act'); });
  await page.waitForTimeout(150);
  await answerYes();
  await waitFor(() => G.state.time.day === 2, 6000); await settle();
  const s = await ev(() => T.snap());
  const saved = await ev(() => { const r = G.readSave(); return r ? { day: r.time.day, energy: r.player.energy, map: r.player.map } : null; });
  check('잠자기: day 2, 오전 7시, 기력 100', s.day === 2 && Math.abs(s.min - 420) < 3 && s.energy === 100, { day: s.day, min: s.min, energy: s.energy });
  check('stats.sleep = 1', s.stats.sleep === 1, s.stats.sleep);
  check('저장됨(day 2, map home)', !!saved && saved.day === 2 && saved.energy === 100 && saved.map === 'home', saved);

  // 나가기
  const ex = await ev(() => { const e = G.world.homeExit(); G.debug.game.tp(e.tx, e.ty - 1); G.debug.game.face('down'); return T.hint(); });
  check('출구 앞 힌트 = 나가기', ex === '나가기', ex);
  await ev(() => { T.tap('act'); });
  await waitFor(() => G.world.cur === 'island', 5000); await settle();
  const out = await ev(() => { const i = G.debug.game.info(); const d = G.world.homeDoor(); return { map: G.state.player.map, dx: i.player.x - (d.tx * 16 + 8), dy: i.player.y - d.ty * 16, petd: Math.hypot(i.pet.x - i.player.x, i.pet.y - i.player.y), blocked: G.world.blocked(i.player.x, i.player.y - 5, 5), dir: i.player.dir }; });
  check('섬으로 나옴, 문 앞 타일에 섬', out.map === 'island' && Math.abs(out.dx) < 9 && out.dy >= 0 && out.dy <= 16 && !out.blocked, out);
  check('반려동물도 함께 나옴', out.petd < 30, +out.petd.toFixed(1));
  const petOut = await ev(() => { const i = G.debug.game.info(); return { dx: Math.abs(i.pet.x - i.player.x), blocked: G.world.blocked(i.pet.x, i.pet.y - 4, 4) }; });
  check('나온 직후에도 옆으로 16px 이상 떨어진 빈 곳', petOut.dx >= 16 && !petOut.blocked, petOut);

  // 문을 향해 계속 걸으면 자동으로 들어감
  await ev(() => { const d = G.world.homeDoor(); G.debug.game.tp(d.tx, d.ty); });
  await page.keyboard.down('KeyW');
  const auto = await waitFor(() => G.world.cur === 'home', 4000);
  await page.keyboard.up('KeyW');
  await settle();
  check('문 쪽으로 밀면 자동으로 들어감', auto);
  // 저장 → 이어하기: 집 안에서 다시 시작
  const cont = await ev(() => { G.save(); G.continue(); const i = G.debug.game.info(); return { map: i.map, blocked: G.world.blocked(i.player.x, i.player.y - 5, 5) }; });
  check('집 안에서 저장 후 이어하기 → 집 안, 안 낌', cont.map === 'home' && !cont.blocked, cont);
});

/* ───────── 7. 기절·새벽 ───────── */
await run('기절·새벽 곯아떨어짐', async () => {
  await fresh();
  await ev(() => { G.state.inv.wood = 7; G.state.player.energy = 0.3; G.state.player.hunger = 0; });
  await ev(() => G.debug.game.step(3)); // 배고픔 0 → 기력이 서서히 줄어 0
  await waitFor(() => G.state.time.day === 2, 7000); await settle();
  const s = await ev(() => T.snap());
  const pos = await ev(() => { const i = G.debug.game.info(); const b = G.state.placed.home.find((o) => G.FURN[o.id].kind === 'bed'); return { map: i.map, d: Math.hypot(i.player.x - (b.tx * 16 + 8), i.player.y - (b.ty * 16 + 16)), blocked: G.world.blocked(i.player.x, i.player.y - 5, 5) }; });
  check('기력 0 → 다음 날 오전 8시, 기력 60', s.day === 2 && Math.abs(s.min - 480) < 8 && s.energy === 60, { day: s.day, min: s.min, energy: s.energy });
  check('집 안 침낭 옆에서 깸', pos.map === 'home' && pos.d < 40 && !pos.blocked, pos);
  check('물건 손실 없음', s.inv.wood === 7 && s.inv.axe === 1, s.inv);
  check('기절도 저장됨', (await ev(() => { const r = G.readSave(); return r && r.time.day; })) === 2);

  // 새벽 2시
  await fresh();
  await ev(() => { G.debug.game.setTime(1.9); G.state.player.energy = 80; });
  await ev(() => G.debug.game.step(6)); // 6초 = 9분 → 02:03
  await waitFor(() => G.state.time.day === 2, 7000); await settle();
  const s2 = await ev(() => T.snap());
  check('time:late → 다음 날 오전 8시, 기력 60, 집 안', s2.day === 2 && Math.abs(s2.min - 480) < 8 && s2.energy === 60 && s2.map === 'home', { day: s2.day, min: s2.min, energy: s2.energy, map: s2.map });
  await ev(() => G.debug.game.step(2));
  check('깬 뒤 다시 쓰러지지 않음', (await ev(() => G.state.time.day)) === 2 && (await ev(() => G.mode)) === 'play');

  // 낚시 도중 새벽이 되어도 안전
  await fresh();
  await ev(() => { G.inv.add('rod', 1, true); T.shore('sea'); T.tap('act'); G.debug.game.step(0.6); G.debug.game.setTime(1.99); G.debug.game.step(2); });
  await waitFor(() => G.state.time.day === 2, 7000); await settle();
  check('낚시 중 새벽 2시 → 낚시 접고 집에서 깸', (await ev(() => G.state.player.map)) === 'home' && (await ev(() => G.debug.game.info().fishing)) === null && (await ev(() => G.mode)) === 'play');
});

/* ───────── 8. 앉기·불멍 ───────── */
await run('앉기·불멍', async () => {
  await fresh();
  const setup = await ev(() => {
    const g = G.debug.game;
    const o = T.open(6);
    const seat = G.world.place('log_seat', o.tx + 1, o.ty);
    g.tp(o.tx, o.ty); g.face('right');
    return { o, seat: !!seat, hint: T.hint() };
  });
  check('의자 앞 힌트 = 앉기', setup.seat && setup.hint === '앉기', setup);
  const sit = await ev(() => {
    const g = G.debug.game;
    G.state.player.energy = 50;
    T.tap('act'); g.step(0.1);
    const s0 = g.info().player.sit;
    const sx = G.state.player.x;
    g.step(4);
    return { s0, e: G.state.player.energy, stat: G.state.stats.sit, savedX: sx, runtimeX: g.info().player.x, runtimeY: g.info().player.y, seatY: (G.state.placed.island.find((o) => o.id === 'log_seat').ty + 1) * 16 };
  });
  check('앉음', sit.s0 === true);
  check('앉은 모습은 의자 바닥선보다 7px 위(의자 앞면이 보임), 의자보다 나중에 그림', sit.seatY - sit.runtimeY === 7, [sit.seatY, sit.runtimeY]);
  check('불 없이 기력 +1.5/초', Math.abs(sit.e - 56) < 0.4, +sit.e.toFixed(2));
  check('stats.sit 초 단위 증가', sit.stat >= 3 && sit.stat <= 5, sit.stat);
  check('앉은 동안 저장 좌표는 일어설 자리(의자 속 아님)', sit.savedX !== sit.runtimeX, [sit.savedX, sit.runtimeX]);
  // 이동 입력으로 일어남
  const up = await ev(() => { const g = G.debug.game; G.input.setStick(-1, 0); g.step(0.3); G.input.setStick(0, 0); const i = g.info(); return { sit: i.player.sit, blocked: G.world.blocked(i.player.x, i.player.y - 5, 5) }; });
  check('이동 입력으로 일어남(막힌 칸 아님)', up.sit === false && !up.blocked, up);

  // 모닥불 곁
  const fire = await ev((o) => {
    const g = G.debug.game;
    g.tp(o.tx, o.ty); g.face('right'); // 반려동물을 치워 두고(가구는 반려동물 위에 못 놓는다) 모닥불을 놓는다
    const placed = !!G.world.place('campfire', o.tx + 3, o.ty);
    const hint = T.hint();
    G.state.player.energy = 50;
    const fx0 = (G.world.fxLog || []).length;
    T.tap('act'); g.step(0.1); g.step(4);
    const e = G.state.player.energy;
    g.step(12);
    return { placed, hint, e, fire: g.info().player.fire, firegaze: G.state.stats.firegaze };
  }, setup.o);
  check('모닥불 3칸 안: 힌트 = 불멍하기, 기력 +3/초', fire.hint === '불멍하기' && Math.abs(fire.e - 62) < 0.6 && fire.fire, fire);
  // 밤에 주인이 앉으면 반려동물이 잠
  const pet = await ev(() => { const g = G.debug.game; g.setTime(22); g.step(6); return g.info().pet.state; });
  check('밤에 주인이 앉아 있으면 반려동물이 잠듦', pet === 'sleep', pet);
  // 모닥불: 요리 패널 요청
  const cook = await ev((o) => {
    const g = G.debug.game; let opened = null;
    const h = G.bus.on('ui:open', (x) => { opened = x; });
    T.tap('act'); g.step(0.2); // 일어남
    g.tp(o.tx + 3, o.ty + 1); g.face('up');
    const hint = T.hint();
    T.tap('act');
    G.bus.off('ui:open', h);
    return { hint, opened, mode: G.mode };
  }, setup.o);
  check('모닥불 앞 힌트 = 요리하기 → ui:open cook', cook.hint === '요리하기' && cook.opened === 'cook', cook);
  await ev(() => { if (G.mode !== 'play') { G.input.press('cancel'); } });
  await page.waitForTimeout(250);
  await ev(() => { G.input.release('cancel'); if (G.mode !== 'play') G.setMode('play'); });
});

/* ───────── 9. 모드별 정지 ───────── */
await run('모드별 정지', async () => {
  await fresh();
  await ev(() => { const o = T.open(4); G.debug.game.tp(o.tx, o.ty); });
  for (const m of ['panel', 'cut', 'title']) {
    const r = await ev((mode) => {
      const g = G.debug.game;
      const before = { min: G.state.time.minutes, x: G.state.player.x, h: G.state.player.hunger };
      const prev = G.mode; G.mode = mode; // 이벤트 없이 모드만 바꿔 검사
      G.input.setStick(1, 0); G.input.press('act');
      for (let i = 0; i < 120; i++) { G.game.update(1 / 60); G.input.endFrame(); }
      G.input.setStick(0, 0); G.input.release('act');
      const after = { min: G.state.time.minutes, x: G.state.player.x, h: G.state.player.hunger };
      G.mode = prev;
      return { before, after };
    }, m);
    check(m + ': 시간·포만감·이동 정지', r.before.min === r.after.min && r.before.x === r.after.x && r.before.h === r.after.h, r);
  }
  const b = await ev(() => {
    const g = G.debug.game;
    const br = T.near('branch');
    const inv0 = G.state.inv.branch | 0;
    const before = { min: G.state.time.minutes, x: G.state.player.x };
    G.mode = 'build';
    G.input.press('act'); G.game.update(1 / 60);
    const actStill = G.input.hit('act'); // 게임이 act를 소비하지 않았나
    G.input.endFrame(); G.input.release('act');
    const dir = { left: 1, right: -1 }[br.dir] || 0;
    G.input.setStick(dir || 1, 0); for (let i = 0; i < 40; i++) { G.game.update(1 / 60); G.input.endFrame(); } G.input.setStick(0, 0);
    const after = { min: G.state.time.minutes, x: G.state.player.x };
    G.mode = 'play';
    return { actStill, inv: (G.state.inv.branch | 0) - inv0, moved: Math.abs(after.x - before.x), dmin: after.min - before.min };
  });
  check('build: 이동 가능, 시간 흐름, act는 소비 안 함(채집 안 함)', b.actStill && b.inv === 0 && b.moved > 20 && b.dmin > 0.5, b);

  // 힌트는 바뀔 때만 emit
  const h = await ev(() => {
    const g = G.debug.game;
    T.near('branch'); g.step(0.1);
    T.hints.length = 0;
    g.step(2);
    const same = T.hints.length;
    g.face({ left: 'right', right: 'left', up: 'down', down: 'up' }[G.state.player.dir]); g.step(0.2);
    return { same, after: T.hints.slice() };
  });
  check('힌트는 바뀔 때만 emit(2초 동안 0회, 돌아서면 null 1회)', h.same === 0 && h.after.length === 1 && h.after[0] === null, h);

  // 포만감 감소 속도: 하루(06~24시 = 720초)에 약 55
  const hun = await ev(() => { const g = G.debug.game; G.state.player.hunger = 80; G.state.time.minutes = 600; const m0 = G.state.time.minutes; g.step(60); return { d: 80 - G.state.player.hunger, min: G.state.time.minutes - m0 }; });
  check('60초에 게임 90분, 포만감 약 4.6 감소', Math.abs(hun.min - 90) < 1 && Math.abs(hun.d - 4.58) < 0.3, hun);
  // 배고프면 느려짐
  const slow = await ev(() => {
    const g = G.debug.game; const o = T.open(8); g.tp(o.tx, o.ty); g.clearAnimals();
    G.state.player.hunger = 80; let x0 = G.state.player.x; G.input.setStick(1, 0); g.step(1); const fast = G.state.player.x - x0;
    g.tp(o.tx, o.ty); G.state.player.hunger = 0; G.state.player.energy = 100; x0 = G.state.player.x; g.step(1); const slowv = G.state.player.x - x0; G.input.setStick(0, 0);
    G.state.player.hunger = 80;
    return { fast, slowv };
  });
  check('속도 약 62px/s, 배고프면 느려짐', Math.abs(slow.fast - 62) < 3 && slow.slowv < slow.fast * 0.7, slow);
});

/* ═════════ 2차 확장 ═════════ */

/* ───────── 11. 불과 장작 ───────── */
await run('불과 장작', async () => {
  await fresh();
  const setup = await ev(() => {
    const g = G.debug.game;
    g.noSpawn(true); g.clearAnimals();
    const o = T.open(6);
    g.tp(o.tx, o.ty); g.face('right');
    const fire = G.world.place('campfire', o.tx + 1, o.ty);
    window.FIRE = fire; window.SPOT = o;
    T.opened = [];
    G.bus.on('ui:open', (x) => T.opened.push(x));
    return { placed: !!fire, fuel: fire && fire.fuel, hint: T.hint(), lit: fire && G.fire.isLit(fire) };
  });
  check('놓은 모닥불은 12시간(720분) 켜진 상태, 힌트 = 요리하기', setup.placed && setup.fuel === 720 && setup.lit && setup.hint === '요리하기', setup);

  // 거뒀다 다시 놓아도 연료는 그대로(fuelBank)
  const bank = await ev(() => {
    const tx = FIRE.tx, ty = FIRE.ty;
    FIRE.fuel = 200;
    G.world.unplace(FIRE);
    const banked = ((G.state.fuelBank || {}).campfire || []).slice();
    const again = G.world.place('campfire', tx, ty);
    window.FIRE = again;
    const r = { banked, fuel: again && again.fuel, left: ((G.state.fuelBank || {}).campfire || []).length, hint: T.hint() };
    // 두 번째로 놓는 새 모닥불(보관한 것이 없음)은 다시 12시간
    const f2 = G.world.place('campfire', SPOT.tx + 3, SPOT.ty);
    r.fresh = f2 && f2.fuel;
    if (f2) { G.world.unplace(f2); G.state.fuelBank.campfire = []; }
    return r;
  });
  check('거뒀다 다시 놓으면 남은 연료 그대로(200분, 보관함 비워짐) · 새 모닥불은 720', bank.banked.length === 1 && bank.banked[0] === 200 && bank.fuel === 200 && bank.left === 0 && bank.fresh === 720 && bank.hint === '요리하기', bank);

  // 꺼진 불 + 땔감 없음
  const none = await ev(() => {
    const g = G.debug.game;
    FIRE.fuel = 0;
    delete G.state.inv.branch; delete G.state.inv.wood;
    const hint = T.hint();
    T.toasts.length = 0; T.opened.length = 0;
    T.tap('act'); g.step(0.4);
    return { hint, toasts: T.toasts.slice(), opened: T.opened.slice(), mode: G.mode, fuel: FIRE.fuel, target: G.target === FIRE };
  });
  check('꺼진 불 앞 힌트 = 장작 넣기', none.hint === '장작 넣기', none.hint);
  check('땔감이 없으면 안내만, 요리 패널은 안 열림', none.toasts.includes('나무나 나뭇가지가 필요해요') && none.opened.length === 0 && none.mode === 'play' && none.fuel === 0, none);

  // 나뭇가지로 다시 피움
  const relit = await ev(() => {
    const g = G.debug.game;
    G.inv.add('branch', 2, true);
    T.toasts.length = 0; T.opened.length = 0;
    let fed = null; const h = G.bus.on('fire:fed', (e) => { fed = { relit: e.relit, same: e.obj === FIRE }; });
    T.tap('act'); g.step(0.5);
    G.bus.off('fire:fed', h);
    return { toasts: T.toasts.slice(), opened: T.opened.slice(), fuel: FIRE.fuel, lit: G.fire.isLit(FIRE), branch: G.state.inv.branch | 0, fed, stat: G.state.stats.fuel, hint: T.hint(), look: G.furnLook(FIRE).lit };
  });
  check('장작 넣기 → 다시 켜짐(나뭇가지 1개 = 1시간), 패널은 아직 안 열림', relit.lit && relit.look && relit.fuel > 55 && relit.fuel <= 60 && relit.branch === 1 && relit.opened.length === 0 && relit.fed && relit.fed.relit && relit.fed.same && relit.stat === 1, relit);
  check('토스트 "불을 다시 피웠어요", 힌트는 다시 요리하기', relit.toasts.includes('불을 다시 피웠어요') && relit.hint === '요리하기', { toasts: relit.toasts, hint: relit.hint });

  // 켜진 불: G.target 을 넣고 요리 패널
  const cook = await ev(() => {
    G.target = null; T.opened.length = 0;
    T.tap('act');
    return { opened: T.opened.slice(), target: G.target === FIRE, mode: G.mode };
  });
  check('켜진 불 → G.target = 불, ui:open cook', cook.opened.length === 1 && cook.opened[0] === 'cook' && cook.target && (cook.mode === 'panel' || !(await ev(() => !!G.ui))), cook);
  await ev(() => { if (G.debug.ui && G.debug.ui.close) G.debug.ui.close(); if (G.mode !== 'play') G.setMode('play'); G.input.clear(); });

  // 불이 약해지면(1시간 아래) 알림 — 30초 안에는 한 번만
  const lowF = await ev(() => {
    const g = G.debug.game;
    const f2 = G.world.place('campfire', SPOT.tx + 3, SPOT.ty);
    FIRE.fuel = 61; f2.fuel = 61.5;
    T.toasts.length = 0;
    let n = 0; const h = G.bus.on('fire:low', () => n++);
    g.step(2); // 3분 경과
    const first = T.toasts.filter((t) => t.includes('약해졌어요'));
    // 30초 안에 다시 약해져도 알리지 않는다
    FIRE.fuel = 61; g.step(2);
    const again = T.toasts.filter((t) => t.includes('약해졌어요')).length;
    // 30초가 지나면 다시 알린다
    g.step(30); FIRE.fuel = 61; g.step(2);
    const later = T.toasts.filter((t) => t.includes('약해졌어요')).length;
    G.bus.off('fire:low', h);
    const r = { events: n, first, again, later, lit: G.fire.isLit(FIRE), out: T.toasts.filter((t) => t.includes('꺼졌어요')).length };
    G.world.unplace(f2); G.state.fuelBank.campfire = [];
    FIRE.fuel = 300;
    return r;
  });
  check('fire:low → 토스트 "모닥불 불이 약해졌어요. 장작을 넣어 주세요." (2건이어도 1번, 30초 안 중복 없음, 그 뒤에는 다시)', lowF.events >= 3 && lowF.first.length === 1 && lowF.first[0] === '모닥불 불이 약해졌어요. 장작을 넣어 주세요.' && lowF.again === 1 && lowF.later === 2 && lowF.lit, lowF);

  // 불이 꺼지면 한 번만 알림(여러 개가 같이 꺼져도)
  const out = await ev(() => {
    const g = G.debug.game;
    const f2 = G.world.place('campfire', SPOT.tx + 3, SPOT.ty);
    FIRE.fuel = 1; f2.fuel = 1.2;
    T.toasts.length = 0;
    let n = 0; const h = G.bus.on('fire:out', () => n++);
    g.step(2); // 3분 경과
    G.bus.off('fire:out', h);
    const r = { events: n, toasts: T.toasts.filter((t) => t.includes('꺼졌어요')), fuel: [FIRE.fuel, f2.fuel], lit: G.fire.isLit(FIRE), hint: T.hint(), sprite: G.furnLook(FIRE).sprite };
    G.world.unplace(f2);
    return r;
  });
  check('fire:out 2건이어도 토스트는 1번 "모닥불이 꺼졌어요. 장작을 넣어 주세요."', out.events === 2 && out.toasts.length === 1 && out.toasts[0] === '모닥불이 꺼졌어요. 장작을 넣어 주세요.' && !out.lit && out.hint === '장작 넣기' && out.sprite === 'f_campfire_out', out);

  // 불멍은 켜진 불만
  const gaze = await ev(() => {
    const g = G.debug.game, o = SPOT;
    const seat = G.world.place('log_seat', o.tx + 1, o.ty + 1) || G.world.place('log_seat', o.tx + 1, o.ty - 1);
    g.tpx(seat.tx * 16 - 6, seat.ty * 16 + 12); g.face('right');
    const hintOut = T.hint();
    G.state.player.energy = 40;
    T.tap('act'); g.step(0.1); g.step(4);
    const a = { sit: g.info().player.sit, fire: g.info().player.fire, e: G.state.player.energy };
    // 앉은 채로 불이 켜지면(누가 장작을 넣었다 치고) 불멍이 된다
    FIRE.fuel = 300; G.state.player.energy = 40; g.step(4);
    const b = { fire: g.info().player.fire, e: G.state.player.energy };
    G.input.setStick(-1, 0); g.step(0.4); G.input.setStick(0, 0);
    g.tpx(seat.tx * 16 - 6, seat.ty * 16 + 12); g.face('right');
    const hintLit = T.hint();
    return { seat: !!seat, hintOut, a, b, hintLit };
  });
  check('꺼진 불 곁 의자: 힌트 앉기, 기력 +1.5/초(불멍 아님)', gaze.seat && gaze.hintOut === '앉기' && gaze.a.sit && !gaze.a.fire && Math.abs(gaze.a.e - 46) < 0.5, gaze);
  check('불이 켜지면 불멍(+3/초), 힌트 불멍하기', gaze.b.fire && Math.abs(gaze.b.e - 52) < 0.6 && gaze.hintLit === '불멍하기', gaze);

  // 반려동물은 켜진 불 곁에서만 잔다
  const nap = await ev(() => {
    const g = G.debug.game, pet = G.game.pet;
    g.setTime(22);
    FIRE.fuel = 0;
    const p = G.state.player;
    const put = () => { pet.x = p.x - 14; pet.y = p.y; pet.state = 'sit'; pet.rest = 0; pet.alert = null; };
    put(); g.step(6);
    const off = { state: g.info().pet.state, d: Math.hypot(pet.x - (FIRE.tx * 16 + 8), pet.y - (FIRE.ty * 16 + 8)) };
    FIRE.fuel = 300; put(); g.step(6);
    const on = g.info().pet.state;
    g.setTime(10);
    return { off, on };
  });
  check('밤: 꺼진 불 곁에서는 안 자고, 켜진 불 곁에서는 잠듦', nap.off.state !== 'sleep' && nap.off.d < 64 && nap.on === 'sleep', nap);
});

/* ───────── 12. 덫·훈제소·유리병 ───────── */
await run('덫·훈제소·유리병', async () => {
  await fresh();
  const trap = await ev(() => {
    const g = G.debug.game;
    g.noSpawn(true); g.clearAnimals();
    const o = T.open(6); window.SPOT = o;
    g.tp(o.tx, o.ty); g.face('right');
    const snare = G.world.place('snare', o.tx + 1, o.ty);
    window.SNARE = snare;
    const hint0 = T.hint();
    // 텐트에서 먼 덫(8칸 이상)과 가까운 덫: 집 위치를 잠깐 바꿔 가며 확인
    const home0 = { tx: G.state.home.tx, ty: G.state.home.ty };
    G.state.home.tx = snare.tx + 20; G.state.home.ty = snare.ty;
    T.toasts.length = 0;
    T.tap('act'); g.step(0.4);
    const empty = { toasts: T.toasts.slice(), trapStat: G.state.stats.trap | 0, far: G.traps.far(snare) };
    G.state.home.tx = snare.tx + 3; G.state.home.ty = snare.ty;
    g.step(2.2); T.toasts.length = 0;
    T.tap('act'); g.step(0.4);
    const near = { toasts: T.toasts.slice(), far: G.traps.far(snare), trapStat: G.state.stats.trap | 0 };
    G.state.home.tx = home0.tx; G.state.home.ty = home0.ty;
    // 다음 날 아침 토끼가 걸렸다 치고
    snare.catch = 'rabbit';
    g.step(2.6);
    const hint1 = T.hint(), frame = G.furnLook(snare).frame;
    const inv0 = Object.assign({}, G.state.inv);
    T.toasts.length = 0;
    T.tap('act'); g.step(0.5);
    const got = {};
    for (const k in G.state.inv) if ((G.state.inv[k] | 0) !== (inv0[k] | 0)) got[k] = (G.state.inv[k] | 0) - (inv0[k] | 0);
    return { placed: !!snare, hint0, empty, near, hint1, frame, got, catch: snare.catch, toasts: T.toasts.slice(), stat: G.state.stats.trap, hint2: T.hint(), sfx: T.sfx.some((e) => e.name === 'trap') };
  });
  check('빈 덫(텐트에서 멂): 힌트 "덫 살펴보기", 안내 토스트', trap.placed && trap.hint0 === '덫 살펴보기' && trap.empty.far && trap.empty.toasts.length === 1 && trap.empty.toasts[0] === '아직 비어 있어요. 내일 아침에 다시 봐요.' && trap.empty.trapStat === 0, trap);
  check('빈 덫(텐트에서 8칸 안): "텐트와 너무 가까워요. 멀찍이 옮기면 잘 잡혀요."', !trap.near.far && trap.near.toasts.length === 1 && trap.near.toasts[0] === '텐트와 너무 가까워요. 멀찍이 옮기면 잘 잡혀요.' && trap.near.trapStat === 0, trap.near);
  check('잡힌 덫: 힌트 "덫 확인하기", 모습은 프레임 1', trap.hint1 === '덫 확인하기' && trap.frame === 1, [trap.hint1, trap.frame]);
  check('collect → 가방 증가(생고기 1), catch null, stats.trap 1', trap.got.meat_raw === 1 && trap.catch === null && trap.stat === 1 && Object.keys(trap.got).every((k) => trap.got[k] > 0), trap.got);
  check('토스트 "덫에 토끼가 걸렸어요! 생고기 1 …" + trap 효과음, 다시 살펴보기로', trap.toasts.length === 1 && trap.toasts[0].startsWith('덫에 토끼가 걸렸어요! 생고기 1') && trap.sfx && trap.hint2 === '덫 살펴보기', trap.toasts);

  // 강아지는 뭔가 걸린 덫 곁에서 한 번 알려 준다
  const sniff = await ev(() => {
    const g = G.debug.game, pet = G.game.pet;
    G.state.pet.affection = 25; g.step(1.5);
    pet.alertCd = 0; pet.alert = null;
    g.step(0.3);
    const before = g.info().pet.alert;
    SNARE.catch = 'pheasant';
    g.step(0.3);
    const first = g.info().pet.alert;
    g.step(1.5); pet.alertCd = 0; g.step(0.5);
    const again = g.info().pet.alert;
    SNARE.catch = null;
    G.state.pet.affection = 0;
    return { before, first, again };
  });
  check('강아지가 걸린 덫을 한 번만 알림', sniff.before === null && sniff.first === 'bang' && sniff.again === null, sniff);

  // 훈제소
  const smoke = await ev(() => {
    const g = G.debug.game, o = SPOT;
    G.world.unplace(SNARE);
    const sm = G.world.place('smokehouse', o.tx + 1, o.ty);
    window.SMOKER = sm;
    g.tp(o.tx, o.ty); g.face('right'); g.step(0.2);
    const hint0 = T.hint();
    const opened = []; const h = G.bus.on('ui:open', (x) => opened.push(x));
    G.target = null;
    T.tap('act');
    G.bus.off('ui:open', h);
    return { placed: !!sm, hint0, opened, target: G.target === sm, mode: G.mode, ui: !!G.ui };
  });
  check('훈제소: 힌트 "훈제소 열기" → G.target = 훈제소, ui:open smoke', smoke.placed && smoke.hint0 === '훈제소 열기' && smoke.opened.length === 1 && smoke.opened[0] === 'smoke' && smoke.target, smoke);
  await ev(() => { if (G.debug.ui && G.debug.ui.close) G.debug.ui.close(); if (G.mode !== 'play') G.setMode('play'); G.input.clear(); });
  // 패널을 여는 것은 UI 섹터 몫: UI가 smoke 패널을 알면 mode 까지 확인하고, 아직 없으면 이벤트·G.target 까지만 본다
  const uiSmoke = await ev(() => { if (!G.debug.ui || !G.debug.ui.open) return null; const ok = G.debug.ui.open('smoke') !== false && G.mode === 'panel'; if (G.debug.ui.close) G.debug.ui.close(); if (G.mode !== 'play') G.setMode('play'); G.input.clear(); return ok; });
  if (uiSmoke) check('훈제소 act → 훈제 패널이 열림(mode = panel)', smoke.mode === 'panel', smoke.mode);
  else console.log('  (참고) UI에 smoke 패널이 아직 없어 mode = panel 확인은 건너뜀 — ui:open smoke 이벤트와 G.target 은 확인됨');
  const smoke2 = await ev(() => {
    const g = G.debug.game;
    G.inv.add('mackerel', 1, true);
    const put = G.smoke.put(SMOKER, 'mackerel');
    T.toasts.length = 0;
    const hintBusy = T.hint();
    g.skipHours(3.1);
    g.step(0.2);
    return { put, hintBusy, hintDone: T.hint(), toasts: T.toasts.filter((t) => t.includes('훈제')), ready: G.smoke.ready(SMOKER) };
  });
  check('훈제가 끝나면 토스트 "훈제가 다 됐어요." + 힌트 "훈제 꺼내기"', smoke2.put && smoke2.hintBusy === '훈제소 열기' && smoke2.ready === 1 && smoke2.hintDone === '훈제 꺼내기' && smoke2.toasts.length === 1 && smoke2.toasts[0] === '훈제가 다 됐어요.', smoke2);

  // 유리병 편지
  const bottle = await ev(() => {
    const g = G.debug.game;
    const n0 = G.world.nodes.filter((n) => n.type === 'bottle').length;
    const day = G.state.time.day;
    const want = [1, 2, 3, 5].filter((d) => day >= d).length; // SPEC 11: 1·2·3·5일째 아침에 하나씩 나타난다
    const at = T.near('bottle');
    if (!at) return { n0, at, day, want };
    const hint = T.hint();
    const inv0 = JSON.stringify(G.state.inv);
    const found = []; const h = G.bus.on('blueprint:found', (b) => found.push(b.id));
    T.toasts.length = 0;
    T.tap('act'); g.step(0.6);
    G.bus.off('blueprint:found', h);
    return { n0, at, day, want, hint, found, count: G.blueprints.count(), gone: !G.world.nodeAt(at.tx, at.ty), left: G.world.nodes.filter((n) => n.type === 'bottle').length,
      sameInv: JSON.stringify(G.state.inv) === inv0, toasts: T.toasts.slice(), stat: G.state.stats.blueprint, unlocked: G.craft.unlocked(G.RECIPES.find((r) => r.id === 'hunting_hide')) };
  });
  check('유리병이 날짜만큼(1·2·3·5일째에 하나씩) 섬에 있고 곁에 설 수 있음, 힌트 "유리병 줍기"', bottle.n0 >= 1 && bottle.n0 === bottle.want && !!bottle.at && bottle.hint === '유리병 줍기', bottle);
  check('줍기 → 설계도 1개(blueprint:found), 노드 사라짐', bottle.count === 1 && bottle.found.length === 1 && bottle.found[0] === 'hunt' && bottle.gone && bottle.left === bottle.n0 - 1 && bottle.stat === 1 && bottle.unlocked, bottle);
  check('드롭 지급 없음 · 게임플레이 토스트 없음(UI 배너가 알림)', bottle.sameInv && bottle.toasts.length === 0, bottle.toasts);
});

/* ───────── 13. 새 동물·늑대 ───────── */
await run('새 동물·늑대', async () => {
  await fresh();
  const fauna = await ev(() => {
    const pondNear = (a) => { const cx = Math.floor(a.x / 16), cy = Math.floor(a.y / 16); for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 3; x <= cx + 3; x++) if (G.world.waterKind(x, y) === 'pond') return true; return false; };
    const an = G.game.animals;
    const ducks = an.filter((a) => a.kind === 'duck');
    return { ducks: ducks.length, pond: ducks.every(pondNear), deer: an.filter((a) => a.kind === 'deer').length, wolf: an.filter((a) => a.kind === 'wolf').length,
      hasSpr: ['deer_side', 'deer_idle', 'duck_side', 'duck_idle', 'wolf_side', 'wolf_idle', 'fx_track'].filter((n) => !G.sprites.has(n)) };
  });
  check('오리는 연못에서 3칸 안에만 나타남', fauna.ducks >= 1 && fauna.ducks <= 3 && fauna.pond, fauna);
  check('사슴이 있고(최대 2), 낮에는 늑대 없음', fauna.deer >= 1 && fauna.deer <= 2 && fauna.wolf === 0, fauna);
  if (fauna.hasSpr.length) console.log('  (참고) 아직 없는 스프라이트:', fauna.hasSpr.join(', '));

  // 숲 한가운데로
  const forest = await ev(() => {
    const g = G.debug.game, m = G.world.map;
    const door = G.world.homeDoor();
    let best = null, bs = -1;
    for (let ty = 3; ty < m.h - 3; ty++) for (let tx = 3; tx < m.w - 3; tx++) {
      if (G.world.tile(tx, ty) !== G.T.FOREST || !T.standable(tx, ty)) continue;
      let n = 0;
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (G.world.tile(tx + i, ty + j) === G.T.FOREST) n++;
      const sc = n + Math.min(20, Math.hypot(tx - door.tx, ty - door.ty)) * 0.1;
      if (sc > bs) { bs = sc; best = { tx, ty }; }
    }
    if (best) g.tp(best.tx, best.ty);
    return best;
  });
  check('숲 속 자리 찾음', !!forest, forest);

  // 평화 모드면 밤에도 늑대 없음
  const peace = await ev(() => {
    const g = G.debug.game;
    g.noSpawn(false);
    G.state.settings.peace = true;
    G.debug.night();
    g.wolfCd(0);
    let max = 0;
    for (let i = 0; i < 24; i++) { g.step(0.5); g.wolfCd(0); max = Math.max(max, G.game.animals.filter((a) => a.kind === 'wolf').length); }
    return { max, dark: G.time.darkness(), hour: G.time.hour() };
  });
  check('G.debug.night() → 밤 22시대', peace.dark > 0.8 && peace.hour >= 22 && peace.hour < 23, peace);
  check('평화 모드: 밤 숲에서도 늑대 0마리(12초)', peace.max === 0, peace);

  // 평화 모드를 끄면 밤 숲에 한 마리
  const night = await ev(() => {
    const g = G.debug.game;
    G.state.settings.peace = false;
    G.debug.night(); g.wolfCd(0);
    let t = 0, w = null;
    while (t < 12 && !w) { g.step(0.25); t += 0.25; w = G.game.animals.find((a) => a.kind === 'wolf'); }
    if (!w) return { t };
    const p = G.state.player;
    const r = { t, tile: G.world.tile(Math.floor(w.x / 16), Math.floor((w.y - 4) / 16)) === G.T.FOREST, dist: Math.hypot(w.x - p.x, w.y - p.y), view: Math.max(G.view.w, G.view.h) / 2 };
    // 계속 기다려도 한 마리뿐, 20~30초에 한 번쯤 울음소리
    T.sfx.length = 0;
    let max = 1, howls = 0;
    G.state.inv.handlamp = 1; // 랜턴을 들고 있으면 닿지 못하므로 오래 지켜볼 수 있다
    for (let i = 0; i < 70; i++) { g.step(0.5); g.wolfCd(0); G.debug.night(); max = Math.max(max, G.game.animals.filter((a) => a.kind === 'wolf').length); howls += T.sfx.filter((e) => e.name === 'howl').length; T.sfx.length = 0; }
    delete G.state.inv.handlamp;
    r.max = max; r.howls = howls;
    return r;
  });
  check('밤 숲에 늑대 등장(숲 타일, 화면 밖에서)', night.tile === true && night.dist > night.view, night);
  check('늑대는 한 번에 한 마리, 35초 동안 howl 1~3번', night.max === 1 && night.howls >= 1 && night.howls <= 3, night);

  // 켜진 모닥불 7칸 안으로는 못 들어옴
  const ward = await ev(() => {
    const g = G.debug.game;
    g.noSpawn(true); g.clearAnimals();
    G.state.pet.affection = 0;
    const o = T.open(8); window.SPOT = o;
    g.tp(o.tx, o.ty); g.face('right');
    const fire = G.world.place('campfire', o.tx + 2, o.ty);
    window.FIRE = fire;
    G.debug.night();
    g.step(1.5);
    const pet = G.game.pet; pet.alert = null;
    T.sfx.length = 0; T.toasts.length = 0;
    const sp = G.debug.spawn('wolf', -110, 0); // 기척을 느끼는 거리(120px) 안
    g.step(0.3);
    const warn = { alert: g.info().pet.alert, dir: g.info().pet.dir, bark: T.sfx.filter((e) => e.name === 'bark').length };
    const fx = fire.tx * 16 + 8, fy = fire.ty * 16 + 8;
    const e0 = G.state.player.energy;
    let min = 1e9, minP = 1e9, stalk = false, speed = 0;
    for (let i = 0; i < 300; i++) {
      const w0 = G.game.animals.find((a) => a.kind === 'wolf');
      const bx = w0 ? w0.x : 0, by = w0 ? w0.y : 0;
      g.step(0.1); G.debug.night();
      const w = G.game.animals.find((a) => a.kind === 'wolf');
      if (!w) break;
      min = Math.min(min, Math.hypot(w.x - fx, w.y - fy));
      minP = Math.min(minP, Math.hypot(w.x - G.state.player.x, w.y - (G.state.player.y - 5)));
      if (w.state === 'stalk') { stalk = true; speed = Math.max(speed, Math.hypot(w.x - bx, w.y - by) / 0.1); }
    }
    return { spawned: !!sp, warn, min, minP, stalk, speed, lost: e0 - G.state.player.energy, toasts: T.toasts.slice(), wolf: !!G.game.animals.find((a) => a.kind === 'wolf') };
  });
  check('강아지가 10칸 안의 늑대를 보고 짖어 알림', ward.warn.alert === 'bang' && ward.warn.dir === 'left' && ward.warn.bark >= 1, ward.warn);
  check('켜진 모닥불 7칸(112px) 안으로는 못 들어옴(30초) — 경계까지는 다가옴', ward.spawned && ward.wolf && ward.stalk && ward.min >= 111 && ward.min < 135, { min: +ward.min.toFixed(1), minP: +ward.minP.toFixed(1), stalk: ward.stalk });
  check('따라오는 속도는 걷는 속도의 60% 이하(≤37px/s)', ward.speed > 5 && ward.speed <= 37.5, +ward.speed.toFixed(1));
  check('불빛 곁에서는 놀라지 않음(기력 그대로)', ward.lost < 0.01 && !ward.toasts.some((t) => t.includes('늑대')), { lost: ward.lost, toasts: ward.toasts });

  // 불이 꺼지면 다가와 닿는다 → 기력만 줄고, 잃는 것 없음
  const touch = await ev(() => {
    const g = G.debug.game;
    // (경계에서 한참 서성인 늑대는 흥미를 잃고 숲으로 돌아가므로 새로 놓는다)
    g.clearAnimals(); G.debug.night();
    G.debug.spawn('wolf', -110, 0);
    FIRE.fuel = 0;
    G.state.player.energy = 80;
    const tip0 = !!(G.state.flags && G.state.flags.wolfTip);
    G.inv.add('wood', 5, true);
    const inv0 = JSON.stringify(G.state.inv), day0 = G.state.time.day;
    T.toasts.length = 0; T.sfx.length = 0;
    let t = 0, hit = false;
    while (t < 40 && !hit) { g.step(0.1); t += 0.1; G.debug.night(); hit = T.toasts.some((x) => x.includes('늑대')); }
    const w = G.game.animals.find((a) => a.kind === 'wolf');
    const r = { hit, t, energy: G.state.player.energy, sameInv: JSON.stringify(G.state.inv) === inv0, mode: G.mode, day: G.state.time.day === day0, map: G.state.player.map,
      toast: T.toasts.find((x) => x.includes('늑대')), hurt: T.sfx.some((e) => e.name === 'hurt'), bark: T.sfx.some((e) => e.name === 'bark'), petAlert: g.info().pet.alert,
      wolfState: w && w.state, cd: g.wolfCd(), tip0, tipFlag: !!(G.state.flags && G.state.flags.wolfTip),
      tipAt: T.toasts.indexOf('늑대가 싫다면 설정에서 평화 모드를 켤 수 있어요.') - T.toasts.indexOf('늑대에 깜짝 놀랐어요! 불빛 곁이 안전해요.'),
      tips: T.toasts.filter((x) => x.includes('평화 모드')).length };
    g.step(9); G.debug.night();
    r.gone = !G.game.animals.some((a) => a.kind === 'wolf');
    r.mode2 = G.mode; r.energy2 = G.state.player.energy;
    // 재등장 대기 중에는 밤 숲이어도 안 나타난다
    g.noSpawn(false); g.step(6); G.debug.night();
    r.respawn = G.game.animals.some((a) => a.kind === 'wolf');
    g.noSpawn(true);
    return r;
  });
  check('불이 꺼지면 다가와 닿음 → 토스트 + hurt 소리', touch.hit && touch.toast === '늑대에 깜짝 놀랐어요! 불빛 곁이 안전해요.' && touch.hurt, touch);
  check('접촉: 기력만 −10, 인벤토리 불변, mode·날짜·맵 그대로', Math.abs(touch.energy - 70) < 0.5 && touch.sameInv && touch.mode === 'play' && touch.day && touch.map === 'island', touch);
  check('처음 놀랐을 때만 평화 모드 안내 토스트(늑대 토스트 바로 뒤) + flags.wolfTip', !touch.tip0 && touch.tipFlag && touch.tips === 1 && touch.tipAt === 1, { tip0: touch.tip0, flag: touch.tipFlag, tips: touch.tips, at: touch.tipAt });
  check('반려동물이 짖고, 늑대는 달아나 사라짐', touch.bark && touch.petAlert === 'bang' && touch.wolfState === 'leave' && touch.gone && touch.mode2 === 'play', touch);
  check('재등장은 90초 이상 뒤(대기 중에는 안 나옴)', touch.cd >= 90 && !touch.respawn, { cd: touch.cd, respawn: touch.respawn });

  // 늑대로는 기력이 20 아래로 내려가지 않는다(20 이하면 그대로) · 평화 모드 안내는 두 번 다시 안 뜬다
  const low = await ev(() => {
    const g = G.debug.game;
    const day0 = G.state.time.day;
    const one = (energy) => {
      g.clearAnimals();
      G.state.player.energy = energy; G.state.player.hunger = 80;
      T.toasts.length = 0;
      G.debug.spawn('wolf', 26, 0);
      // (늑대는 발견하면 1~2초 노려보다가 다가온다)
      for (let i = 0; i < 60 && !T.toasts.some((x) => x.includes('늑대에')); i++) { g.step(0.1); G.debug.night(); }
      const e = G.state.player.energy;
      const w = G.game.animals.find((a) => a.kind === 'wolf');
      g.step(2);
      return { hit: T.toasts.some((x) => x.includes('늑대에')), e, left: !!w && w.state === 'leave', tips: T.toasts.filter((x) => x.includes('평화 모드')).length, mode: G.mode, day: G.state.time.day === day0, map: G.state.player.map, collapsed: T.toasts.some((x) => x.includes('잠들었')) };
    };
    const r = { e6: one(6), e20: one(20), e24: one(24) };
    G.state.player.energy = 90;
    g.clearAnimals();
    return r;
  });
  const calm = (r, e) => r.hit && r.left && Math.abs(r.e - e) < 0.6 && r.mode === 'play' && r.day && r.map === 'island' && !r.collapsed;
  check('기력 6 · 20에서 닿으면 놀라기만(토스트·도주) 하고 기력 그대로, 기절 없음', calm(low.e6, 6) && calm(low.e20, 20), low);
  check('기력 24에서는 20까지만 내려감(20 아래로는 안 깎임), 평화 모드 안내는 다시 안 뜸', low.e24.hit && Math.abs(low.e24.e - 20) < 0.6 && low.e6.tips + low.e20.tips + low.e24.tips === 0, low.e24);

  // 숲 안에서는 멀리서도 찾아오고, 숲에서 먼 곳에서는 찾아 나서지 않는다
  const range = await ev(() => {
    const g = G.debug.game, m = G.world.map, F = G.T.FOREST;
    const ok = (tx, ty) => !G.world.isWater(tx, ty) && !G.world.nodeAt(tx, ty) && !G.world.blocked(tx * 16 + 8, ty * 16 + 7, 5);
    const count = (tx, ty, r) => { let n = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (G.world.tile(tx + i, ty + j) === F) n++; return n; };
    let deep = null, far = null;
    for (let ty = 4; ty < m.h - 4 && !(deep && far); ty++) for (let tx = 4; tx < m.w - 4; tx++) {
      if (!ok(tx, ty)) continue;
      if (!deep && G.world.tile(tx, ty) === F && count(tx, ty, 3) >= 40) deep = [tx, ty];
      if (!far && G.world.tile(tx, ty) !== F && count(tx, ty, 11) === 0 && !G.world.furnOfKind('fire').some((f) => Math.hypot(f.cx - tx * 16, f.cy - ty * 16) < 200)) far = [tx, ty];
    }
    const watch = (spot, sec) => {
      g.tp(spot[0], spot[1]); g.clearAnimals();
      G.state.player.energy = 90; T.toasts.length = 0;
      g.noSpawn(false); G.debug.night(); g.wolfCd(0);
      let t = 0, hit = null, seen = false, min = 1e9;
      while (t < sec && hit == null) {
        g.step(0.25); t += 0.25; G.debug.night();
        const w = G.game.animals.find((a) => a.kind === 'wolf');
        if (w) { seen = true; min = Math.min(min, Math.hypot(w.x - G.state.player.x, w.y - G.state.player.y)); }
        if (T.toasts.some((x) => x.includes('늑대'))) hit = t;
      }
      g.noSpawn(true); g.clearAnimals();
      return { spot, seen, hit, min: Math.round(min) };
    };
    const r = { deep: deep && watch(deep, 90), far: far && watch(far, 60) };
    G.state.player.energy = 90; g.wolfCd(0);
    g.tp(SPOT.tx, SPOT.ty);
    return r;
  });
  check('숲 안에 있으면 멀리서도 기척을 느끼고 찾아옴(90초 안에 닿음)', !!range.deep && range.deep.seen && range.deep.hit != null, range.deep);
  if (range.far) check('숲에서 먼 곳(11칸 안에 숲 없음)에 있으면 찾아 나서지 않음(60초)', range.far.hit == null && range.far.min > 120, range.far);
  else console.log('  (참고) 숲에서 11칸 넘게 떨어진 빈 자리가 없어 "먼 곳에서는 찾아오지 않음" 확인은 건너뜀');

  // 손 랜턴을 들고 있으면 4칸 안으로 못 옴
  const lamp = await ev(() => {
    const g = G.debug.game;
    G.inv.add('handlamp', 1, true);
    G.debug.night(); T.toasts.length = 0;
    G.debug.spawn('wolf', 110, 10);
    let min = 1e9, stalk = false;
    for (let i = 0; i < 200; i++) {
      g.step(0.1); G.debug.night();
      const w = G.game.animals.find((a) => a.kind === 'wolf');
      if (!w) break;
      const p = G.game.player;
      min = Math.min(min, Math.hypot(w.x - p.x, w.y - (p.y - 5)));
      if (w.state === 'stalk') stalk = true;
    }
    // 랜턴을 든 채 다가가면 물러난다
    const w = G.game.animals.find((a) => a.kind === 'wolf');
    let back = null;
    if (w) {
      const p = G.game.player;
      const dx = w.x - p.x, dy = w.y - (p.y - 5), d = Math.hypot(dx, dy);
      G.input.setStick(dx / d, dy / d);
      let m2 = 1e9;
      for (let i = 0; i < 30 && w.state !== 'leave'; i++) { g.step(0.1); m2 = Math.min(m2, Math.hypot(w.x - p.x, w.y - (p.y - 5))); }
      G.input.setStick(0, 0);
      back = { min: m2, left: w.state === 'leave' };
    }
    return { min, stalk, back, scared: T.toasts.some((x) => x.includes('늑대')) };
  });
  check('손 랜턴: 4칸(64px) 안으로 못 들어옴(20초)', lamp.stalk && lamp.min >= 63 && lamp.min < 90 && !lamp.scared, lamp);
  check('랜턴을 들고 다가가면 물러나거나(40px 이상 유지) 아예 달아남 — 놀라게 하지 못함', !!lamp.back && (lamp.back.min >= 40 || lamp.back.left) && !lamp.scared, lamp.back);

  // 화살 3대면 가죽을 남기고 달아난다
  const hunt = await ev(() => {
    const g = G.debug.game;
    G.inv.add('bow', 1, true);
    const hide0 = G.state.inv.hide | 0, h0 = G.state.stats.hunt | 0;
    let shots = 0;
    g.clearAnimals(); g.wolfCd(0); G.debug.night();
    G.debug.spawn('wolf', 100, 0);
    const wolf = () => G.game.animals.find((a) => a.kind === 'wolf');
    const hps = [];
    // 늑대에게서 80px(랜턴 구역 밖) 떨어져, 사이에 나무·바위가 없는 쪽에 서서 쏜다
    const DIRS = [[-1, 0, 'right'], [1, 0, 'left'], [0, 1, 'up'], [0, -1, 'down']];
    const clear = (w, d) => { for (let k = 12; k <= 84; k += 6) if (G.world.blocked(w.x + d[0] * k, w.y - 5 + d[1] * k, 4)) return false; return true; };
    for (let i = 0; i < 20 && wolf() && wolf().state !== 'leave'; i++) {
      const w = wolf();
      const d = DIRS.find((q) => clear(w, q)) || DIRS[0];
      g.tpx(w.x + d[0] * 80, w.y + d[1] * 80); g.face(d[2], false);
      T.tap('tool'); shots++; g.step(0.75); G.debug.night();
      if (wolf()) hps.push(wolf().hp);
    }
    const w = wolf();
    const r = { shots, hps, state: w && w.state, hide: (G.state.inv.hide | 0) - hide0, hunt: (G.state.stats.hunt | 0) - h0, cd: g.wolfCd() };
    g.step(9);
    r.gone = !wolf();
    G.inv.remove('handlamp', 1);
    return r;
  });
  check('화살 3대 → 가죽 2를 남기고 달아나 사라짐(쓰러지지 않음)', hunt.shots >= 3 && hunt.state === 'leave' && hunt.hide === 2 && hunt.hunt === 1 && hunt.gone && hunt.cd >= 120, hunt);

  // 밤 늑대의 눈빛: 눈 픽셀 자리에 노란 점 1개(G.world.pushGlint), 깜빡일 때는 없음
  const eye = await ev(() => {
    const g = G.debug.game;
    if (typeof G.world.pushGlint !== 'function') return null;
    g.clearAnimals(); G.debug.night();
    const calls = []; const orig = G.world.pushGlint;
    G.world.pushGlint = (x, y, c) => { calls.push([x, y, c]); };
    const shot = () => { calls.length = 0; G.game.draw(() => {}); return calls.slice(); };
    const none = shot().length;
    G.debug.spawn('wolf', 150, 0);
    const w = G.game.animals.find((a) => a.kind === 'wolf');
    w.blinkOn = 0; w.blinkT = 9; w.hop = 0;
    const wx0 = Math.round(w.x), wy0 = Math.round(w.y);
    w.face = 1; const r = shot();
    w.face = -1; const l = shot();
    w.blinkOn = 0.1; const blink = shot().length;
    // 3~5초에 한 번 0.15초쯤 꺼진다: 12초 동안 꺼진 프레임 비율
    w.blinkOn = 0; w.blinkT = 3;
    let off = 0, n = 0, blinks = 0, was = false;
    for (let i = 0; i < 720; i++) { g.step(1 / 60); G.debug.night(); const ww = G.game.animals.find((a) => a.kind === 'wolf'); if (!ww) break; n++; const o = shot().length === 0; if (o) off++; if (o && !was) blinks++; was = o; }
    G.world.pushGlint = orig;
    const spr = G.sprites.get('wolf_side');
    const out = { none, r, l, blink, wx: wx0, wy: wy0, off, n, blinks, color: G.PAL.lyellow, eyeR: null, eyeL: null };
    // 스프라이트의 실제 눈 픽셀(glow 색)과 같은 자리인지: 프레임 0의 (18,4)
    const px = spr.canvas.getContext('2d').getImageData(18, 4, 1, 1).data;
    out.eyePx = [px[0], px[1], px[2], px[3]];
    out.ax = spr.ax; out.ay = spr.ay; out.fw = spr.fw;
    g.clearAnimals();
    return out;
  });
  if (eye) {
    const glow = [parseInt(await ev(() => G.PAL.glow.slice(1, 3)), 16), parseInt(await ev(() => G.PAL.glow.slice(3, 5)), 16), parseInt(await ev(() => G.PAL.glow.slice(5, 7)), 16)];
    check('늑대가 없으면 눈빛 없음 · 있으면 프레임마다 노란 점 1개', eye.none === 0 && eye.r.length === 1 && eye.l.length === 1 && eye.r[0][2] === eye.color, { none: eye.none, r: eye.r, l: eye.l });
    check('눈빛 위치 = 스프라이트 눈 픽셀(오른쪽 x+6, 왼쪽 x−7, y−12; 반전 고려)', eye.r[0][0] === eye.wx + 6 && eye.r[0][1] === eye.wy - 12 && eye.l[0][0] === eye.wx - 7 && eye.l[0][1] === eye.wy - 12
      && eye.fw === 24 && eye.ax === 12 && eye.ay === 16 && eye.eyePx[3] === 255 && Math.abs(eye.eyePx[0] - glow[0]) < 3 && Math.abs(eye.eyePx[1] - glow[1]) < 3 && Math.abs(eye.eyePx[2] - glow[2]) < 3, eye);
    check('가끔 깜빡임(12초에 2~4번, 꺼진 프레임 1~8%)', eye.blink === 0 && eye.blinks >= 2 && eye.blinks <= 4 && eye.off / eye.n > 0.01 && eye.off / eye.n < 0.08, { blinks: eye.blinks, off: eye.off, n: eye.n });
  } else console.log('  (참고) G.world.pushGlint 가 없어 늑대 눈빛 확인은 건너뜀');

  // 새벽이면 걸어 나가 사라진다 · 숨은 플레이어는 못 찾는다(은신처 검사에서) · 집에 들어가면 떠난다
  const dawn = await ev(() => {
    const g = G.debug.game;
    G.debug.night();
    G.debug.spawn('wolf', -140, 0);
    g.step(0.5);
    g.setTime(6.2);
    g.step(0.3);
    const w = G.game.animals.find((a) => a.kind === 'wolf');
    const st = w && { state: w.state, fast: w.fast };
    g.step(16);
    return { st, gone: !G.game.animals.some((a) => a.kind === 'wolf'), dark: G.time.darkness() };
  });
  check('새벽(어둠 ≤ 0.8)이면 걸어 나가 사라짐', dawn.st && dawn.st.state === 'leave' && dawn.st.fast === false && dawn.gone && dawn.dark <= 0.8, dawn);

  const indoor = await ev(() => {
    const g = G.debug.game;
    G.debug.night();
    const d = G.world.homeDoor(); g.tp(d.tx, d.ty); g.face('up', false);
    G.debug.spawn('wolf', 0, 150);
    g.step(0.2);
    const had = G.game.animals.some((a) => a.kind === 'wolf');
    T.tap('act');
    return { had };
  });
  await waitFor(() => G.world.cur === 'home', 5000); await settle();
  check('집에 들어가면 늑대는 떠남', indoor.had && !(await ev(() => G.game.animals.some((a) => a.kind === 'wolf'))) && (await ev(() => G.debug.game.wolfCd())) >= 29);
  await ev(() => { G.debug.game.setTime(10); const e = G.world.homeExit(); G.debug.game.tp(e.tx, e.ty - 1); G.debug.game.face('down'); T.tap('act'); });
  await waitFor(() => G.world.cur === 'island', 5000); await settle();
});

/* ───────── 14. 은신처·발자국·2칸 의자 ───────── */
await run('은신처·발자국·2칸 의자', async () => {
  await fresh();
  const enter = await ev(() => {
    const g = G.debug.game;
    g.noSpawn(true); g.clearAnimals();
    const o = T.open(8); window.SPOT = o;
    g.tp(o.tx, o.ty); g.face('right');
    const hide = G.world.place('hunting_hide', o.tx + 1, o.ty);
    window.HIDE = hide;
    g.step(0.2);
    const hint = T.hint();
    const before = { x: G.game.player.x, y: G.game.player.y };
    window.BEFORE = before;
    T.tap('act'); g.step(0.3);
    const i = g.info();
    return { placed: !!hide, hint, hidden: i.hidden, same: G.game.hiddenIn === hide, frame: G.furnLook(hide).frame, hint2: i.hint, mode: G.mode,
      saved: { x: G.state.player.x, y: G.state.player.y }, before, petD: Math.hypot(i.pet.x - before.x, i.pet.y - before.y) };
  });
  check('은신처 힌트 = 숨기', enter.placed && enter.hint === '숨기', enter.hint);
  check('act → G.game.hiddenIn = 은신처, 가구는 눈 보이는 프레임(1), 힌트 나오기', enter.hidden && enter.same && enter.frame === 1 && enter.hint2 === '나오기' && enter.mode === 'play', enter);
  check('숨은 동안 저장 좌표는 은신처 앞자리(숨은 상태는 저장 안 함)', enter.saved.x === enter.before.x && enter.saved.y === enter.before.y && !(await ev(() => { G.save(); const r = G.readSave(); return JSON.stringify(r).includes('hidden') || r.player.x !== BEFORE.x; })), enter.saved);

  // 숨어 있으면 가까이 있어도 달아나지 않는다
  const calm = await ev(() => {
    const g = G.debug.game;
    const hx = HIDE.tx * 16 + 8, hy = HIDE.ty * 16 + 8;
    G.debug.spawn('rabbit', 34, 6);
    G.debug.spawn('deer', 44, -14);
    let fled = false, far = 0;
    for (let i = 0; i < 40; i++) {
      g.step(0.1);
      for (const a of G.game.animals) { if (a.state === 'flee') fled = true; far = Math.max(far, Math.hypot(a.x - hx, a.y - hy)); }
    }
    const pet = g.info().pet;
    return { fled, far, n: G.game.animals.length, pet: pet.state, petD: Math.hypot(pet.x - BEFORE.x, pet.y - BEFORE.y), alert: pet.alert };
  });
  check('숨으면 30~40px 곁의 토끼·사슴도 도망가지 않음(4초)', !calm.fled && calm.n === 2 && calm.far < 110, calm);
  check('반려동물은 은신처 옆에 조용히 앉음', calm.pet === 'sit' && calm.petD < 40 && calm.alert === null, calm);

  // 멀리 있던 사슴이 은신처 둘레(5칸 안)로 다가온다
  const lure = await ev(() => {
    const g = G.debug.game;
    g.clearAnimals();
    const hx = HIDE.tx * 16 + 8, hy = HIDE.ty * 16 + 8;
    const tries = [];
    // 은신처에서 9칸쯤 떨어진, 사슴이 살 수 있는(풀밭·숲) 빈 자리 3곳
    const spots = [];
    for (let k = 0; k < 12 && spots.length < 3; k++) {
      const a = k * Math.PI / 6, dx = Math.round(Math.cos(a) * 150), dy = Math.round(Math.sin(a) * 150);
      const x = G.game.player.x + dx, y = G.game.player.y + dy;
      const t = G.world.tile(Math.floor(x / 16), Math.floor((y - 4) / 16));
      if ((t === G.T.GRASS || t === G.T.FOREST) && !G.world.blocked(x, y - 4, 6)) spots.push([dx, dy]);
    }
    for (const [dx, dy] of spots) {
      g.clearAnimals();
      G.debug.spawn('deer', dx, dy);
      const d0 = Math.hypot(G.game.animals[0].x - hx, G.game.animals[0].y - hy);
      let min = d0, t = 0, fled = false;
      while (t < 90 && min > 80) { g.step(0.25); t += 0.25; const a = G.game.animals[0]; min = Math.min(min, Math.hypot(a.x - hx, a.y - hy)); if (a.state === 'flee') fled = true; }
      tries.push({ d0: Math.round(d0), min: Math.round(min), t, fled });
      if (min <= 80) break;
    }
    g.setTime(10);
    return tries;
  });
  check('숨어 기다리면 9칸 밖 사슴이 5칸(80px) 안으로 다가옴', lure.some((x) => x.min <= 80 && !x.fled), lure);

  // 숨은 채 활: 방향과 상관없이 가장 가까운 동물을 겨눈다
  const shot = await ev(() => {
    const g = G.debug.game;
    g.clearAnimals();
    G.inv.add('bow', 1, true);
    g.face('left', false); // 왼쪽을 보고 있어도
    G.debug.spawn('rabbit', 72, 12); // 오른쪽 비스듬한 곳의 토끼를 겨눈다(트인 자리 안)
    G.game.animals[0].t = 99;
    const h0 = G.state.stats.hunt | 0;
    T.tap('tool');
    let n = 0; while ((G.state.stats.hunt | 0) === h0 && n++ < 120) g.step(1 / 60);
    g.step(0.4);
    return { hunt: (G.state.stats.hunt | 0) - h0, hidden: g.info().hidden, left: G.game.animals.length, meat: G.state.inv.meat_raw | 0 };
  });
  check('숨은 채 tool → 등 뒤쪽 토끼도 자동 조준으로 맞음, 계속 숨어 있음', shot.hunt === 1 && shot.hidden && shot.left === 0 && shot.meat >= 1, shot);

  // 늑대도 숨은 플레이어는 못 찾는다
  const wolf = await ev(() => {
    const g = G.debug.game;
    G.debug.night(); T.toasts.length = 0;
    const e0 = G.state.player.energy;
    G.debug.spawn('wolf', 60, 0);
    let stalk = false;
    for (let i = 0; i < 80; i++) { g.step(0.1); G.debug.night(); const w = G.game.animals.find((a) => a.kind === 'wolf'); if (w && w.state === 'stalk') stalk = true; }
    const r = { stalk, scared: T.toasts.some((x) => x.includes('늑대')), lost: e0 - G.state.player.energy };
    g.clearAnimals(); g.setTime(10);
    return r;
  });
  check('숨어 있으면 늑대가 따라오지도 놀라게 하지도 못함', !wolf.stalk && !wolf.scared && wolf.lost < 0.01, wolf);

  // 이동 입력으로 나오면 원위치, 동물은 다시 알아챈다
  const leave = await ev(() => {
    const g = G.debug.game;
    G.input.setStick(-1, 0); g.step(1 / 60); G.input.setStick(0, 0);
    const p = G.game.player;
    const r = { hidden: g.info().hidden, hiddenIn: G.game.hiddenIn, frame: G.furnLook(HIDE).frame, dx: p.x - BEFORE.x, dy: p.y - BEFORE.y, blocked: G.world.blocked(p.x, p.y - 5, 5) };
    g.tpx(BEFORE.x, BEFORE.y); g.face('right');
    G.debug.spawn('rabbit', 0, -26); // 트인 자리 안, 감지 거리(44px × 0.8) 안쪽
    g.step(0.5);
    r.flee = G.game.animals[0].state;
    g.clearAnimals();
    // cancel 로도 나온다
    g.step(0.3); T.tap('act'); g.step(0.4);
    r.again = g.info().hidden;
    T.tap('cancel'); g.step(0.1);
    r.cancel = g.info().hidden;
    r.back = Math.hypot(G.game.player.x - BEFORE.x, G.game.player.y - BEFORE.y);
    // 숨어 있던 은신처를 거둬 가도 안전하게 밖으로
    T.tap('act'); g.step(0.4);
    const was = g.info().hidden;
    G.world.unplace(HIDE); g.step(0.1);
    r.unplaced = was && !g.info().hidden && !G.world.blocked(G.game.player.x, G.game.player.y - 5, 5);
    return r;
  });
  check('이동 입력으로 나옴 → 들어가기 전 자리(원위치), hiddenIn null, 프레임 0', leave.hidden === false && leave.hiddenIn === null && leave.frame === 0 && Math.abs(leave.dx) < 1.5 && Math.abs(leave.dy) < 1.5 && !leave.blocked, leave);
  check('나오면 동물이 다시 달아남 · cancel 로도 나옴 · 은신처를 거둬도 안전', leave.flee === 'flee' && leave.again === true && leave.cancel === false && leave.back < 1.5 && leave.unplaced, leave);

  // 발자국
  const tr = await ev(() => {
    const g = G.debug.game;
    g.clearAnimals(); g.clearTracks();
    const out = {};
    const runFor = (kind, sec) => {
      g.clearAnimals(); g.clearTracks();
      G.debug.spawn(kind, 40, 0);
      const a = G.game.animals[0];
      const x0 = a.x, y0 = a.y;
      let path = 0, px = a.x, py = a.y;
      for (let i = 0; i < sec * 20; i++) { a.state = 'flee'; a.t = 1; g.step(0.05); path += Math.hypot(a.x - px, a.y - py); px = a.x; py = a.y; }
      const t = G.game.tracks;
      return { n: t.length, path: Math.round(path), frames: [...new Set(t.map((k) => k.f))], water: t.some((k) => G.world.isWater(Math.floor(k.x / 16), Math.floor(k.y / 16))) };
    };
    out.deer = runFor('deer', 2);
    out.boar = runFor('boar', 2);
    out.rabbit = runFor('rabbit', 2);
    out.pheasant = runFor('pheasant', 2);
    out.duck = runFor('duck', 2);
    G.debug.night();
    g.clearAnimals(); g.clearTracks();
    G.debug.spawn('wolf', 110, 0); // 기척을 느끼는 거리 안: 노려보다가 걸어온다
    for (let i = 0; i < 60; i++) { g.step(0.1); G.debug.night(); }
    out.wolf = { n: G.game.tracks.length, frames: [...new Set(G.game.tracks.map((k) => k.f))] };
    g.setTime(10);
    // 상한 80개
    g.clearAnimals(); g.clearTracks();
    for (let k = 0; k < 6; k++) G.debug.spawn('deer', 40 + k * 8, k * 10 - 20);
    let max = 0;
    for (let i = 0; i < 200; i++) { for (const a of G.game.animals) { a.state = 'flee'; a.t = 1; } g.step(0.05); max = Math.max(max, G.game.tracks.length); }
    out.max = max;
    // 25초에 걸쳐 흐려져 사라진다
    g.clearAnimals();
    const ages = G.game.tracks.map((t) => t.t);
    out.oldest = Math.max(...ages);
    g.step(23.5); // 가장 오래된 것부터 25초가 차서 사라지기 시작
    out.mid = G.game.tracks.length;
    g.step(3);
    out.end = G.game.tracks.length;
    return out;
  });
  const per = (o) => o.path / Math.max(1, o.n);
  check('사슴·멧돼지는 발굽(프레임 1) 발자국, 약 14px마다', tr.deer.n >= 5 && tr.deer.frames.join() === '1' && per(tr.deer) > 11 && per(tr.deer) < 20 && tr.boar.n >= 4 && tr.boar.frames.join() === '1', { deer: tr.deer, boar: tr.boar });
  check('토끼·늑대는 발바닥(프레임 0), 꿩·오리는 안 남김, 물에는 없음', tr.rabbit.n >= 4 && tr.rabbit.frames.join() === '0' && tr.wolf.n >= 3 && tr.wolf.frames.join() === '0' && tr.pheasant.n === 0 && tr.duck.n === 0 && !tr.deer.water && !tr.rabbit.water, { rabbit: tr.rabbit, wolf: tr.wolf, pheasant: tr.pheasant.n, duck: tr.duck.n });
  check('발자국은 최대 80개(오래된 것부터 제거)', tr.max === 80, tr.max);
  check('25초 뒤에는 모두 사라짐', tr.oldest < 25 && tr.mid > 0 && tr.mid < 80 && tr.end === 0, { oldest: tr.oldest, mid: tr.mid, end: tr.end });

  // 2칸 의자: 다가간 쪽 칸에 앉는다
  for (const id of ['log_bench', 'swing']) {
    const seat = await ev((id) => {
      const g = G.debug.game, o = SPOT;
      g.tp(o.tx, o.ty); g.step(0.2);
      const b = G.world.place(id, o.tx + 3, o.ty);
      if (!b) return null;
      const out = { w: G.FURN[id].w };
      // 벤치는 각 칸 가운데, 그네는 발판이 가운데에 매달려 있어 가운데 쪽으로 4px씩 모아 앉고 3px 더 높다
      const sw = id === 'swing';
      const wantL = b.tx * 16 + (sw ? 12 : 8), wantR = b.tx * 16 + (sw ? 20 : 24), wantY = (b.ty + 1) * 16 - (sw ? 10 : 7);
      // 왼쪽 칸 아래에서
      g.tp(b.tx, b.ty + 1); g.face('up');
      out.hintL = T.hint();
      T.tap('act'); g.step(0.2);
      out.left = { sit: g.info().player.sit, x: G.game.player.x, want: wantL, y: G.game.player.y, wantY };
      const e0 = G.state.player.energy = 50; g.step(2);
      out.rest = G.state.player.energy - e0;
      G.input.setStick(0, 1); g.step(0.3); G.input.setStick(0, 0);
      // 오른쪽 칸 아래에서
      g.tp(b.tx + 1, b.ty + 1); g.face('up');
      T.tap('act'); g.step(0.2);
      out.right = { sit: g.info().player.sit, x: G.game.player.x, want: wantR };
      G.input.setStick(0, 1); g.step(0.3); G.input.setStick(0, 0);
      // 옆(오른쪽 끝)에서 다가가면 가까운 오른쪽 칸
      g.tp(b.tx + 2, b.ty); g.face('left');
      out.hintS = T.hint();
      T.tap('act'); g.step(0.2);
      out.side = { sit: g.info().player.sit, x: G.game.player.x, want: wantR };
      G.input.setStick(1, 0); g.step(0.3); G.input.setStick(0, 0);
      out.up = { sit: g.info().player.sit, blocked: G.world.blocked(G.game.player.x, G.game.player.y - 5, 5) };
      G.world.unplace(b);
      return out;
    }, id);
    const nm = id === 'swing' ? '그네' : '통나무 벤치';
    check(nm + '(2칸): 왼쪽에서 다가가면 왼쪽 칸, 오른쪽에서는 오른쪽 칸에 앉음', !!seat && seat.w === 2 && seat.hintL === '앉기' && seat.left.sit && seat.left.x === seat.left.want && seat.left.y === seat.left.wantY && seat.right.sit && seat.right.x === seat.right.want, seat);
    check(nm + ': 옆에서 다가가면 가까운 칸, 앉으면 기력 회복, 일어나면 안 낌', !!seat && seat.hintS === '앉기' && seat.side.sit && seat.side.x === seat.side.want && Math.abs(seat.rest - 3) < 0.3 && seat.up.sit === false && !seat.up.blocked, seat);
  }

  // G.debug.spawn 은 새 동물 모두 가능
  const dbg = await ev(() => {
    const g = G.debug.game; g.clearAnimals();
    const r = ['wolf', 'deer', 'duck'].map((k) => { const a = G.debug.spawn(k, 50, 10); return a && a.kind === k && Math.abs(a.x - (G.game.player.x + 50)) < 0.01; });
    const n = G.game.animals.length;
    const bad = G.debug.spawn('dragon', 0, 0);
    g.clearAnimals(); g.noSpawn(false);
    return { r, n, bad };
  });
  check("G.debug.spawn('wolf'|'deer'|'duck', dx, dy)", dbg.r.every(Boolean) && dbg.n === 3 && dbg.bad === null, dbg);
});

/* ───────── 10. 연속 플레이 시뮬레이션 ───────── */
await run('연속 플레이 30초(실시간) + 가속 시뮬레이션', async () => {
  await fresh();
  await ev(() => { G.debug.game.giveAll(); });
  const errBefore = errors.length;
  // 실시간 30초: 진짜 키 입력으로 돌아다니며 이것저것 누른다
  const keys = ['KeyD', 'KeyS', 'KeyA', 'KeyW'];
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < 30000) {
    const k = keys[(Math.random() * 4) | 0];
    await page.keyboard.down(k);
    await page.waitForTimeout(250 + Math.random() * 500);
    if (i % 2 === 0) { await page.keyboard.down('Space'); await page.waitForTimeout(120 + Math.random() * 500); await page.keyboard.up('Space'); }
    if (i % 3 === 0) { await page.keyboard.press('KeyF'); }
    await page.keyboard.up(k);
    // 떠 있는 확인창·패널은 닫는다(요리 패널, 잠자기 확인 등). 확인창은 절반쯤 수락
    await ev((yes) => {
      if (T.confirms.length && yes) { const b = document.querySelector('.cf-yes'); if (b && b.offsetParent !== null) b.click(); }
      T.confirms.length = 0;
      if (G.mode === 'panel' && G.debug.ui && G.debug.ui.close) G.debug.ui.close();
      if (G.mode === 'panel' || G.mode === 'build') G.setMode('play');
    }, i % 4 === 1);
    i++;
  }
  await settle();
  if ((await ev(() => G.mode)) === 'title') { check('실시간 플레이 중 타이틀로 튕기지 않음', false); await fresh(); await ev(() => G.debug.game.giveAll()); }
  const st = await ev(() => ({ mode: G.mode, info: G.debug.game.info(), s: T.snap() }));
  check('실시간 30초 동안 콘솔 에러 0건', errors.length === errBefore, errors.slice(errBefore, errBefore + 5));
  check('끝난 뒤에도 정상 상태', ['play', 'fishing'].includes(st.mode) && isFinite(st.info.player.x) && isFinite(st.info.pet.x), { mode: st.mode, map: st.info.map, animals: st.info.animals.length });

  // 가속 3분: 무작위 입력
  const errBefore2 = errors.length;
  await ev(() => {
    const g = G.debug.game;
    if (G.mode !== 'play') G.setMode('play');
    G.state.pet.affection = Math.max(G.state.pet.affection, 30); // 물어 오기·기척 알림 경로도 함께 돈다
    let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let k = 0; k < 360; k++) {
      const a = rnd() * 6.283;
      G.input.setStick(rnd() < 0.2 ? 0 : Math.cos(a), rnd() < 0.2 ? 0 : Math.sin(a));
      if (rnd() < 0.6) G.input.press('act');
      if (rnd() < 0.3) G.input.press('tool');
      g.step(0.25);
      G.input.release('act'); G.input.release('tool');
      if (rnd() < 0.1) { G.input.press('cancel'); g.step(0.05); G.input.release('cancel'); }
      g.step(0.25);
      // 확인창은 절반쯤 수락
      while (T.confirms.length) { const c = T.confirms.shift(); if (rnd() < 0.5) c.onYes(); }
      if (G.mode === 'panel' || G.mode === 'build' || G.mode === 'cut') G.setMode('play');
      G.state.player.energy = Math.max(G.state.player.energy, 30);
    }
    G.input.setStick(0, 0);
  });
  await page.waitForTimeout(300);
  await settle();
  const st2 = await ev(() => ({ mode: G.mode, info: G.debug.game.info(), s: T.snap(), missing: G.sprites.missing() }));
  check('가속 3분 동안 콘솔 에러 0건', errors.length === errBefore2, errors.slice(errBefore2, errBefore2 + 5));
  check('좌표·수치가 모두 유한', [st2.info.player.x, st2.info.player.y, st2.info.pet.x, st2.info.pet.y, st2.s.energy, st2.s.hunger, st2.s.min].every(Number.isFinite), st2.s);
  check('플레이어가 막힌 칸에 끼지 않음', !(await ev(() => { const i = G.debug.game.info(); return !i.player.sit && G.world.blocked(i.player.x, i.player.y - 5, 5); })));
  console.log('  (참고) 3분 뒤 통계:', JSON.stringify(st2.s.stats), '| 동물', st2.info.animals.length, '| 누락 스프라이트', st2.missing.length);
});

/* ───────── 결과 ───────── */
const fail = results.filter((r) => !r.ok);
console.log('\n════ 결과: ' + (results.length - fail.length) + '/' + results.length + ' 통과 ════');
for (const f of fail) console.log('  실패: [' + f.group + '] ' + f.name + (f.detail !== undefined ? ' → ' + JSON.stringify(f.detail) : ''));
const uniq = [...new Set(errors)];
console.log('콘솔 에러 총 ' + errors.length + '건' + (uniq.length ? ':' : ''));
for (const e of uniq.slice(0, 15)) console.log('  ' + e.slice(0, 300));
await browser.close();
process.exit(fail.length ? 1 : 0);
