// 시나리오 4: 모바일 터치 (CDP 터치 이벤트로 실제 드래그)
import { open } from './qa_lib.mjs';

async function run(tag, w, h) {
  const q = await open({ w, h, mobile: true });
  const ev = q.ev;
  const log = (...a) => console.log(`[${tag}]`, ...a);
  const cdp = await q.ctx.newCDPSession(q.page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i })) });
  const tap = async (x, y) => { await q.page.touchscreen.tap(x, y); await q.page.waitForTimeout(180); };
  const rect = (sel) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();const cs=getComputedStyle(e);return {x:r.left+r.width/2,y:r.top+r.height/2,w:Math.round(r.width),h:Math.round(r.height),l:Math.round(r.left),t:Math.round(r.top),r:Math.round(r.right),b:Math.round(r.bottom),vis:cs.display!=='none'&&cs.visibility!=='hidden'&&!e.hidden}})()`);

  await q.click('새로 시작'); await q.click('다음'); await q.click('섬으로 떠나기');
  await q.page.waitForTimeout(800);
  log('view', await ev('[G.view.w,G.view.h,G.view.scale]'), 'is-touch', await ev(`document.getElementById('ui').classList.contains('is-touch')`));
  // HUD 요소 크기·겹침
  const hudEls = ['.hud-status', '.hud-pet', '.hud-quest', '.memo', '.hud-cozy', '.hud-menu', '.mb-bag', '.mb-craft', '.mb-build', '.mb-journal', '.mb-settings', '.stick-zone', '.stick-base', '.tb-a', '.tip'];
  const rs = {};
  for (const s of hudEls) rs[s] = await rect(s);
  for (const s of hudEls) if (rs[s]) log('  ', s, `${rs[s].w}x${rs[s].h} @${rs[s].l},${rs[s].t}-${rs[s].r},${rs[s].b}`, rs[s].vis ? '' : '(hidden)');
  const overlap = (a, b) => a && b && a.vis && b.vis && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  const names = ['.hud-status', '.hud-pet', '.hud-quest', '.memo', '.hud-cozy', '.hud-menu', '.stick-zone', '.tb-a', '.tip'];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) if (overlap(rs[names[i]], rs[names[j]])) log('  !! 겹침', names[i], names[j]);
  log('  pet patch text:', await ev(`document.querySelector('.hud-pet').innerText`), '| pet-name display:', await ev(`getComputedStyle(document.querySelector('.pet-name')).display`), '| hearts rects:', await ev(`[...document.querySelectorAll('.hud-pet .hearts img')].map(i=>Math.round(i.getBoundingClientRect().right))`), 'patch right', rs['.hud-pet'].r);
  await q.shot(`04-${tag}-hud`);

  // 조이스틱 드래그: 오른쪽으로 1초
  const sz = rs['.stick-zone'];
  const p0 = await ev('({x:G.game.player.x,y:G.game.player.y})');
  const sx = sz.x, sy = sz.y;
  await touch('touchStart', [{ x: sx, y: sy }]);
  for (let i = 1; i <= 6; i++) { await touch('touchMove', [{ x: sx + i * 8, y: sy }]); await q.page.waitForTimeout(16); }
  await q.page.waitForTimeout(500);
  await q.shot(`04-${tag}-stick`);
  await q.page.waitForTimeout(500);
  await touch('touchEnd', []);
  await q.page.waitForTimeout(150);
  const p1 = await ev('({x:G.game.player.x,y:G.game.player.y,dir:G.game.player.dir,moving:G.game.player.moving})');
  log('stick 오른쪽 1초: dx', Math.round(p1.x - p0.x), 'dy', Math.round(p1.y - p0.y), 'dir', p1.dir, 'moving after release', p1.moving);
  // 위쪽 대각선
  await touch('touchStart', [{ x: sx, y: sy }]);
  for (let i = 1; i <= 6; i++) { await touch('touchMove', [{ x: sx - i * 6, y: sy - i * 6 }]); await q.page.waitForTimeout(16); }
  await q.page.waitForTimeout(600);
  await touch('touchEnd', []);
  await q.page.waitForTimeout(150);
  const p2 = await ev('({x:G.game.player.x,y:G.game.player.y,dir:G.game.player.dir})');
  log('stick 왼쪽위 0.7초: dx', Math.round(p2.x - p1.x), 'dy', Math.round(p2.y - p1.y), 'dir', p2.dir);
  // 조이스틱 영역 밖(화면 왼쪽 중간)에서 드래그하면?
  await touch('touchStart', [{ x: 60, y: h * 0.5 }]);
  for (let i = 1; i <= 6; i++) { await touch('touchMove', [{ x: 60 + i * 8, y: h * 0.5 }]); await q.page.waitForTimeout(16); }
  await q.page.waitForTimeout(400);
  await touch('touchEnd', []);
  const p3 = await ev('({x:G.game.player.x,y:G.game.player.y})');
  log('영역 밖(왼쪽 중간) 드래그: dx', Math.round(p3.x - p2.x));

  // 멀티터치: 조이스틱 누른 채 A 버튼
  // 가까운 나뭇가지 위로 순간이동(디버그) 후 A 탭
  await ev(`(()=>{const n=G.world.nodes.filter(n=>n.type==='branch').sort((a,b)=>Math.hypot(a.tx*16-G.game.player.x,a.ty*16-G.game.player.y)-Math.hypot(b.tx*16-G.game.player.x,b.ty*16-G.game.player.y))[0];G.debug.game.tp(n.tx,n.ty)})()`);
  await q.page.waitForTimeout(300);
  const a = rs['.tb-a'];
  log('A 전 힌트:', await ev(`document.querySelector('.hud-hint').hidden?null:document.querySelector('.hud-hint').textContent`), 'branch', await ev(`G.inv.count('branch')`));
  await q.shot(`04-${tag}-hint`);
  await tap(a.x, a.y);
  await q.page.waitForTimeout(500);
  log('A 후 branch', await ev(`G.inv.count('branch')`));
  await touch('touchStart', [{ x: sx, y: sy, id: 0 }]);
  await touch('touchMove', [{ x: sx + 40, y: sy, id: 0 }]);
  await q.page.waitForTimeout(200);
  const m0 = await ev('G.game.player.x');
  await touch('touchStart', [{ x: sx + 40, y: sy, id: 0 }, { x: a.x, y: a.y, id: 1 }]);
  await q.page.waitForTimeout(150);
  const heldA = await ev(`G.input.held('act')`);
  await touch('touchEnd', [{ x: sx + 40, y: sy, id: 0 }]);
  await q.page.waitForTimeout(200);
  const m1 = await ev('G.game.player.x');
  await touch('touchEnd', []);
  log('멀티터치: A held', heldA, '스틱 유지 중 이동', Math.round(m1 - m0), 'A 뗀 뒤 held', await ev(`G.input.held('act')`));

  // 패널들
  for (const [cls, name] of [['.mb-bag', 'bag'], ['.mb-craft', 'craft'], ['.mb-journal', 'journal'], ['.mb-settings', 'settings']]) {
    const r = await rect(cls);
    await tap(r.x, r.y);
    await q.page.waitForTimeout(300);
    const pr = await rect('.panel');
    log('panel', name, 'open?', await ev('G.debug.ui.panel()'), pr && `${pr.w}x${pr.h} @${pr.l},${pr.t}-${pr.r},${pr.b}`, 'overflow:', JSON.stringify(await q.overflow('.panel, .panel *')));
    // 작은 터치 대상
    log('   작은 버튼(<40px):', await ev(`[...document.querySelectorAll('.panel button')].filter(b=>b.getClientRects().length).map(b=>{const r=b.getBoundingClientRect();return [b.textContent.trim().slice(0,8)||b.getAttribute('aria-label'),Math.round(r.width),Math.round(r.height)]}).filter(x=>x[1]<40||x[2]<40).map(x=>x.join(':')).join(' | ')`));
    await q.shot(`04-${tag}-p-${name}`);
    if (name === 'craft') {
      for (const t of ['재료', '캠핑용품', '실내 가구', '집']) { await q.click(t); await q.page.waitForTimeout(150); log('   tab', t, 'overflow:', JSON.stringify(await q.overflow('.panel, .panel *'))); if (t === '캠핑용품' || t === '집') await q.shot(`04-${tag}-p-craft-${t === '집' ? 'home' : 'camp'}`); }
    }
    if (name === 'journal') {
      for (const t of ['물고기 도감', '길동무']) { await q.click(t); await q.page.waitForTimeout(150); log('   tab', t, 'overflow:', JSON.stringify(await q.overflow('.panel, .panel *'))); await q.shot(`04-${tag}-p-journal-${t === '길동무' ? 'pet' : 'dex'}`); }
    }
    // 닫기: X 버튼 / 바깥 터치 번갈아
    if (name === 'bag' || name === 'journal') { const x = await rect('.p-close'); await tap(x.x, x.y); }
    else { await tap(w / 2, 6); }
    await q.page.waitForTimeout(250);
    log('   닫힘?', await ev('G.debug.ui.panel()'), 'mode', await ev('G.mode'));
    if (await ev('G.debug.ui.panel()')) { const x = await rect('.p-close'); await tap(x.x, x.y); await q.page.waitForTimeout(200); }
  }

  // 꾸미기: 탭으로 설치/회수
  await ev(`G.debug.game.giveAll(); G.debug.game.tp(G.state.home.tx, G.state.home.ty+3)`);
  await q.page.waitForTimeout(300);
  const bb = await rect('.mb-build');
  await tap(bb.x, bb.y);
  await q.page.waitForTimeout(300);
  log('build mode', await ev('G.mode'), 'bar', JSON.stringify(await rect('.b-bar')), 'tray', JSON.stringify(await rect('.b-tray')), 'touch controls visible?', JSON.stringify((await rect('.touch'))?.vis), 'stick', JSON.stringify((await rect('.stick-zone'))?.vis));
  log('  build overflow:', JSON.stringify(await q.overflow('.build, .build *')));
  log('  tray slots:', await ev(`[...document.querySelectorAll('.tray .slot')].map(s=>{const r=s.getBoundingClientRect();return s.title+':'+Math.round(r.width)+'x'+Math.round(r.height)+'@'+Math.round(r.left)}).join(' | ')`));
  await q.shot(`04-${tag}-build0`);
  const slot = await ev(`(()=>{const s=[...document.querySelectorAll('.tray .slot')].find(s=>s.title==='모닥불');const r=s.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  await tap(slot.x, slot.y);
  // 플레이어 오른쪽 2칸 타일을 탭
  const tile = await ev(`(()=>{const v=G.view,c=G.world.cam,r=v.screen.getBoundingClientRect();const p=G.game.player;const tx=Math.floor(p.x/16)+2,ty=Math.floor(p.y/16);return {tx,ty,x:r.left+(tx*16+8-c.x)*v.scale,y:r.top+(ty*16+8-c.y)*v.scale}})()`);
  log('  ghost before tap:', await ev('JSON.stringify(G.debug.ui.buildState())'));
  await tap(tile.x, tile.y);
  log('  탭 설치 →', await ev('JSON.stringify(G.state.placed.island)'), await ev(`document.querySelector('.b-info').textContent`));
  await q.shot(`04-${tag}-build1`);
  // 같은 칸 다시 탭 → 회수되나(실수 더블탭 시나리오)
  await tap(tile.x, tile.y);
  log('  같은 칸 재탭 →', await ev('JSON.stringify(G.state.placed.island)'), await ev(`document.querySelector('.b-info').textContent`));
  // 다시 설치 후, 2칸짜리(작업대)
  const slot2 = await ev(`(()=>{const s=[...document.querySelectorAll('.tray .slot')].find(s=>s.title==='작업대');if(!s)return null;const r=s.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,vis:r.right<=innerWidth&&r.left>=0}})()`);
  log('  작업대 슬롯', JSON.stringify(slot2));
  if (slot2) { await tap(slot2.x, slot2.y); const t2 = { x: tile.x - 4 * 16 * (await ev('G.view.scale')), y: tile.y - 16 * (await ev('G.view.scale')) }; await tap(t2.x, t2.y); log('  작업대 탭 설치 →', await ev('JSON.stringify(G.state.placed.island)')); }
  // 꾸미기 중 조이스틱으로 이동 가능한가
  const bz = await rect('.stick-zone');
  if (bz && bz.vis) {
    const b0 = await ev('G.game.player.x');
    await touch('touchStart', [{ x: bz.x, y: bz.y }]); await touch('touchMove', [{ x: bz.x - 40, y: bz.y }]); await q.page.waitForTimeout(500); await touch('touchEnd', []);
    log('  꾸미기 중 스틱 이동 dx', Math.round((await ev('G.game.player.x')) - b0), '설치 수', await ev('G.state.placed.island.length'));
  } else log('  꾸미기 중 조이스틱 없음');
  await q.shot(`04-${tag}-build2`);
  await q.click('끝내기');
  await q.page.waitForTimeout(300);
  log('build 종료 mode', await ev('G.mode'));
  // 활 B 버튼
  log('B 버튼', JSON.stringify(await rect('.tb-b')));
  await q.shot(`04-${tag}-end`);
  // 토스트가 조작부를 가리나
  await ev(`G.debug.ui.item('wood',3); G.debug.ui.quest('fire'); G.debug.ui.fish('seabream',52,true,false); G.debug.ui.toast('배가 고파요. 뭘 좀 먹어야겠어요.')`);
  await q.page.waitForTimeout(400);
  log('toast rects:', await ev(`[...document.querySelectorAll('.toasts-side > *, .toasts-top > *')].map(e=>{const r=e.getBoundingClientRect();return e.className.split(' ')[0]+':'+Math.round(r.left)+','+Math.round(r.top)+'-'+Math.round(r.right)+','+Math.round(r.bottom)}).join(' | ')`));
  await q.shot(`04-${tag}-toasts`);
  // 확인 대화상자
  await ev(`G.debug.ui.confirm()`); await q.page.waitForTimeout(300);
  log('confirm overflow:', JSON.stringify(await q.overflow('.confirm, .confirm *')), JSON.stringify(await rect('.cf-yes')));
  await q.shot(`04-${tag}-confirm`);
  await q.click('아직이요');
  await q.report(tag);
  await q.browser.close();
}

await run('m390', 390, 780);
await run('m360', 360, 640);
await run('land', 780, 390);
