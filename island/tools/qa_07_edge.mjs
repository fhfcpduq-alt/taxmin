// 시나리오 7: 엣지/버그 사냥
import { open } from './qa_lib.mjs';
import { inject, bot } from './qa_play.mjs';

const only = process.argv[2] || '';
async function fresh(opt = {}, startOpts = "{petKind:'dog'}") {
  const q = await open(Object.assign({ w: 1280, h: 720 }, opt));
  await q.ev(`G.debug.start(${startOpts})`);
  await q.page.waitForTimeout(500);
  await inject(q);
  return q;
}
const tests = {};
const T = (name, fn) => { tests[name] = fn; };
const info = (q) => q.ev(`JSON.stringify({mode:G.mode,panel:G.debug.ui.panel(),cur:G.world.cur,fading:G.debug.ui.fading(),cf:!document.querySelector('.confirm').hidden,build:!document.querySelector('.build').hidden,scrim:!document.querySelector('.scrim').hidden,day:G.state.time.day,t:G.time.label(),en:Math.round(G.state.player.energy),hu:Math.round(G.state.player.hunger),fishing:!!G.game.fishing,p:[Math.round(G.game.player.x),Math.round(G.game.player.y)]})`);

T('mash', async (log) => {
  const q = await fresh();
  await q.ev('G.debug.game.giveAll()');
  const keys = ['KeyC', 'KeyI', 'KeyJ', 'KeyB', 'Escape', 'Space', 'KeyF', 'Tab', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyX', 'KeyZ'];
  let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 400; i++) { const k = keys[(rnd() * keys.length) | 0]; await q.page.keyboard.down(k); if (rnd() < 0.3) await q.page.waitForTimeout(20); await q.page.keyboard.up(k); if (i % 100 === 99) log('  after', i + 1, await info(q)); }
  await q.page.waitForTimeout(1500);
  log('연타 400회 후', await info(q));
  // 정상 상태로 돌아올 수 있나
  for (let i = 0; i < 4 && (await q.ev('G.mode')) !== 'play'; i++) await q.tapKey('Escape', 500);
  log('Esc 후', await info(q), 'inv keys', await q.ev('Object.keys(G.state.inv).length'), 'placed', await q.ev('G.state.placed.island.length+"/"+G.state.placed.home.length'));
  await q.shot('07-mash');
  await q.report('mash'); await q.browser.close();
});

T('fishpanel', async (log) => {
  const q = await fresh();
  await q.ev(`G.inv.add('rod',1,true); G.debug.game.goShore('sea','down')`);
  await q.page.waitForTimeout(200);
  await q.tapKey('Space', 800);
  log('낚시 시작', await info(q), '메뉴 버튼 보임?', await q.ev(`getComputedStyle(document.querySelector('.hud-menu')).display+'/'+getComputedStyle(document.querySelector('.hud-menu')).visibility+'/'+getComputedStyle(document.querySelector('.hud-menu')).opacity`));
  await q.tapKey('KeyI', 300); log(' I →', await info(q));
  await q.tapKey('KeyC', 300); log(' C →', await info(q));
  await q.tapKey('KeyB', 300); log(' B →', await info(q));
  // 메뉴 버튼 클릭
  const mb = await q.ev(`(()=>{const b=document.querySelector('.mb-bag');const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,pe:getComputedStyle(b).pointerEvents}})()`);
  await q.page.mouse.click(mb.x, mb.y); await q.page.waitForTimeout(300);
  log(' 가방 버튼 클릭 →', await info(q), JSON.stringify(mb));
  await q.shot('07-fishpanel');
  if (await q.ev('G.debug.ui.panel()')) { await q.tapKey('Escape', 300); log(' 패널 닫은 뒤', await info(q), 'hint', await q.ev('QA.hint()')); }
  // 입질 중 Esc
  const recast = async () => { if (await q.ev('G.debug.ui.panel()')) await q.tapKey('Escape', 300); if (!(await q.ev('!!G.game.fishing'))) { await q.tapKey('Space', 700); } };
  await recast(); await q.ev('G.debug.game.fishBite()'); await q.page.waitForTimeout(200);
  log(' phase', await q.ev('G.game.fishing && G.game.fishing.phase'));
  await q.tapKey('Escape', 300); log(' 입질 중 Esc →', await info(q));
  // 줄다리기 중 이동키
  await recast(); await q.ev('G.debug.game.fishBite()'); await q.page.waitForTimeout(150); await q.tapKey('Space', 200);
  log(' reel?', await q.ev('G.game.fishing && G.game.fishing.phase'));
  await q.hold('ArrowUp', 400); log(' 줄다리기 중 위 키 →', await info(q), await q.ev('G.game.fishing && G.game.fishing.phase'));
  // 줄다리기 중 가만히 두면(아무것도 안 누름) 몇 초 만에 놓치나
  const t0 = Date.now(); while ((await q.ev('G.game.fishing && G.game.fishing.phase')) === 'reel' && Date.now() - t0 < 15000) await q.page.waitForTimeout(100);
  log(' 방치 시 놓치기까지', ((Date.now() - t0) / 1000).toFixed(1), 's', await q.ev('QA.toasts()'));
  // 낚시 중 새벽 2시
  await recast();
  await q.ev('G.debug.game.setTime(1.99)'); await q.page.waitForTimeout(4500);
  log(' 낚시 중 새벽 2시 →', await info(q));
  // 낚시 중 기력 0
  await q.ev(`G.debug.game.setTime(10); G.debug.game.goShore('sea','down')`); await q.page.waitForTimeout(1500);
  log(' 섬으로 복귀', await info(q));
  await q.shot('07-fish-late');
  await q.report('fishpanel'); await q.browser.close();
});

T('late', async (log) => {
  // 밖에서 걷는 중
  let q = await fresh();
  await q.ev('G.debug.game.setTime(1.97)');
  await q.page.keyboard.down('ArrowLeft');
  await q.page.waitForTimeout(2500); await q.shot('07-late-fade');
  await q.page.waitForTimeout(2500);
  await q.page.keyboard.up('ArrowLeft');
  log('걷다가 2시:', await info(q), 'toasts', await q.ev('QA.toasts()'), 'blocked?', await q.ev('G.world.blocked(G.game.player.x,G.game.player.y-5,5)'));
  await q.shot('07-late-wake');
  // 다시 그날 밤 2시 → 연속 기절
  await q.ev('G.debug.game.setTime(1.99)'); await q.page.waitForTimeout(4500);
  log('집 안에서 다시 2시:', await info(q));
  await q.browser.close();
  // 패널 연 채로 / 확인창 / 꾸미기 / 앉은 채
  q = await fresh();
  await q.ev('G.debug.game.giveAll()');
  await q.ev('G.debug.game.setTime(1.995)'); await q.tapKey('KeyC', 100);
  await q.page.waitForTimeout(3000);
  log('패널 연 채 3초(시간 정지?):', await info(q));
  await q.tapKey('Escape', 100); await q.page.waitForTimeout(4500);
  log('패널 닫은 뒤:', await info(q));
  await q.ev('G.debug.game.setTime(1.99)'); await q.tapKey('KeyB', 200); await q.tapKey('KeyF', 100);
  await q.page.waitForTimeout(4500);
  log('꾸미기 중 2시:', await info(q), 'tray sel', await q.ev('G.debug.ui.buildState().sel'));
  await q.shot('07-late-build');
  await q.report('late'); await q.browser.close();
  // 앉은 채
  q = await fresh();
  await q.ev(`G.debug.game.giveAll(); const h=G.state.home; G.world.place('log_seat',h.tx+2,h.ty+3); G.debug.game.tp(h.tx+2,h.ty+4); G.debug.game.face('up')`);
  await q.page.waitForTimeout(200); await q.tapKey('Space', 400);
  log('앉음', await q.ev('G.debug.game.info().player.sit'));
  await q.ev('G.debug.game.setTime(1.99)'); await q.page.waitForTimeout(4500);
  log('앉은 채 2시:', await info(q), 'sit', await q.ev('G.debug.game.info().player.sit'), 'blocked?', await q.ev('G.world.blocked(G.game.player.x,G.game.player.y-5,5)'));
  // 확인창 떠 있을 때
  await q.ev(`G.debug.game.setTime(20)`);
  const bag = await q.ev('G.state.placed.home.find(o=>G.FURN[o.id].kind==="bed")');
  await q.ev(`G.debug.game.tp(${bag.tx + 1}, ${bag.ty + 1}); G.debug.game.face('left', false)`); await q.page.waitForTimeout(200);
  await q.tapKey('Space', 400);
  log('침낭 확인창', await info(q));
  // 확인창에서 연타
  for (let i = 0; i < 6; i++) await q.tapKey('Space', 40);
  await q.page.waitForTimeout(3000);
  log('확인창 Space 연타 후', await info(q), 'sleep stat', await q.ev('G.state.stats.sleep'));
  await q.report('late2'); await q.browser.close();
});

T('energy', async (log) => {
  const q = await fresh();
  const b = bot(q);
  const tree = await q.ev(`QA.nearest('tree_pine')`);
  await q.ev(`(()=>{const n=QA.nearest('tree_pine');for(const [dx,dy] of [[0,1],[1,0],[-1,0]]){if(QA.free(n.tx+dx,n.ty+dy)){G.debug.game.tp(n.tx+dx,n.ty+dy);return}}})()`);
  await q.page.waitForTimeout(200); await b.faceTile(tree.tx, tree.ty);
  await q.ev('G.state.player.energy=14');
  await q.page.keyboard.down('Space'); await q.page.waitForTimeout(1200);
  log('기력 14에서 벌목 1.2초:', await info(q), 'toasts', await q.ev('QA.toasts()'));
  await q.ev('G.state.player.energy=1.5');
  await q.page.waitForTimeout(1500); await q.shot('07-energy-fade');
  await q.page.keyboard.up('Space');
  await q.page.waitForTimeout(3000);
  log('기력 0 → ', await info(q), 'toasts', await q.ev('QA.toasts()'), 'inv', await q.ev('QA.inv()'));
  await q.shot('07-energy-wake');
  // 포만 0
  await q.ev('G.state.player.hunger=0.2; G.state.player.energy=5');
  await q.page.waitForTimeout(1500);
  const p0 = await q.ev('G.game.player.x'); await q.hold('ArrowRight', 1000); const p1 = await q.ev('G.game.player.x');
  log('포만 0: 1초 이동 px', Math.round(p1 - p0), '(정상 62)', await info(q), 'toasts', await q.ev('QA.toasts()'));
  // 포만 0 + 기력 0 반복 기절 루프가 되나: 15초 관찰
  await q.ev('G.state.player.energy=0.3');
  for (let i = 0; i < 4; i++) { await q.page.waitForTimeout(4000); log('  t+' + (i + 1) * 4 + 's', await info(q)); }
  await q.report('energy'); await q.browser.close();
});

T('build', async (log) => {
  const q = await fresh();
  const b = bot(q);
  const home = await q.ev('G.state.home');
  await q.ev(`G.debug.game.giveAll(); G.inv.add('fence',20,true); G.inv.add('stone_path',6,true)`);
  await b.walkTo(home.tx, home.ty + 3);
  // 1) 자신을 울타리로 가두기 (키보드: 네 방향 보고 놓기)
  await q.tapKey('KeyB', 300);
  const selFence = async () => { const s = await q.ev(`(()=>{const s=[...document.querySelectorAll('.tray .slot')].find(s=>s.title==='나무 울타리');if(!s||s.classList.contains('on'))return null;const r=s.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`); if (s) { await q.page.mouse.click(s.x, s.y); await q.page.waitForTimeout(100); await q.page.mouse.move(640, 300); } };
  await selFence();
  for (const d of ['up', 'right', 'down', 'left']) { await b.face(d); await q.page.waitForTimeout(80); await q.tapKey('Space', 150); }
  const p = await b.pos();
  log('사방 울타리:', await q.ev('JSON.stringify(G.state.placed.island.map(o=>o.id+"@"+o.tx+","+o.ty))'), 'player tile', p.tx, p.ty);
  await q.shot('07-build-trapped');
  // 대각선으로 빠져나갈 수 있나
  await q.tapKey('KeyB', 200);
  const a0 = await b.pos(); await q.page.keyboard.down('ArrowRight'); await q.page.keyboard.down('ArrowDown'); await q.page.waitForTimeout(800); await q.page.keyboard.up('ArrowRight'); await q.page.keyboard.up('ArrowDown'); const a1 = await b.pos();
  log(' 갇힌 채 대각 이동:', Math.round(a1.x - a0.x), Math.round(a1.y - a0.y), '반려동물', JSON.stringify(await q.ev('({x:Math.round(G.game.pet.x),y:Math.round(G.game.pet.y),st:G.game.pet.state})')));
  await q.page.waitForTimeout(3000);
  log(' 3초 뒤 반려동물', JSON.stringify(await q.ev('({x:Math.round(G.game.pet.x),y:Math.round(G.game.pet.y),st:G.game.pet.state, blocked:G.world.blocked(G.game.pet.x,G.game.pet.y-4,4)})')));
  // 회수로 탈출
  await q.tapKey('KeyB', 200); await b.face('down'); await q.page.waitForTimeout(100);
  log(' 선택 없음?', await q.ev('G.debug.ui.buildState().sel'), await q.ev(`document.querySelector('.b-info').textContent`));
  await q.tapKey('Space', 200);
  log(' 회수 후', await q.ev('G.state.placed.island.length'));
  await q.tapKey('KeyB', 200);
  // 2) 문 막기: 문 앞 칸, 문 양옆, 문 앞 2칸째
  await q.ev(`G.state.placed.island.length=0; G.world.rebuildHome && G.world.rebuildHome()`);
  const tries = [[0, 0, '문 타일'], [0, 1, '문 앞 1칸'], [-1, 1, '문 앞 왼쪽'], [1, 1, '문 앞 오른쪽'], [0, 2, '문 앞 2칸'], [-1, 0, '문 왼쪽'], [1, 0, '문 오른쪽']];
  await q.ev(`G.debug.game.tp(${home.tx + 4}, ${home.ty + 4})`);
  for (const [dx, dy, label] of tries) log(' 울타리 @' + label, await q.ev(`!!G.world.place('fence', ${home.tx + dx}, ${home.ty + dy})`));
  log(' 디딤돌(바닥) @문 앞 1칸', await q.ev(`!!G.world.place('stone_path', ${home.tx}, ${home.ty + 1})`), '@문 타일', await q.ev(`!!G.world.place('stone_path', ${home.tx}, ${home.ty})`));
  await q.page.waitForTimeout(300); await q.shot('07-build-door');
  log(' 문까지 경로:', await q.ev(`!!QA.path(${home.tx}, ${home.ty + 1})`));
  // 안에서 나오면?
  await q.ev(`G.debug.game.tp(${home.tx}, ${home.ty + 1})`); await q.page.waitForTimeout(100);
  await q.hold('ArrowUp', 900); await q.page.waitForTimeout(1300);
  log(' 들어감?', await q.ev('G.world.cur'));
  const ex = await q.ev('G.world.homeExit()');
  await b.walkTo(ex.tx, ex.ty - 1); await q.hold('ArrowDown', 900); await q.page.waitForTimeout(1300);
  log(' 나옴?', await q.ev('G.world.cur'), JSON.stringify(await b.pos()), 'blocked?', await q.ev('G.world.blocked(G.game.player.x,G.game.player.y-5,5)'), '바깥으로 경로', await q.ev(`!!QA.path(${home.tx + 4}, ${home.ty + 5})`));
  // 3) 꾸미기 중 집 드나들기
  await q.ev(`G.state.placed.island.length=0; G.world.rebuildHome()`);
  await q.ev(`G.debug.game.tp(${home.tx}, ${home.ty + 1})`);
  await q.tapKey('KeyB', 200); await selFence();
  await q.hold('ArrowUp', 1200); await q.page.waitForTimeout(1300);
  log('꾸미기 중 문 밀기 →', await info(q));
  if (await q.ev('G.mode') === 'build') await q.tapKey('KeyB', 200);
  // 4) 자원 위/자원 재생 자리
  const br = await q.ev(`QA.nearest('branch')`);
  log('나뭇가지 위 울타리', await q.ev(`!!G.world.canPlace('fence', ${br.tx}, ${br.ty})`), '디딤돌', await q.ev(`!!G.world.canPlace('stone_path', ${br.tx}, ${br.ty})`));
  await q.ev(`(()=>{const n=G.world.nodeAt(${br.tx},${br.ty});G.world.harvestNode(n)})()`);
  log('주운 자리에 디딤돌', await q.ev(`!!G.world.place('stone_path', ${br.tx}, ${br.ty})`));
  await q.ev(`G.time.nextDay(420)`);
  log('다음 날: 그 칸 노드', JSON.stringify(await q.ev(`G.world.nodeAt(${br.tx},${br.ty})`)), 'res', await q.ev(`G.state.res['${br.tx},${br.ty}']`));
  await q.ev(`G.world.unplace(G.world.placedAt(${br.tx},${br.ty})); G.time.nextDay(420)`);
  log('가구 치우고 그다음 날: 노드', JSON.stringify(await q.ev(`G.world.nodeAt(${br.tx},${br.ty}) && G.world.nodeAt(${br.tx},${br.ty}).type`)));
  // 5) 물 위·모래·바위 지형
  const shore = await q.ev(`G.debug.game.goShore('sea','down')`);
  log('물 위 울타리', await q.ev(`!!G.world.canPlace('fence', ${shore.tx}, ${shore.ty + 1})`), '해변', await q.ev(`!!G.world.canPlace('fence', ${shore.tx - 1}, ${shore.ty})`));
  // 6) 더블클릭: 마지막 1개 설치 직후 같은 칸 다시 클릭 → 회수?
  await q.ev(`G.debug.game.tp(${home.tx + 3}, ${home.ty + 5})`); await q.page.waitForTimeout(200);
  await q.tapKey('KeyB', 300);
  const s = await q.ev(`(()=>{const s=[...document.querySelectorAll('.tray .slot')].find(s=>s.title==='모닥불');const r=s.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  await q.page.mouse.click(s.x, s.y); await q.page.waitForTimeout(100);
  const c = await q.ev(`(()=>{const v=G.view,c=G.world.cam,r=v.screen.getBoundingClientRect();return {x:r.left+(${home.tx + 5}*16+8-c.x)*v.scale,y:r.top+(${home.ty + 4}*16+8-c.y)*v.scale}})()`);
  await q.page.mouse.move(c.x, c.y); await q.page.waitForTimeout(100);
  await q.page.mouse.dblclick(c.x, c.y); await q.page.waitForTimeout(300);
  log('더블클릭으로 모닥불 놓기 → 설치 수', await q.ev('G.state.placed.island.filter(o=>o.id==="campfire").length'), 'inv campfire', await q.ev(`G.inv.count('campfire')`), await q.ev(`document.querySelector('.b-info').textContent`));
  await q.report('build'); await q.browser.close();
});

T('resize', async (log) => {
  const q = await fresh();
  await q.ev('G.debug.game.giveAll()');
  await q.page.keyboard.down('ArrowRight');
  for (const [w, h] of [[800, 600], [390, 780], [2560, 1440], [320, 480], [200, 200], [3840, 600], [1280, 720], [600, 1400]]) {
    await q.page.setViewportSize({ width: w, height: h }); await q.page.waitForTimeout(350);
    const v = await q.ev(`JSON.stringify({v:[G.view.w,G.view.h,G.view.scale],canvas:[G.view.screen.width,G.view.screen.height],cam:G.world.cam,p:[Math.round(G.game.player.x-G.world.cam.x),Math.round(G.game.player.y-G.world.cam.y)]})`);
    log(w + 'x' + h, v, 'hud overflow', (await q.overflow('.hud > *, .hud-menu > *')).length);
    if (w === 320 || w === 200 || w === 3840 || w === 2560) await q.shot('07-resize-' + w + 'x' + h);
  }
  await q.page.keyboard.up('ArrowRight');
  // 패널 연 채 리사이즈
  await q.tapKey('KeyC', 300); await q.page.setViewportSize({ width: 380, height: 700 }); await q.page.waitForTimeout(400);
  log('패널 연 채 380x700', JSON.stringify(await q.ev(`(()=>{const r=document.querySelector('.panel').getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})()`)), 'is-touch', await q.ev(`document.getElementById('ui').classList.contains('is-touch')`));
  await q.shot('07-resize-panel');
  await q.tapKey('Escape', 300);
  await q.shot('07-resize-narrow-notouch');
  log('좁은 창(터치 아님) HUD 겹침 검사:', await q.ev(`(()=>{const a=document.querySelector('.hud-menu').getBoundingClientRect(),b=document.querySelector('.hud-hint').getBoundingClientRect(),c=document.querySelector('.hud-pet').getBoundingClientRect();return JSON.stringify({menu:[a.left,a.top,a.right,a.bottom],pet:[c.left,c.top,c.right,c.bottom]})})()`));
  // 꾸미기 중 리사이즈
  await q.tapKey('KeyB', 300); await q.page.setViewportSize({ width: 1280, height: 720 }); await q.page.waitForTimeout(400);
  log('꾸미기 중 리사이즈', await info(q));
  await q.tapKey('KeyB', 300);
  // blur 중 키 고착
  const x0 = await q.ev('G.game.player.x');
  await q.page.keyboard.down('ArrowLeft'); await q.page.waitForTimeout(200);
  await q.ev(`window.dispatchEvent(new Event('blur'))`); await q.page.waitForTimeout(600);
  const x1 = await q.ev('G.game.player.x'); await q.page.waitForTimeout(400); const x2 = await q.ev('G.game.player.x');
  await q.page.keyboard.up('ArrowLeft');
  log('blur 후 멈춤? 이동', Math.round(x1 - x0), '→ 추가', Math.round(x2 - x1));
  // 탭 숨김: visibilitychange
  await q.ev(`Object.defineProperty(document,'hidden',{value:true,configurable:true}); Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true}); document.dispatchEvent(new Event('visibilitychange'))`);
  await q.page.waitForTimeout(300);
  log('숨김 처리 후 저장 시각 갱신?', await q.ev('Date.now()-G.state.savedAt < 2000'), 'mode', await q.ev('G.mode'));
  await q.ev(`Object.defineProperty(document,'hidden',{value:false,configurable:true}); Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true}); document.dispatchEvent(new Event('visibilitychange'))`);
  await q.report('resize'); await q.browser.close();
});

T('name', async (log) => {
  for (const [name, tag] of [['WWWWWW', 'wide'], ['   ', 'blank'], ['<b>x</b>', 'html'], ['가나다라마바', 'kor6']]) {
    const q = await open({ w: 390, h: 780, mobile: true });
    await q.click('새로 시작'); await q.click('다음');
    const inp = await q.ev(`(()=>{const i=document.querySelector('.name-input');const r=i.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
    await q.page.touchscreen.tap(inp.x, inp.y); await q.page.keyboard.press('Control+A'); await q.page.keyboard.type(name);
    await q.click('섬으로 떠나기'); await q.page.waitForTimeout(600);
    log(tag, '→ 이름', JSON.stringify(await q.ev('G.state.pet.name')), 'pet patch', await q.ev(`(()=>{const r=document.querySelector('.hud-pet').getBoundingClientRect();return [Math.round(r.left),Math.round(r.right)]})()`));
    if (tag === 'wide') {
      await q.page.setViewportSize({ width: 1280, height: 720 }); await q.page.waitForTimeout(300);
      log('  데스크톱 pet patch', await q.ev(`(()=>{const r=document.querySelector('.hud-pet').getBoundingClientRect();return [Math.round(r.left),Math.round(r.right)]})()`), 'overflow', await q.overflow('.hud-pet, .hud-pet *'));
      await q.ev(`G.inv.add('grilled_fish',1,true)`);
      await q.ev(`G.debug.ui.open('bag')`); await q.page.waitForTimeout(300);
      const slot = await q.ev(`(()=>{const s=document.querySelector('.slot[title="생선구이"]');const q=s.getBoundingClientRect();return {x:q.left+q.width/2,y:q.top+q.height/2}})()`);
      await q.page.mouse.click(slot.x, slot.y); await q.page.waitForTimeout(200);
      log('  가방 상세 overflow', await q.overflow('.bag-detail, .bag-detail *'));
      await q.shot('07-name-wide-bag');
      await q.ev(`G.debug.ui.open('journal',{tab:'pet'})`); await q.page.waitForTimeout(300); await q.shot('07-name-wide-journal');
      await q.page.setViewportSize({ width: 360, height: 640 }); await q.page.waitForTimeout(300);
      await q.ev(`G.debug.ui.open('bag')`); await q.page.waitForTimeout(300);
      log('  360 가방 상세 overflow', await q.overflow('.bag-detail, .bag-detail *'));
      await q.shot('07-name-wide-bag-m');
    }
    await q.report('name-' + tag); await q.browser.close();
  }
});

T('inv0', async (log) => {
  const q = await fresh();
  await q.ev(`G.state.inv={}; G.debug.ui.open('bag')`); await q.page.waitForTimeout(300);
  log('빈 가방 문구:', await q.ev(`document.querySelector('.bag-grid').textContent`), '| 상세:', await q.ev(`document.querySelector('.bag-detail').textContent`));
  await q.shot('07-inv-empty');
  await q.ev(`G.state.inv={berry:1, branch:0, wood:0, unknown_item:3}; G.debug.ui.open('craft'); G.debug.ui.open('bag')`); await q.page.waitForTimeout(300);
  log('0개/미정의 아이템 포함:', await q.ev(`[...document.querySelectorAll('.slot')].map(s=>s.title+':'+(s.querySelector('.cnt')?s.querySelector('.cnt').textContent:'1')).join(',')`));
  await q.click('먹기'); await q.page.waitForTimeout(300);
  log('마지막 1개 먹은 뒤:', await q.ev(`document.querySelector('.bag-grid').textContent`), 'inv', await q.ev('QA.inv()'));
  // 꾸미기 트레이 비었을 때
  await q.tapKey('Escape', 200); await q.tapKey('KeyB', 300);
  log('빈 트레이:', await q.ev(`document.querySelector('.tray').textContent`));
  await q.tapKey('Space', 200); await q.tapKey('KeyF', 200);
  await q.shot('07-tray-empty');
  await q.report('inv0'); await q.browser.close();
});

for (const name of Object.keys(tests)) {
  if (only && !only.split(',').includes(name)) continue;
  console.log('=== ' + name + ' ===');
  try { await tests[name]((...a) => console.log(...a)); } catch (e) { console.log('!! 테스트 스크립트 오류', name, e.message.split('\n')[0]); }
}
