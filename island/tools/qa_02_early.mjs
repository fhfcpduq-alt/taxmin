// 시나리오 2: 초반 체험을 순수 입력(키보드+마우스)으로
import { open } from './qa_lib.mjs';
import { inject, bot } from './qa_play.mjs';

const q = await open({ w: 1280, h: 720 });
const T0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - T0) / 1000).toFixed(0)}s]`, ...a);
const ev = q.ev;
await q.click('새로 시작'); await q.click('다음'); await q.click('섬으로 떠나기');
await q.page.waitForTimeout(800);
await inject(q);
const b = bot(q);
const status = async (label) => log(label, '| 목표:', await ev('QA.quest()'), '|', await ev('QA.clock()'), '| inv', await ev('QA.inv()'));

await status('시작');
// 캠프 12칸 안 초반 자원 수
log('캠프 12칸 안 자원:', await ev(`(()=>{const h=G.state.home,c={};for(const n of G.world.nodes){const d=Math.hypot(n.tx-h.tx,n.ty-h.ty);if(d<=12)c[n.type]=(c[n.type]||0)+1;}return JSON.stringify(c)})()`));
log('캠프 6칸 안 자원:', await ev(`(()=>{const h=G.state.home,c={};for(const n of G.world.nodes){const d=Math.hypot(n.tx-h.tx,n.ty-h.ty);if(d<=6)c[n.type]=(c[n.type]||0)+1;}return JSON.stringify(c)})()`));

// 1) 나뭇가지 5개
async function collect(type, item, target, solid) {
  let guard = 0; const bad = [];
  while ((await ev(`G.inv.count('${item}')`)) < target && guard++ < 14) {
    const r = await b.gather(type, solid, bad);
    if (r.res !== 'ok') { log('  gather', type, r.res, JSON.stringify(r.n)); if (r.n) bad.push([r.n.tx, r.n.ty]); else break; }
    else if (guard <= 2) log('  힌트:', r.hint, '거리(칸)', r.n.d);
  }
  return ev(`G.inv.count('${item}')`);
}
log('branch →', await collect('branch', 'branch', 5, false));
await q.page.waitForTimeout(600);
await q.shot('02-a-branch');
log('토스트:', await ev('QA.toasts()'));
await status('나뭇가지 후');
log('stone →', await collect('pebble', 'stone', 4, false));
await q.page.waitForTimeout(600);
await status('조약돌 후');

// 2) 모닥불 제작: C 키
await q.tapKey('KeyC', 400);
await q.shot('02-b-craft-tool');
log('제작 패널 탭:', await ev(`[...document.querySelectorAll('.subtab')].map(b=>b.textContent+(b.classList.contains('on')?'*':'')+(b.classList.contains('has')?'!':''))`));
log('overflow:', await q.overflow('.panel *'));
await q.click('캠핑용품');
await q.page.waitForTimeout(200);
await q.shot('02-c-craft-camp');
// 모닥불 줄의 만들기 버튼
const mk = await ev(`(()=>{const r=[...document.querySelectorAll('.rc')].find(r=>r.querySelector('.rc-name').textContent.startsWith('모닥불'));const b=r.querySelector('.rc-btn');const q=b.getBoundingClientRect();return {x:q.left+q.width/2,y:q.top+q.height/2,dis:b.disabled}})()`);
log('모닥불 버튼', mk);
await q.page.mouse.click(mk.x, mk.y);
await q.page.waitForTimeout(300);
log('inv', await ev('QA.inv()'));
await q.tapKey('Escape', 300);
log('mode after Esc:', await ev('G.mode'));
// 텐트 앞(문 아래 2칸 옆)에 서서 꾸미기
const home = await ev('G.state.home');
await b.walkTo(home.tx + 1, home.ty + 2);
await b.face('down');
await q.tapKey('KeyB', 400);
await q.shot('02-d-build0');
log('build info:', await ev(`document.querySelector('.b-info').textContent`), '| keys:', await ev(`document.querySelector('.b-keys').textContent`));
// 키보드만으로: F 로 가구 선택 → Space 로 놓기
await q.tapKey('KeyF', 300);
log('build sel:', await ev('JSON.stringify(G.debug.ui.buildState())'), await ev(`document.querySelector('.b-info').textContent`));
await q.shot('02-d-build1');
await q.tapKey('Space', 400);
log('placed:', await ev('JSON.stringify(G.state.placed.island)'), 'mode', await ev('G.mode'));
await q.shot('02-d-build2');
await q.tapKey('KeyB', 300);
log('mode after B:', await ev('G.mode'));
await q.page.waitForTimeout(1500);
log('토스트:', await ev('QA.toasts()'));
await q.shot('02-e-fire');
await status('모닥불 후');

// 3) 긴 풀 → 풀줄기 6 → 밧줄 2
log('fiber →', await collect('tallgrass', 'fiber', 6, false));
await q.tapKey('KeyC', 400);
await q.click('재료');
await q.page.waitForTimeout(200);
await q.shot('02-f-craft-mat');
for (let i = 0; i < 2; i++) {
  const rb = await ev(`(()=>{const r=[...document.querySelectorAll('.rc')].find(r=>r.querySelector('.rc-name').textContent.startsWith('밧줄'));const b=r.querySelector('.rc-btn');const q=b.getBoundingClientRect();return {x:q.left+q.width/2,y:q.top+q.height/2,dis:b.disabled}})()`);
  if (!rb.dis) await q.page.mouse.click(rb.x, rb.y);
  await q.page.waitForTimeout(250);
}
log('inv', await ev('QA.inv()'));
await q.tapKey('Escape', 300);
await status('밧줄 후');
// 4) 낚싯대: 나뭇가지 3
log('branch →', await collect('branch', 'branch', 3, false));
await q.tapKey('KeyC', 400);
await q.click('도구');
await q.page.waitForTimeout(200);
await q.shot('02-g-craft-tool');
const rod = await ev(`(()=>{const r=[...document.querySelectorAll('.rc')].find(r=>r.querySelector('.rc-name').textContent.startsWith('낚싯대'));const b=r.querySelector('.rc-btn');const q=b.getBoundingClientRect();return {x:q.left+q.width/2,y:q.top+q.height/2,dis:b.disabled}})()`);
log('낚싯대 버튼', rod);
if (!rod.dis) await q.page.mouse.click(rod.x, rod.y);
await q.page.waitForTimeout(300);
await q.tapKey('Escape', 300);
await status('낚싯대 후');

// 5) 낚시: 가장 가까운 물가로 걸어가서
const shore = await ev(`(()=>{const m=G.world.map,p=QA.pos();let best=null,bd=1e9;for(let ty=1;ty<m.h-1;ty++)for(let tx=1;tx<m.w-1;tx++){if(!QA.free(tx,ty))continue;for(const [dx,dy,d] of [[0,1,'down'],[1,0,'right'],[-1,0,'left'],[0,-1,'up']]){if(G.world.isWater(tx+dx,ty+dy)&&G.world.isWater(tx+2*dx,ty+2*dy)){const dd=Math.hypot(tx-p.tx,ty-p.ty);if(dd<bd){bd=dd;best={tx,ty,dir:d,d:dd}}}}}return best})()`);
log('물가', shore);
log(' walk', await b.walkTo(shore.tx, shore.ty));
await b.face(shore.dir);
await q.page.waitForTimeout(100);
log(' 힌트:', await ev('QA.hint()'));
await q.shot('02-h-shore');
let caught = 0;
for (let attempt = 0; attempt < 4 && !caught; attempt++) {
  await b.act(60, 200);
  log(' mode', await ev('G.mode'));
  const t0 = Date.now();
  let shot1 = false, shot2 = false;
  while (Date.now() - t0 < 40000) {
    const f = await ev('G.game.fishing ? {phase:G.game.fishing.phase,pos:G.game.fishing.pos,zc:G.game.fishing.zc,zh:G.game.fishing.zh,prog:G.game.fishing.prog} : null');
    if (!f) break;
    if (f.phase === 'wait' && !shot1) { shot1 = true; await q.shot('02-i-fish-wait'); log(' 힌트(wait):', await ev('QA.hint()')); }
    if (f.phase === 'bite') { await q.page.waitForTimeout(250); /* 사람 반응 시간 */ await q.page.keyboard.down('Space'); await q.page.waitForTimeout(40); await q.page.keyboard.up('Space'); log(' 힌트(bite):', await ev('QA.hint()')); }
    if (f.phase === 'reel') {
      if (!shot2) { shot2 = true; await q.page.waitForTimeout(200); await q.shot('02-i-fish-reel'); log(' 힌트(reel):', await ev('QA.hint()')); }
      if (f.pos < f.zc) await q.page.keyboard.down('Space'); else await q.page.keyboard.up('Space');
    }
    await q.page.waitForTimeout(30);
  }
  await q.page.keyboard.up('Space');
  await q.page.waitForTimeout(300);
  caught = await ev('G.state.stats.fish|0');
  log(' 낚시 시도', attempt, '→ 잡은 수', caught, '걸린 시간', ((Date.now() - t0) / 1000).toFixed(1));
}
await q.shot('02-j-caught');
log('토스트:', await ev('QA.toasts()'));
await status('낚시 후');

// 6) 모닥불로 가서 요리
const fire = await ev('G.state.placed.island.find(o=>o.id==="campfire")');
log('fire', fire, await b.walkTo(fire.tx, fire.ty, true));
await b.faceTile(fire.tx, fire.ty);
await q.page.waitForTimeout(100);
log(' 힌트:', await ev('QA.hint()'));
await b.act(60, 500);
await q.shot('02-k-cook');
log(' panel', await ev('G.debug.ui.panel()'));
const cook = await ev(`(()=>{const r=[...document.querySelectorAll('.rc')].find(r=>r.querySelector('.rc-name').textContent.startsWith('생선구이'));if(!r)return null;const b=r.querySelector('.rc-btn');const q=b.getBoundingClientRect();return {x:q.left+q.width/2,y:q.top+q.height/2,dis:b.disabled}})()`);
log(' 생선구이 버튼', cook);
if (cook && !cook.dis) await q.page.mouse.click(cook.x, cook.y);
await q.page.waitForTimeout(300);
await q.tapKey('Escape', 300);
// 가방 열어서 먹기
await q.tapKey('KeyI', 400);
await q.shot('02-l-bag');
log(' bag overflow:', await q.overflow('.panel *'));
const slot = await ev(`(()=>{const s=document.querySelector('.slot[title="생선구이"]');if(!s)return null;const q=s.getBoundingClientRect();return {x:q.left+q.width/2,y:q.top+q.height/2}})()`);
if (slot) { await q.page.mouse.click(slot.x, slot.y); await q.page.waitForTimeout(200); await q.click('먹기'); }
await q.page.waitForTimeout(300);
await q.shot('02-l-bag2');
await q.tapKey('Escape', 300);
await status('요리·식사 후');

// 7) 반려동물 쓰다듬기 3번: 반려동물 쪽을 보고 Space
for (let i = 0; i < 6 && (await ev('G.state.stats.petpet|0')) < 3; i++) {
  const pp = await ev('({px:G.game.player.x,py:G.game.player.y,x:G.game.pet.x,y:G.game.pet.y,st:G.game.pet.state})');
  const dx = pp.x - pp.px, dy = pp.y - pp.py;
  const dir = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
  await b.face(dir);
  await q.page.waitForTimeout(150);
  const h = await ev('QA.hint()');
  log(' pet 힌트:', h, 'dist', Math.round(Math.hypot(dx, dy)), pp.st);
  if (h && h.includes('쓰다듬')) { await b.act(60, 900); } else {
    // 반려동물 쪽으로 조금 걸어간다
    await q.hold({ left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' }[dir], 150);
    await q.page.waitForTimeout(500);
  }
}
await q.shot('02-m-pet');
await status('쓰다듬기 후');

// 8) 텐트 들어가기: 문 앞 타일로 가서 위로 밀기
log(' door walk', await b.walkTo(home.tx, home.ty + 1));
await b.face('up');
await q.page.waitForTimeout(100);
log(' 힌트(문 아래 1칸):', await ev('QA.hint()'));
await q.hold('ArrowUp', 900);
await q.page.waitForTimeout(1300);
log(' map', await ev('G.world.cur'), 'mode', await ev('G.mode'), JSON.stringify(await b.pos()));
await q.shot('02-n-home');
// 침낭으로
const bag = await ev('G.state.placed.home.find(o=>o.id==="sleeping_bag")');
log(' bag', bag, await b.walkTo(bag.tx + 1, bag.ty + 1));
await b.face('left');
await q.page.waitForTimeout(100);
log(' 힌트:', await ev('QA.hint()'));
await b.act(60, 500);
await q.shot('02-o-bed-confirm');
log(' confirm:', await ev(`document.querySelector('.cf-text') && document.querySelector('.cf-text').textContent`));
await q.click('괜찮아요');
await status('침낭(낮)');
log('실제 경과(초):', ((Date.now() - T0) / 1000).toFixed(0));
// 여기부터는 시간 건너뛰기(디버그 훅) — 18시 이후로
await ev('G.debug.game.setTime(20.5)');
await q.page.waitForTimeout(600);
await q.shot('02-p-home-night');
await b.act(60, 500);
log(' confirm:', await ev(`document.querySelector('.cf-text') && document.querySelector('.cf-text').textContent`));
await q.shot('02-q-sleep-confirm');
await q.tapKey('Space', 400); // 키보드로 확인
await q.page.waitForTimeout(700);
await q.shot('02-r-sleep-fade');
await q.page.waitForTimeout(2500);
await q.shot('02-s-morning');
log('토스트:', await ev('QA.toasts()'));
await status('아침');
// 나가기
const ex = await ev('G.world.homeExit()');
log(' exit walk', await b.walkTo(ex.tx, ex.ty - 1));
await b.face('down');
log(' 힌트:', await ev('QA.hint()'));
await q.hold('ArrowDown', 900);
await q.page.waitForTimeout(1300);
log(' map', await ev('G.world.cur'), JSON.stringify(await b.pos()));
await q.shot('02-t-day2');
await status('2일째 밖');
await q.report('early');
await q.browser.close();
