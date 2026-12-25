// 모바일: A 버튼으로 낚시(누르고 떼기), 조이스틱으로 집 드나들기
import { open } from './qa_lib.mjs';
const q = await open({ w: 360, h: 640, mobile: true });
const ev = q.ev;
const cdp = await q.ctx.newCDPSession(q.page);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i })) });
const rect = (sel) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
await q.click('새로 시작'); await q.click('다음'); await q.click('섬으로 떠나기'); await q.page.waitForTimeout(700);
await ev(`G.inv.add('rod',1,true); G.debug.game.goShore('sea','down')`); await q.page.waitForTimeout(300);
const a = await rect('.tb-a');
console.log('힌트', await ev(`document.querySelector('.hud-hint').textContent`));
await q.page.touchscreen.tap(a.x, a.y); await q.page.waitForTimeout(700);
console.log('mode', await ev('G.mode'));
let down = false, caught = 0; const t0 = Date.now(); let shot = false;
while (Date.now() - t0 < 30000) {
  const f = await ev('G.game.fishing ? {phase:G.game.fishing.phase,pos:G.game.fishing.pos,zc:G.game.fishing.zc} : null');
  if (!f) break;
  if (f.phase === 'bite' && !down) { await q.page.waitForTimeout(250); await touch('touchStart', [{ x: a.x, y: a.y }]); down = true; }
  else if (f.phase === 'reel') {
    if (!shot) { shot = true; await q.page.waitForTimeout(300); await q.shot('04c-m360-reel'); }
    if (f.pos < f.zc && !down) { await touch('touchStart', [{ x: a.x, y: a.y }]); down = true; }
    else if (f.pos >= f.zc && down) { await touch('touchEnd', []); down = false; }
  } else if (f.phase === 'wait' && down) { await touch('touchEnd', []); down = false; }
  await q.page.waitForTimeout(30);
}
if (down) await touch('touchEnd', []);
await q.page.waitForTimeout(500);
console.log('잡은 수', await ev('G.state.stats.fish|0'), 'mode', await ev('G.mode'), 'act held', await ev(`G.input.held('act')`));
await q.shot('04c-m360-caught');
console.log('배너 위치 vs 플레이어 화면 y:', await ev(`JSON.stringify({banners:[...document.querySelectorAll('.toasts-top > *')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.top),Math.round(r.bottom)]}), player:[Math.round((G.game.player.y-24-G.world.cam.y)*G.view.scale), Math.round((G.game.player.y-G.world.cam.y)*G.view.scale)]})`));
// 집 드나들기
await q.page.waitForTimeout(4500);
await ev(`G.debug.game.tp(G.state.home.tx, G.state.home.ty+2)`); await q.page.waitForTimeout(300);
const sz = await rect('.stick-zone');
await touch('touchStart', [{ x: sz.x, y: sz.y }]); await touch('touchMove', [{ x: sz.x, y: sz.y - 44 }]);
await q.page.waitForTimeout(1600); await touch('touchEnd', []); await q.page.waitForTimeout(1200);
console.log('조이스틱 위로 → map', await ev('G.world.cur'), 'mode', await ev('G.mode'));
await q.shot('04c-m360-home');
const ex = await ev('G.world.homeExit()');
await ev(`G.debug.game.tp(${ex.tx}, ${ex.ty - 1})`); await q.page.waitForTimeout(200);
await touch('touchStart', [{ x: sz.x, y: sz.y }]); await touch('touchMove', [{ x: sz.x, y: sz.y + 44 }]);
await q.page.waitForTimeout(1500); await touch('touchEnd', []); await q.page.waitForTimeout(1200);
console.log('조이스틱 아래로 → map', await ev('G.world.cur'));
// 실내 꾸미기(모바일): 트레이가 방을 가리나
await ev(`G.debug.game.tp(G.state.home.tx, G.state.home.ty+1)`); await touch('touchStart', [{ x: sz.x, y: sz.y }]); await touch('touchMove', [{ x: sz.x, y: sz.y - 44 }]); await q.page.waitForTimeout(1500); await touch('touchEnd', []); await q.page.waitForTimeout(1200);
await ev(`G.inv.add('stool',1,true);G.inv.add('rug',1,true)`);
const bb = await rect('.mb-build'); await q.page.touchscreen.tap(bb.x, bb.y); await q.page.waitForTimeout(400);
await q.shot('04c-m360-home-build');
console.log('실내 꾸미기: 방 화면 범위 y', await ev(`JSON.stringify([Math.round((0-G.world.cam.y)*G.view.scale), Math.round((G.world.map.h*16-G.world.cam.y)*G.view.scale)])`), 'b-tray bottom', await ev(`Math.round(document.querySelector('.b-tray').getBoundingClientRect().bottom)`));
await q.report('mfish'); await q.browser.close();
