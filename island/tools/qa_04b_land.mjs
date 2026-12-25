import { open } from './qa_lib.mjs';
const q = await open({ w: 780, h: 390, mobile: true });
const ev = q.ev;
const cdp = await q.ctx.newCDPSession(q.page);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i })) });
const rect = (sel) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();const cs=getComputedStyle(e);return {x:r.left+r.width/2,y:r.top+r.height/2,w:Math.round(r.width),h:Math.round(r.height),l:Math.round(r.left),t:Math.round(r.top),r:Math.round(r.right),b:Math.round(r.bottom),vis:cs.display!=='none'&&cs.visibility!=='hidden'&&!e.hidden}})()`);
await q.click('새로 시작'); await q.click('다음');
// 카드 안을 손가락으로 끌어 스크롤
await touch('touchStart', [{ x: 390, y: 280 }]);
for (let i = 1; i <= 10; i++) { await touch('touchMove', [{ x: 390, y: 280 - i * 12 }]); await q.page.waitForTimeout(16); }
await touch('touchEnd', []);
await q.page.waitForTimeout(400);
console.log('card scrollTop after drag', await ev(`document.querySelector('.t-card').scrollTop`), 'go btn', JSON.stringify(await q.btn('섬으로 떠나기')));
await q.shot('04-land-pet-scrolled');
await q.click('섬으로 떠나기');
await q.page.waitForTimeout(800);
console.log('mode', await ev('G.mode'), 'view', await ev('[G.view.w,G.view.h,G.view.scale]'));
const hudEls = ['.hud-status', '.hud-pet', '.hud-quest', '.memo', '.hud-cozy', '.hud-menu', '.stick-zone', '.tb-a', '.tip'];
const rs = {};
for (const s of hudEls) { rs[s] = await rect(s); console.log('  ', s, JSON.stringify(rs[s])); }
const overlap = (a, b) => a && b && a.vis && b.vis && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
for (let i = 0; i < hudEls.length; i++) for (let j = i + 1; j < hudEls.length; j++) if (overlap(rs[hudEls[i]], rs[hudEls[j]])) console.log('  !! 겹침', hudEls[i], hudEls[j]);
await q.shot('04-land-play');
for (const [cls, name] of [['.mb-bag', 'bag'], ['.mb-craft', 'craft'], ['.mb-journal', 'journal'], ['.mb-settings', 'settings']]) {
  const r = await rect(cls);
  await q.page.touchscreen.tap(r.x, r.y); await q.page.waitForTimeout(300);
  console.log('panel', name, JSON.stringify(await rect('.panel')));
  await q.shot('04-land-p-' + name);
  const x = await rect('.p-close'); await q.page.touchscreen.tap(x.x, x.y); await q.page.waitForTimeout(250);
}
await ev(`G.debug.game.giveAll()`);
const bb = await rect('.mb-build'); await q.page.touchscreen.tap(bb.x, bb.y); await q.page.waitForTimeout(300);
await q.shot('04-land-build');
console.log('build bar', JSON.stringify(await rect('.b-bar')), 'tray', JSON.stringify(await rect('.b-tray')));
await q.click('끝내기');
await ev(`G.debug.ui.quest('fire'); G.debug.ui.fish('seabream',52,true,false);G.debug.ui.confirm()`);
await q.page.waitForTimeout(400);
await q.shot('04-land-toasts');
await q.report('land');
await q.browser.close();
