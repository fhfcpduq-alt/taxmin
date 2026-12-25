// 시나리오 5: 저장/이어하기
import { open } from './qa_lib.mjs';
import { inject, bot } from './qa_play.mjs';

const q = await open({ w: 1280, h: 720 });
const ev = q.ev;
const log = (...a) => console.log(...a);
const snap = () => ev(`JSON.stringify({p:[Math.round(G.state.player.x),Math.round(G.state.player.y),G.state.player.dir,G.state.player.map],pet:[Math.round(G.state.pet.x),Math.round(G.state.pet.y)],hunger:Math.round(G.state.player.hunger),energy:Math.round(G.state.player.energy),t:[G.state.time.day,Math.round(G.state.time.minutes),G.state.time.weather],home:G.state.home,placedI:G.state.placed.island.length,placedH:G.state.placed.home.length,inv:Object.keys(G.state.inv).length,invSum:Object.values(G.state.inv).reduce((a,b)=>a+b,0),quests:Object.keys(G.state.quests).length,res:Object.keys(G.state.res).length,aff:G.state.pet.affection,cozy:G.cozy(),mode:G.mode,cur:G.world.cur,nodes:G.world.nodes.length,settings:G.state.settings})`);

await q.click('새로 시작'); await q.click('초록 후드'); await q.click('다음'); await q.click('고양이'); await q.click('고등어'); await q.click('섬으로 떠나기');
await q.page.waitForTimeout(700);
await inject(q);
const b = bot(q);
const home = await ev('G.state.home');

// A) 저장 없이 즉시 새로고침 — 새 게임 직후 자동 저장이 되어 있나
await q.page.reload(); await q.page.waitForTimeout(600);
log('A 새 게임 직후 새로고침 → 이어하기 버튼:', JSON.stringify(await q.btn('이어하기')));
await q.shot('05-a-title-continue');
await q.click('이어하기'); await q.page.waitForTimeout(600); await inject(q);
log('A state', await snap());

// B) 진행: 채집 조금 + 디버그 지급 + 가구 배치 + 집 업그레이드
for (let i = 0; i < 3; i++) await b.gather('branch', false);
await ev('G.debug.game.giveAll()');
// 꾸미기: 마우스로 캠프 주변에 놓기
await q.tapKey('KeyB', 300);
const place = async (name, tx, ty) => {
  const s = await ev(`(()=>{const s=[...document.querySelectorAll('.tray .slot')].find(s=>s.title==='${name}');if(!s)return null;const r=s.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,off:s.classList.contains('off')}})()`);
  if (!s) { log('  tray에 없음', name); return; }
  await q.page.mouse.click(s.x, s.y); await q.page.waitForTimeout(120);
  const c = await ev(`(()=>{const v=G.view,c=G.world.cam,r=v.screen.getBoundingClientRect();return {x:r.left+(${tx}*16+8-c.x)*v.scale,y:r.top+(${ty}*16+8-c.y)*v.scale}})()`);
  await q.page.mouse.move(c.x, c.y); await q.page.waitForTimeout(120);
  const st = await ev('JSON.stringify(G.debug.ui.buildState())');
  await q.page.mouse.click(c.x, c.y); await q.page.waitForTimeout(150);
  log('  place', name, tx, ty, st, '→ placed', await ev('G.state.placed[G.world.cur].length'));
};
await place('모닥불', home.tx + 2, home.ty + 3);
await place('통나무 의자', home.tx + 1, home.ty + 3);
await place('작업대', home.tx - 4, home.ty + 1);
await place('캠핑 의자', home.tx + 3, home.ty + 3);
await place('해먹', home.tx + 4, home.ty + 1);
await place('랜턴 걸이', home.tx - 2, home.ty + 3);
await q.shot('05-b-camp-build');
await q.tapKey('KeyB', 300);
log('B cozy', await ev('G.cozy()'), 'mode', await ev('G.mode'));
await q.shot('05-b-camp');
// 집 업그레이드: 제작 → 집 탭 → 짓기
await q.tapKey('KeyC', 300); await q.click('집'); await q.page.waitForTimeout(200);
await q.shot('05-c-home-tab');
log('  home tab overflow', await q.overflow('.panel *'));
await q.click('짓기'); await q.page.waitForTimeout(400);
await q.shot('05-c-home-tab2');
await q.tapKey('Escape', 500);
await q.shot('05-d-belltent');
log('B after upgrade', await snap());
// 설정에서 저장하기
await q.tapKey('Escape', 300);
await q.shot('05-e-settings');
log('  settings overflow', await q.overflow('.panel *'));
await q.click('저장하기'); await q.page.waitForTimeout(200);
log('  save note:', await ev(`document.querySelector('.save-note').textContent`));
await q.tapKey('Escape', 300);
const before = await snap();
await q.page.reload(); await q.page.waitForTimeout(600);
await q.shot('05-f-title2');
log('  이어하기 버튼:', JSON.stringify(await q.btn('이어하기')));
await q.click('이어하기'); await q.page.waitForTimeout(700); await inject(q);
const after = await snap();
log('B before', before); log('B after ', after); log('B same?', before === after);
await q.shot('05-g-restored');

// C) 저장 버튼 없이 30초 플레이 후 새로고침(자동 저장 60초·visibilitychange 의존) — 무엇을 잃나
for (let i = 0; i < 4; i++) await b.gather('tallgrass', false);
const c0 = await snap();
await q.page.reload(); await q.page.waitForTimeout(600);
await q.click('이어하기'); await q.page.waitForTimeout(700); await inject(q);
const c1 = await snap();
log('C before reload(저장 안 함)', c0); log('C after ', c1); log('C same?', c0 === c1);

// D) 집 안에서 저장 후 복원
await ev('G.debug.game.giveAll()');
log('D door walk', await b.walkTo(home.tx, home.ty + 1));
await q.hold('ArrowUp', 900); await q.page.waitForTimeout(1300);
log('D map', await ev('G.world.cur'));
await ev(`G.inv.add('rug',1,true);G.inv.add('stool',1,true);G.inv.add('picture',1,true);G.inv.add('plant_pot',1,true)`);
await q.tapKey('KeyB', 300);
await place('러그', 4, 4);
await place('스툴', 6, 3);
await place('꽃 액자', 2, 1);
await place('화분', 7, 2);
await q.shot('05-h-home-build');
await q.tapKey('KeyB', 300);
await b.walkTo(5, 5);
await q.tapKey('Escape', 300); await q.click('저장하기'); await q.tapKey('Escape', 300);
const d0 = await snap();
await q.shot('05-i-home-before');
await q.page.reload(); await q.page.waitForTimeout(600);
await q.click('이어하기'); await q.page.waitForTimeout(800); await inject(q);
const d1 = await snap();
log('D before', d0); log('D after ', d1); log('D same?', d0 === d1);
await q.shot('05-j-home-restored');
// 집에서 나가기 가능한가
const ex = await ev('G.world.homeExit()');
log('D exit walk', await b.walkTo(ex.tx, ex.ty - 1));
await q.hold('ArrowDown', 900); await q.page.waitForTimeout(1300);
log('D map after exit', await ev('G.world.cur'), JSON.stringify(await b.pos()));
await q.shot('05-k-outside');

// E) 타이틀로 → 이어하기
await q.tapKey('Escape', 300); await q.click('타이틀로'); await q.page.waitForTimeout(300);
await q.shot('05-l-confirm-title');
await q.click('돌아가기'); await q.page.waitForTimeout(600);
await q.shot('05-m-title3');
log('E mode', await ev('G.mode'), 'hud visible?', await ev(`getComputedStyle(document.querySelector('.hud')).display`));
await q.click('이어하기'); await q.page.waitForTimeout(700);
log('E after continue', await snap());

// F) 처음부터 다시
await q.tapKey('Escape', 300); await q.click('처음부터 다시'); await q.page.waitForTimeout(300);
await q.shot('05-n-confirm-reset');
log('F confirm text:', await ev(`document.querySelector('.cf-text').textContent`), '| focus:', await ev('document.activeElement && document.activeElement.textContent'));
await q.click('지우고 다시'); await q.page.waitForTimeout(600);
log('F mode', await ev('G.mode'), 'hasSave', await ev('G.hasSave()'), '이어하기:', JSON.stringify(await q.btn('이어하기')));
await q.shot('05-o-title-reset');
await q.click('새로 시작'); await q.click('다음'); await q.click('섬으로 떠나기'); await q.page.waitForTimeout(800);
log('F new game', await snap());
await q.shot('05-p-newgame');
await q.report('save');
await q.browser.close();
