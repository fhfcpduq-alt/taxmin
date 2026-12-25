// 월드 섹터 2차 자동 검수 (유리병 편지(1·2·3·5일째에 하나씩)·가구 상태별 모습·빛 목록·spawnPoint nearPond + 1차 월드 회귀)
// 사용: node tools/test_world2.mjs [--seeds]   (--seeds: 다른 시드 여러 개로 유리병 배치 조건도 확인)
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = pathToFileURL(path.join(root, 'index.html')).href;
const args = process.argv.slice(2);

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
// (willReadFrequently 경고는 이 검수의 pushGlint 픽셀 읽기 때문에 나는 것 — 게임 코드는 getImageData를 쓰지 않는다)
const allowed = (t) => /\[sprites\] 없음/.test(t) || /ERR_TUNNEL_CONNECTION_FAILED|cdn\.jsdelivr/.test(t) || /willReadFrequently/.test(t);
page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !allowed(m.text())) errors.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
await page.route('**/cdn.jsdelivr.net/**', (r) => { const f = path.join(root, 'fonts', path.basename(new URL(r.request().url()).pathname)); r.fulfill({ path: f, contentType: 'font/woff2' }).catch(() => r.abort()); });

let fails = 0, group = '';
function check(name, ok, detail) {
  if (!ok) fails++;
  console.log((ok ? '  ok   ' : '  FAIL ') + name + (detail !== undefined ? '  → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''));
}
const sec = (t) => { group = t; console.log('\n■ ' + t); };
const ev = (fn, arg) => page.evaluate(fn, arg);
const wait = (ms) => page.waitForTimeout(ms);

async function load() {
  await page.goto(url);
  await wait(500);
  await ev(() => {
    const TS = 16;
    const H = (window.H = {
      door: () => G.world.homeDoor(),
      /* 월드의 공개 API만으로 문에서 걸어갈 수 있는 칸을 구한다(디버그 훅과 독립) */
      reach() {
        const m = G.world.map, d = H.door(), hr = G.world.homeRect();
        const walk = (x, y) => {
          const t = G.world.tile(x, y);
          if (t !== G.T.SAND && t !== G.T.GRASS && t !== G.T.FOREST && t !== G.T.ROCK) return false;
          const nd = G.world.nodeAt(x, y);
          if (nd && G.NODES[nd.type].solid) return false;
          const f = G.world.placedAt(x, y);
          if (f && G.FURN[f.id].solid) return false;
          if (x >= hr.tx && x < hr.tx + hr.w && y >= hr.ty && y < hr.ty + hr.h) return false;
          return true;
        };
        const seen = new Set([d.tx + ',' + d.ty]), q = [[d.tx, d.ty]];
        for (let h = 0; h < q.length; h++) {
          const [x, y] = q[h];
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const k = (x + dx) + ',' + (y + dy);
            if (x + dx < 0 || y + dy < 0 || x + dx >= m.w || y + dy >= m.h || seen.has(k) || !walk(x + dx, y + dy)) continue;
            seen.add(k); q.push([x + dx, y + dy]);
          }
        }
        return seen;
      },
      bottleInfo() {
        const d = H.door(), bs = G.debug.world.bottles(), sites = G.debug.world.bottleSites(), r = H.reach();
        const names = Object.keys(G.T);
        let minPair = 1e9;
        for (let i = 0; i < sites.length; i++) for (let j = i + 1; j < sites.length; j++) minPair = Math.min(minPair, Math.hypot(sites[i].tx - sites[j].tx, sites[i].ty - sites[j].ty));
        const dd = sites.map((b) => Math.hypot(b.tx - d.tx, b.ty - d.ty));
        return {
          bs, sites, minPair: +minPair.toFixed(2),
          minDoor: +Math.min(...dd).toFixed(2),
          sorted: dd.every((v, i) => i === 0 || dd[i - 1] <= v),
          siteReach: sites.map((b) => r.has(b.tx + ',' + b.ty)),
          siteFree: sites.map((b) => { const n = G.world.nodeAt(b.tx, b.ty); return !n || n.type === 'bottle'; }),
          reach: bs.map((b) => r.has(b.tx + ',' + b.ty)),
          reach2: bs.map((b) => G.debug.world.reachable(b.tx, b.ty)),
          ground: sites.map((b) => names.find((k) => G.T[k] === G.world.tile(b.tx, b.ty))),
          nodeOK: bs.map((b) => { const n = G.world.nodeAt(b.tx, b.ty); return !!n && n.type === 'bottle' && G.world.nodes.filter((q) => q.tx === b.tx && q.ty === b.ty).length === 1; }),
          nodeCount: G.world.nodes.filter((n) => n.type === 'bottle').length,
        };
      },
      /* bottle:arrived 이벤트 기록 */
      arrived: [],
      live: () => G.debug.world.bottles().length,
      /* 문 근처에서 가구를 놓을 수 있는 칸 */
      spot(id, ox, oy) {
        const d = H.door();
        for (let r = 0; r < 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          const x = d.tx + (ox || 3) + dx, y = d.ty + (oy || 2) + dy;
          if (G.world.canPlace(id, x, y)) return [x, y];
        }
        return null;
      },
      put(id, ox, oy) { const s = H.spot(id, ox, oy); return s ? G.world.place(id, s[0], s[1]) : null; },
      /* 가구 칸 근처(위쪽 포함)에 있는 파티클 수 */
      parts(o, type) {
        const def = G.FURN[o.id];
        return G.world.fx.list.filter((p) => p.t === type && p.x > o.tx * TS - 14 && p.x < (o.tx + def.w) * TS + 14 && p.y > o.ty * TS - 70 && p.y < (o.ty + def.h) * TS + 4).length;
      },
      lit: (o) => G.debug.world.lights().some((l) => l.id === o.id && l.tx === o.tx && l.ty === o.ty),
      /* 스프라이트 그리기 기록 */
      spy() {
        if (H.log) { H.log.length = 0; return; }
        H.log = [];
        const orig = G.sprites.draw;
        G.sprites.draw = function (c, name, x, y, fr) { if (name.indexOf('f_') === 0) H.log.push(name + ':' + (fr | 0)); return orig.apply(this, arguments); };
      },
      drawn: (name) => [...new Set(H.log.filter((s) => s.split(':')[0] === name))].sort(),
      night() { G.state.time.minutes = 22 * 60; },
    });
    G.bus.on('bottle:arrived', (e) => H.arrived.push(e));
  });
}

/* ───────── 유리병 ───────── */
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clean = async () => { await load(); await ev(() => { try { localStorage.clear(); } catch (e) {} }); await load(); };
await clean();
await ev(() => G.debug.start({ petKind: 'dog' }));
await wait(300);

sec('유리병 편지: 자리 4곳');
let info = await ev(() => H.bottleInfo());
const sites = info.sites;
check('자리는 4곳', sites.length === 4, sites);
check('캠프 문에서 18칸 이상', info.minDoor >= 18, info.minDoor);
check('서로 15칸 이상', info.minPair >= 15, info.minPair);
check('문에서 가까운 순으로 정렬, 등장일 1·2·3·5', info.sorted && sites.map((b) => b.day).join() === '1,2,3,5', sites.map((b) => b.slot + ':' + b.day));
check('네 자리 모두 문에서 걸어서 도달(공개 API BFS)', info.siteReach.every(Boolean), info.siteReach);
check('모래·풀·바위 바닥 위', info.ground.every((g) => ['SAND', 'GRASS', 'ROCK'].includes(g)), info.ground);
check('네 자리 모두 다른 노드와 겹치지 않는다', info.siteFree.every(Boolean), info.siteFree);
check('북·동·서·바위 자리가 하나씩', sites.map((b) => b.slot).sort().join() === 'east,north,rock,west');

sec('유리병 편지: 1·2·3·5일째에 하나씩');
check('새 게임 1일째에는 1개만(가장 가까운 자리), 이벤트 없음', info.bs.length === 1 && info.nodeCount === 1 && same(info.bs[0], { tx: sites[0].tx, ty: sites[0].ty }) && (await ev(() => H.arrived.length)) === 0, info.bs);
check('놓인 병은 nodeAt으로 잡히고 도달 가능, 길을 막지 않는다', info.nodeOK.every(Boolean) && info.reach.every(Boolean) && info.reach2.every(Boolean) && (await ev(() => G.debug.world.bottles().every((b) => !G.world.blocked(b.tx * 16 + 8, b.ty * 16 + 8, 5)))));
const seq = await ev(() => {
  const out = [];
  for (let i = 0; i < 6; i++) { const n0 = H.arrived.length; G.time.nextDay(); out.push({ day: G.state.time.day, live: H.live(), ev: H.arrived.slice(n0) }); }
  return out;
});
check('2·3·5일째 아침에 하나씩 늘어난다(4·6·7일째는 그대로)', seq.map((q) => q.day + ':' + q.live).join() === '2:2,3:3,4:3,5:4,6:4,7:4', seq.map((q) => q.day + ':' + q.live));
check('bottle:arrived는 2·3·5일째에 한 번씩(모두 3번)', seq.map((q) => q.ev.length).join() === '1,1,0,1,0,0', seq.map((q) => q.ev.length));
check('이벤트 좌표 = 그날 나타난 자리', same(seq[0].ev[0], { tx: sites[1].tx, ty: sites[1].ty }) && same(seq[1].ev[0], { tx: sites[2].tx, ty: sites[2].ty }) && same(seq[3].ev[0], { tx: sites[3].tx, ty: sites[3].ty }), [seq[0].ev, seq[1].ev, seq[3].ev]);
info = await ev(() => H.bottleInfo());
check('4개가 다 나오면 제자리·겹침 없음·도달 가능', same(info.bs, sites.map((b) => ({ tx: b.tx, ty: b.ty }))) && info.nodeOK.every(Boolean) && info.reach.every(Boolean), info.bs);

sec('유리병 편지: 시드가 같으면 위치가 같다');
await ev(() => G.debug.start({ petKind: 'cat' }));
await wait(200);
check('새 게임을 다시 시작해도 같은 4곳, 다시 1개부터', same(await ev(() => G.debug.world.bottleSites()), sites) && (await ev(() => H.live())) === 1);
await load();
check('타이틀 화면의 섬에도 같은 자리(1개)', same(await ev(() => G.debug.world.bottleSites()), sites) && same(await ev(() => G.debug.world.bottles()), [{ tx: sites[0].tx, ty: sites[0].ty }]));
await ev(() => G.debug.start({ petKind: 'dog' }));
await wait(200);
check('페이지를 새로 열어도 같은 4곳', same(await ev(() => G.debug.world.bottleSites()), sites));

sec('유리병 편지: 줍기 → 저장 → 새로고침 → 이어하기');
await clean();
await ev(() => G.debug.start({ petKind: 'dog' }));
await wait(200);
const picked = await ev(() => {
  const b = G.debug.world.bottles()[0], nd = G.world.nodeAt(b.tx, b.ty);
  G.world.harvestNode(nd);
  if (G.blueprints) G.blueprints.find();
  return { b, left: H.live(), res: G.state.res[b.tx + ',' + b.ty], at: !!G.world.nodeAt(b.tx, b.ty) };
});
check('1일째 병을 주우면 0개 남는다', picked.left === 0 && !picked.at, picked);
check('state.res에 다시 안 생기는 값으로 기록', typeof picked.res === 'number' && picked.res > 100000, picked.res);
let st2 = await ev(() => { const n0 = H.arrived.length; G.time.nextDay(); const r = { live: G.debug.world.bottles(), ev: H.arrived.length - n0 }; G.save(); return r; });
check('2일째: 둘째 병만 나타나고 주운 병은 돌아오지 않는다', st2.live.length === 1 && same(st2.live[0], { tx: sites[1].tx, ty: sites[1].ty }) && st2.ev === 1, st2);
await load();
check('저장이 있다', await ev(() => G.hasSave()));
await ev(() => G.continue());
await wait(300);
info = await ev(() => H.bottleInfo());
check('이어하기 후에도 그대로 1개(이벤트 없음)', info.bs.length === 1 && info.nodeCount === 1 && same(info.bs[0], { tx: sites[1].tx, ty: sites[1].ty }) && (await ev(() => H.arrived.length)) === 0, info.bs);
check('주운 자리는 비어 있다', !(await ev((b) => !!G.world.nodeAt(b.tx, b.ty), picked.b)));
const days = await ev(() => { const d0 = G.state.time.day; for (let i = 0; i < 12; i++) G.time.nextDay(); return { d: G.state.time.day - d0, n: H.live(), nodes: G.world.nodes.filter((n) => n.type === 'bottle').length, ev: H.arrived.length }; });
check('12일 더 지나면 나머지 3개만(주운 병은 재등장 없음, 이벤트 2번)', days.d === 12 && days.n === 3 && days.nodes === 3 && days.ev === 2, days);
await ev(() => G.save());
await load();
await ev(() => G.continue());
await wait(200);
check('다시 새로고침·이어하기 후에도 3개', (await ev(() => H.live())) === 3 && (await ev(() => H.arrived.length)) === 0);
const all4 = await ev(() => {
  for (const b of G.debug.world.bottles()) G.world.harvestNode(G.world.nodeAt(b.tx, b.ty));
  for (let i = 0; i < 4; i++) G.time.nextDay();
  G.save();
  return { n: H.live(), ev: H.arrived.length };
});
await load();
await ev(() => G.continue());
await wait(200);
check('4개 모두 주우면 날이 지나도·이어하기 후에도 0개', all4.n === 0 && all4.ev === 0 && (await ev(() => H.live())) === 0, all4);

sec('유리병 편지: 옛 저장(유리병이 없던 때) 이어하기');
await clean();
await ev(() => G.debug.start({ petKind: 'dog' }));
await wait(200);
await ev(() => { G.state.time.day = 3; G.save(); });
await load();
await ev(() => G.continue());
await wait(300);
check('3일째 옛 저장: 3개가 이벤트 없이 한꺼번에', (await ev(() => H.live())) === 3 && (await ev(() => H.arrived.length)) === 0, await ev(() => G.debug.world.bottles()));
st2 = await ev(() => { G.time.nextDay(); const a = { live: H.live(), ev: H.arrived.length }; G.time.nextDay(); a.live5 = H.live(); a.ev5 = H.arrived.length; return a; });
check('그 뒤 4일째는 그대로, 5일째에 넷째 병 + 이벤트 1번', st2.live === 3 && st2.ev === 0 && st2.live5 === 4 && st2.ev5 === 1, st2);
await clean();
await ev(() => G.debug.start({ petKind: 'dog' }));
await wait(200);
const old = await ev(() => {
  const s = G.debug.world.bottleSites();
  // 5일째 옛 저장 흉내: 유리병 자리 0에 통나무 의자, 자리 2에 표류 상자가 이미 놓여 있다
  G.state.time.day = 5;
  G.state.placed.island.push({ id: 'log_seat', tx: s[0].tx, ty: s[0].ty });
  G.state.res._c = [[s[2].tx, s[2].ty]];
  G.save();
  return s;
});
await load();
await ev(() => G.continue());
await wait(300);
info = await ev(() => H.bottleInfo());
const moved0 = info.bs.find((b) => Math.hypot(b.tx - old[0].tx, b.ty - old[0].ty) <= 2.9 && !(b.tx === old[0].tx && b.ty === old[0].ty));
const moved2 = info.bs.find((b) => Math.hypot(b.tx - old[2].tx, b.ty - old[2].ty) <= 2.9 && !(b.tx === old[2].tx && b.ty === old[2].ty));
check('5일째 옛 저장: 4개가 이벤트 없이 한꺼번에 나타난다', info.bs.length === 4 && (await ev(() => H.arrived.length)) === 0, info.bs);
check('가구가 있던 자리의 병은 옆 빈칸으로', !!moved0, moved0);
check('상자가 있던 자리의 병도 옆 빈칸으로', !!moved2, moved2);
check('가구·상자는 그대로', await ev((s) => !!G.world.placedAt(s[0].tx, s[0].ty) && G.world.nodeAt(s[2].tx, s[2].ty).type === 'crate', old));
check('옮겨진 병도 겹치지 않고 도달 가능', info.nodeOK.every(Boolean) && info.reach.every(Boolean), info.bs);
const mv = await ev(({ b, site }) => {
  G.world.harvestNode(G.world.nodeAt(b.tx, b.ty));
  const k = site.tx + ',' + site.ty;
  const r = { res: G.state.res[k], n: H.live() };
  G.world.unplace(G.world.placedAt(site.tx, site.ty)); // 가구를 치워도
  for (let i = 0; i < 3; i++) G.time.nextDay();
  r.ev = H.arrived.length;
  G.save();
  return r;
}, { b: moved0 || info.bs[0], site: old[0] });
check('옮겨진 병을 주우면 제자리 열쇠로 영구 기록', mv.res > 100000 && mv.n === 3 && mv.ev === 0, mv);
await load();
await ev(() => G.continue());
await wait(200);
check('가구를 치우고 이어해도 그 병은 다시 안 생긴다', (await ev(() => H.live())) === 3 && !(await ev((s) => !!G.world.nodeAt(s.tx, s.ty), old[0])));

/* ───────── 가구 상태별 모습 · 빛 ───────── */
sec('불: 켜짐/꺼짐에 따른 빛·불티');
await ev(() => { try { localStorage.clear(); } catch (e) {} });
await load();
await ev(() => { G.debug.start({ petKind: 'dog' }); H.night(); H.spy(); });
await wait(200);
await ev(() => { window.fire = H.put('campfire', 3, 2); window.lamp = H.put('lantern_post', -3, 2); });
await wait(1500);
let st = await ev(() => ({ fuel: fire.fuel, lit: H.lit(fire), lamp: H.lit(lamp), emb: H.parts(fire, 'ember'), smk: H.parts(fire, 'smoke'), spr: H.drawn('f_campfire'), lights: G.debug.world.lights() }));
check('놓은 모닥불은 빛 목록에 있다', st.lit && st.lamp && st.fuel > 0, st.lights);
check('켜진 모닥불은 불티·연기를 낸다', st.emb > 0 && st.smk > 0, { emb: st.emb, smk: st.smk });
check('켜진 모닥불 스프라이트는 애니메이션', st.spr.length >= 3, st.spr);
check('fuel=0 직후(같은 틱)에도 빛 목록에서 빠진다', await ev(() => { fire.fuel = 0; return !H.lit(fire); }));
await wait(1900);
await ev(() => H.spy());
await wait(1600);
st = await ev(() => ({ lit: H.lit(fire), lamp: H.lit(lamp), emb: H.parts(fire, 'ember'), out: H.drawn('f_campfire_out'), on: H.drawn('f_campfire'), kinds: G.world.furnOfKind('fire').length, near: !!G.world.nearestOfKind('fire', fire.tx * 16, fire.ty * 16), look: G.furnLook(fire) }));
check('꺼진 불은 빛 목록에 없다(이벤트 없이 fuel=0)', !st.lit, st);
check('랜턴은 그대로 켜져 있다', st.lamp);
check('꺼진 불은 불티를 내지 않는다', st.emb === 0, st.emb);
check('꺼진 불은 f_campfire_out 프레임 0으로 그린다', st.out.join() === 'f_campfire_out:0' && st.on.length === 0, { out: st.out, on: st.on });
check('furnOfKind/nearestOfKind는 꺼진 불도 돌려준다', st.kinds === 1 && st.near);
const fed = await ev(() => { G.inv.add('wood', 1, true); const r = G.fire.add(fire); window.litNow = H.lit(fire); return r; });
check('장작을 넣은 직후(같은 틱) 빛 목록에 돌아온다', await ev(() => litNow));
await wait(1200);
st = await ev(() => ({ lit: H.lit(fire), emb: H.parts(fire, 'ember'), fuel: fire.fuel }));
check('장작을 넣으면 빛·불티가 돌아온다', fed === 'ok' && st.lit && st.emb > 0, { fed, ...st });
await ev(() => { fire.fuel = 0.5; G.time.advance(10); });
await wait(900);
check('시간이 흘러 꺼져도(fire:out) 빛 목록에서 빠진다', !(await ev(() => H.lit(fire))) && (await ev(() => fire.fuel)) === 0);
await ev(() => { G.inv.add('branch', 1, true); G.fire.add(fire); window.oven = H.put('stone_oven', 5, 4); });
await wait(1500);
st = await ev(() => ({ lit: H.lit(oven), r: (G.debug.world.lights().find((l) => l.id === 'stone_oven') || {}).r, emb: H.parts(oven, 'ember'), kinds: G.world.furnOfKind('fire').length }));
check('돌 화덕도 빛(가구 light 값)과 불티가 난다', st.lit && st.r >= 55 && st.r <= 62 && st.emb > 0 && st.kinds === 2, st);
await ev(() => { G.world.unplace(oven); });
await wait(100);
check('거두면 빛 목록에서 빠진다', !(await ev(() => H.lit(oven))));

sec('훈제소 · 덫 · 은신처');
await ev(() => { fire.fuel = 0; window.smk = H.put('smokehouse', -6, 5); window.trap = H.put('snare', 0, 5); window.hide = H.put('hunting_hide', 3, 6); });
await wait(1600);
await ev(() => H.spy());
await wait(1500);
st = await ev(() => ({ p: H.parts(smk, 'smoke'), fr: H.drawn('f_smokehouse'), trap: H.drawn('f_snare'), hide: H.drawn('f_hunting_hide') }));
check('쉬는 훈제소는 연기가 없고 프레임 0', st.p === 0 && st.fr.join() === 'f_smokehouse:0', st);
check('빈 덫 프레임 0 · 빈 은신처 프레임 0', st.trap.join() === 'f_snare:0' && st.hide.join() === 'f_hunting_hide:0', st);
const putOK = await ev(() => { G.inv.add('meat_raw', 1, true); const ok = G.smoke.put(smk, 'meat_raw'); trap.catch = 'rabbit'; H.spy(); return ok; });
await wait(2200);
st = await ev(() => ({ p: H.parts(smk, 'smoke'), fr: H.drawn('f_smokehouse'), trap: H.drawn('f_snare') }));
check('가동 중 훈제소는 굴뚝 연기 + 2프레임 애니메이션', putOK && st.p > 0 && st.fr.length === 2, st);
check('잡힌 덫은 프레임 1', st.trap.join() === 'f_snare:1', st.trap);
await ev(() => { for (const s of smk.slots) s.left = 0; H.spy(); });
await wait(3400);
st = await ev(() => ({ p: H.parts(smk, 'smoke'), fr: H.drawn('f_smokehouse') }));
check('훈제가 끝나면 연기가 멎는다', st.p === 0 && st.fr.join() === 'f_smokehouse:0', st);

sec('실내 벽난로');
st = await ev(() => {
  G.state.home.tier = 2; G.bus.emit('home:upgrade', { tier: 2 });
  G.state.player.map = 'home'; G.world.setMap('home');
  const e = G.world.homeExit();
  G.state.player.x = e.tx * 16 + 8; G.state.player.y = e.ty * 16 - 4;
  let o = null;
  for (let y = 2; y < 9 && !o; y++) for (let x = 1; x < 11 && !o; x++) if (G.world.canPlace('fireplace', x, y)) o = G.world.place('fireplace', x, y);
  window.fp = o;
  return { placed: !!o, lit: o && H.lit(o) };
});
check('벽난로를 놓으면 실내 빛 목록에 있다', st.placed && st.lit, st);
await ev(() => { fp.fuel = 0; });
await wait(900);
check('꺼진 벽난로는 빛 목록에 없다', !(await ev(() => H.lit(fp))));
await ev(() => { G.state.player.map = 'island'; G.world.setMap('island'); const d = G.world.homeDoor(); G.state.player.x = d.tx * 16 + 8; G.state.player.y = (d.ty + 2) * 16 + 12; });
await wait(200);
check('섬으로 나오면 섬의 빛 목록(랜턴)만', await ev(() => { const l = G.debug.world.lights(); return l.length === 1 && l[0].id === 'lantern_post'; }), await ev(() => G.debug.world.lights()));

/* ───────── pushGlint ───────── */
sec('pushGlint: 어둠을 입힌 뒤에 그리는 1px 점');
await ev(() => {
  G.state.time.minutes = 23 * 60; G.state.time.weather = 'clear';
  // 화면 안의 바다 칸 하나(반딧불·가구 빛이 닿지 않는 곳)
  const p = G.state.player, m = G.world.map;
  let spot = null;
  for (let r = 3; r < 12 && !spot; r++) for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r && !spot; dx++) {
    const tx = Math.floor(p.x / 16) + dx, ty = Math.floor(p.y / 16) + dy;
    if (G.world.waterKind(tx, ty) !== 'sea') continue;
    const sx = tx * 16 + 8 - G.world.cam.x, sy = ty * 16 + 8 - G.world.cam.y;
    if (sx > 4 && sy > 4 && sx < G.view.w - 4 && sy < G.view.h - 4) spot = { x: tx * 16 + 8, y: ty * 16 + 8 };
  }
  window.GL = { spot, on: true, hit: 0, miss: 0, frames: 0 };
  const orig = G.world.render;
  G.world.render = function (ctx) {
    if (GL.on && GL.spot) G.world.pushGlint(GL.spot.x, GL.spot.y, '#ff40c0');
    orig.call(G.world, ctx);
    if (!GL.spot) return;
    const d = ctx.getImageData(GL.spot.x - G.world.cam.x, GL.spot.y - G.world.cam.y, 1, 1).data;
    GL.frames++;
    if (d[0] === 255 && d[1] === 64 && d[2] === 192) GL.hit++; else GL.miss++;
  };
});
await wait(600);
st = await ev(() => { const r = { spot: GL.spot, hit: GL.hit, miss: GL.miss, dark: G.time.darkness() }; GL.on = false; GL.hit = GL.miss = 0; return r; });
check('밤에 넣은 점이 어둠에 덮이지 않고 제 색 그대로 찍힌다', !!st.spot && st.dark > 0.9 && st.hit > 10 && st.miss === 0, st);
await wait(400);
st = await ev(() => { const r = { hit: GL.hit, miss: GL.miss }; GL.hit = GL.miss = 0; return r; });
check('넣지 않은 프레임에는 남지 않는다(매 프레임 비움)', st.hit === 0 && st.miss > 10, st);
st = await ev(() => { G.world.pushGlint(NaN, 3, 'white'); G.world.pushGlint(GL.spot.x, GL.spot.y); G.world.pushGlint(GL.spot.x, GL.spot.y, 'ember'); return true; });
await wait(200);
check('색 생략·PAL 이름·잘못된 좌표에도 오류 없음', st === true);
await ev(() => { G.state.player.map = 'home'; G.world.setMap('home'); GL.spot = { x: 40, y: 60 }; GL.on = true; GL.hit = GL.miss = 0; });
await wait(400);
st = await ev(() => { const r = { hit: GL.hit, miss: GL.miss }; GL.on = false; GL.spot = null; G.state.player.map = 'island'; G.world.setMap('island'); G.state.time.minutes = 9 * 60; return r; });
check('실내 맵에서는 무시된다', st.hit === 0 && st.miss > 10, st);
await wait(200);

/* ───────── spawnPoint ───────── */
sec('spawnPoint(opts.nearPond)');
st = await ev(() => {
  const m = G.world.map, ponds = [];
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (G.world.tile(x, y) === G.T.POND) ponds.push([x, y]);
  let worst = 0, n = 0, bad = 0, nul = 0;
  for (let i = 0; i < 400; i++) {
    const p = G.world.spawnPoint(['GRASS', 'SAND'], { x: G.state.player.x, y: G.state.player.y }, 60, { nearPond: true });
    if (!p) { nul++; continue; }
    n++;
    const tx = Math.floor(p.x / 16), ty = Math.floor(p.y / 16);
    let d = 1e9;
    for (const q of ponds) d = Math.min(d, Math.hypot(q[0] - tx, q[1] - ty));
    worst = Math.max(worst, d);
    const t = G.world.tile(tx, ty);
    if ((t !== G.T.GRASS && t !== G.T.SAND) || G.world.blocked(p.x, p.y - 5, 4) || Math.hypot(p.x - G.state.player.x, p.y - G.state.player.y) < 60) bad++;
  }
  let plain = 0, far = 0;
  for (let i = 0; i < 200; i++) { const p = G.world.spawnPoint(['GRASS', 'FOREST'], { x: G.state.player.x, y: G.state.player.y }, 110); if (p) { plain++; if (Math.hypot(p.x - G.state.player.x, p.y - G.state.player.y) >= 110) far++; } }
  return { ponds: ponds.length, n, nul, worst: +worst.toFixed(2), bad, none: G.world.spawnPoint(['DEEP'], null, 0, { nearPond: true }), plain, far, three: !!G.world.spawnPoint(['SAND'], null, 0) };
});
check('nearPond: 모두 연못에서 3칸 안', st.n > 300 && st.worst <= 3.001, st);
check('nearPond: 서식지·빈 곳·최소 거리 조건 유지', st.bad === 0, st.bad);
check('nearPond: 맞는 곳이 없으면 null', st.none === null);
check('opts 없이 부르면 예전과 같다', st.plain === 200 && st.far === 200 && st.three, st);

/* ───────── 1차 월드 회귀 ───────── */
sec('회귀: 문→해변, 첫날 자원, 배치 왕복, 자원 재생, 집 3단계');
await ev(() => { try { localStorage.clear(); } catch (e) {} });
await load();
await ev(() => G.debug.start({ petKind: 'dog' }));
await wait(300);
st = await ev(() => {
  const r = H.reach(), d = H.door(), m = G.world.map;
  let beach = 0, sandAll = 0;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (G.world.tile(x, y) !== G.T.SAND) continue;
    sandAll++;
    if (r.has(x + ',' + y)) beach++;
  }
  const near = {};
  for (const n of G.world.nodes) if (Math.hypot(n.tx - d.tx, n.ty - d.ty) <= 12) near[n.type] = (near[n.type] || 0) + 1;
  let clear = true;
  for (const n of G.world.nodes) if (Math.hypot(n.tx - d.tx, n.ty - d.ty) <= 4) clear = false;
  return { beach, sandAll, near, clear, doorWalk: !G.world.blocked(d.tx * 16 + 8, d.ty * 16 + 8, 5), below: !G.world.blocked(d.tx * 16 + 8, (d.ty + 1) * 16 + 8, 5), rect: G.world.homeRect() };
});
check('문에서 해변까지 걸어갈 수 있다', st.beach > st.sandAll * 0.9, { beach: st.beach, sand: st.sandAll });
check('첫날 캠프 12칸 안 자원(가지6·조약돌5·긴풀8·산딸기2)', st.near.branch >= 6 && st.near.pebble >= 5 && st.near.tallgrass >= 8 && st.near.bush_berry >= 2, st.near);
check('캠프 반경 4칸은 비어 있고 문 앞이 트여 있다', st.clear && st.doorWalk && st.below, st);
st = await ev(() => {
  const s = H.spot('workbench', 3, 2), n0 = G.state.placed.island.length;
  const o = G.world.place('workbench', s[0], s[1]);
  const a = { placed: !!o, at: G.world.placedAt(s[0] + 1, s[1]) === o, blocked: G.world.blocked(s[0] * 16 + 8, s[1] * 16 + 10, 3), again: G.world.canPlace('workbench', s[0], s[1]) };
  a.un = G.world.unplace(o);
  a.after = G.world.placedAt(s[0], s[1]) === null && !G.world.blocked(s[0] * 16 + 8, s[1] * 16 + 10, 3) && G.state.placed.island.length === n0 && G.world.canPlace('workbench', s[0], s[1]);
  const b = G.debug.world.bottles()[0];
  a.onBottle = G.world.canPlace('log_seat', b.tx, b.ty);
  return a;
});
check('배치 왕복(place → placedAt/blocked → unplace)', st.placed && st.at && st.blocked && !st.again && st.un && st.after, st);
check('유리병 위에는 가구를 놓을 수 없다', st.onBottle === false);
st = await ev(() => {
  const d = H.door(), by = (t) => G.world.nodes.filter((n) => n.type === t).sort((a, b) => Math.hypot(a.tx - d.tx, a.ty - d.ty) - Math.hypot(b.tx - d.tx, b.ty - d.ty))[0];
  const br = by('branch'), tr = by('tree_pine'), pa = by('tree_palm');
  const pos = (n) => [n.tx, n.ty];
  const P = { br: pos(br), tr: pos(tr), pa: pos(pa) };
  G.world.harvestNode(br); G.world.harvestNode(tr); G.world.harvestNode(pa);
  const a = { brGone: !G.world.nodeAt(...P.br), trGone: !G.world.nodeAt(...P.tr), stump: G.world.blocked(P.tr[0] * 16 + 8, P.tr[1] * 16 + 10, 2), paEmpty: G.world.nodeAt(...P.pa).empty === true };
  G.time.nextDay();
  a.br1 = !!G.world.nodeAt(...P.br); a.tr1 = !!G.world.nodeAt(...P.tr);
  G.time.nextDay();
  a.pa2 = G.world.nodeAt(...P.pa).empty === false;
  G.time.nextDay(); G.time.nextDay();
  a.tr4 = !!G.world.nodeAt(...P.tr) && G.world.nodeAt(...P.tr).type === 'tree_pine';
  a.resLeft = Object.keys(G.state.res).filter((k) => k !== '_c').length;
  a.crates = G.world.nodes.filter((n) => n.type === 'crate').length;
  return a;
});
check('자원 재생(가지 1일·야자 2일·소나무 4일, 그루터기)', st.brGone && st.trGone && st.stump && st.paEmpty && st.br1 && !st.tr1 && st.pa2 && st.tr4 && st.resLeft === 0, st);
check('표류 상자가 해변에 생긴다', st.crates >= 1, st.crates);
st = await ev(() => {
  const out = [];
  for (let tier = 0; tier < 3; tier++) {
    G.state.home.tier = tier; G.bus.emit('home:upgrade', { tier });
    const hm = G.HOMES[tier], r = G.world.homeRect();
    G.world.setMap('home');
    const m = G.world.map, e = G.world.homeExit();
    out.push((r.w === hm.fw || (hm.fw % 2 === 0 && r.w === hm.fw + 1)) && r.h === hm.fh && m.w === hm.room.w + 2 && m.h === hm.room.h + 3 && e.tx === 1 + Math.floor(hm.room.w / 2) && e.ty === hm.room.h + 2 && G.world.tile(e.tx, e.ty) === G.T.FLOOR);
    G.world.setMap('island');
  }
  return out;
});
check('집 3단계(섬 차지 칸·실내 크기·출구)', st.every(Boolean), st);
check('집을 넓혀도 유리병은 그대로(5일째 4개)', (await ev(() => G.state.time.day)) === 5 && (await ev(() => H.live())) === 4);

if (args.includes('--seeds')) {
  sec('다른 시드에서도 유리병 조건을 지킨다');
  for (const seed of [1, 7, 42, 99, 314, 777, 2024, 31337]) {
    await ev((s) => G.debug.start({ petKind: 'dog', seed: s }), seed);
    await wait(150);
    const i = await ev(() => H.bottleInfo());
    const n5 = await ev(() => { for (let k = 0; k < 4; k++) G.time.nextDay(); const r = H.bottleInfo(); return { n: r.bs.length, ok: r.nodeOK.every(Boolean) && r.reach.every(Boolean) }; });
    check('시드 ' + seed, i.sites.length === 4 && i.bs.length === 1 && i.minDoor >= 18 && i.minPair >= 15 && i.sorted && i.siteReach.every(Boolean) && i.siteFree.every(Boolean) && n5.n === 4 && n5.ok, { day1: i.bs.length, day5: n5.n, door: i.minDoor, pair: i.minPair, ground: i.ground.join('/') });
  }
}

await wait(300);
console.log('\n콘솔 에러 ' + errors.length + '건' + (errors.length ? ':' : ''));
for (const e of errors.slice(0, 20)) console.log('   ' + e);
console.log(fails || errors.length ? `\n실패 ${fails}건` : '\n모두 통과');
await browser.close();
process.exit(fails || errors.length ? 1 : 0);
