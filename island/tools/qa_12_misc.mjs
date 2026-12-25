import { open } from './qa_lib.mjs';
import { inject, bot } from './qa_play.mjs';
const q = await open({ w: 1280, h: 720 });
const ev = q.ev;
await q.click('새로 시작'); await q.click('다음'); await q.click('섬으로 떠나기'); await q.page.waitForTimeout(600); await inject(q);
const b = bot(q);
// 1) 설정 유지: 음량 0 → 처음부터 다시 → 새 게임
await q.tapKey('Escape', 300);
const sl = await ev(`[...document.querySelectorAll('.sl')].map(e=>{const r=e.getBoundingClientRect();return {x:r.left,y:r.top+r.height/2,w:r.width}})`);
await q.page.mouse.click(sl[0].x + 2, sl[0].y); await q.page.mouse.click(sl[1].x + 2, sl[1].y); await q.page.waitForTimeout(200);
console.log('음량 0 설정', await ev('JSON.stringify(G.state.settings)'), 'audio', await ev('JSON.stringify(G.audio._state().vol)'));
await q.click('타이틀로'); await q.click('돌아가기'); await q.page.waitForTimeout(500);
console.log('타이틀: state.settings', await ev('JSON.stringify(G.state.settings)'), 'audio', await ev('JSON.stringify(G.audio._state().vol)'));
await q.click('이어하기'); await q.page.waitForTimeout(500);
console.log('이어하기 후', await ev('JSON.stringify(G.state.settings)'), 'audio', await ev('JSON.stringify(G.audio._state().vol)'));
await q.tapKey('Escape', 300); await q.click('처음부터 다시'); await q.click('지우고 다시'); await q.page.waitForTimeout(500);
await q.click('새로 시작'); await q.click('다음'); await q.click('섬으로 떠나기'); await q.page.waitForTimeout(600); await inject(q);
console.log('처음부터 다시 → 새 게임 후', await ev('JSON.stringify(G.state.settings)'), 'audio', await ev('JSON.stringify(G.audio._state().vol)'));
// 새로고침 후 타이틀(이어하기 전) 음량은 저장값을 따르나
await q.tapKey('Escape', 300);
const sl2 = await ev(`[...document.querySelectorAll('.sl')].map(e=>{const r=e.getBoundingClientRect();return {x:r.left,y:r.top+r.height/2,w:r.width}})`);
await q.page.mouse.click(sl2[0].x + 2, sl2[0].y); await q.page.mouse.click(sl2[1].x + 2, sl2[1].y); await q.click('저장하기'); await q.tapKey('Escape', 200);
await q.page.reload(); await q.page.waitForTimeout(500);
await q.page.mouse.click(30, 30); await q.page.waitForTimeout(400);
console.log('음량 0 저장 후 새로고침, 타이틀에서 audio vol', await ev('JSON.stringify(G.audio._state())'));
await q.click('이어하기'); await q.page.waitForTimeout(500); await inject(q);
// 2) 사방 울타리로 가두기(직접 배치) → 탈출 가능?
const p = await b.pos();
await ev(`G.inv.add('fence',8,true); G.game.pet.x=G.game.player.x+80; for (const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]) G.world.place('fence', ${p.tx}+dx, ${p.ty}+dy)`);
await q.page.waitForTimeout(300);
const a0 = await b.pos(); await q.hold('ArrowRight', 500); await q.hold('ArrowUp', 500); const a1 = await b.pos();
console.log('가둠: 설치', await ev('G.state.placed.island.length'), '이동량', Math.round(a1.x - a0.x), Math.round(a1.y - a0.y));
await q.page.waitForTimeout(2500);
console.log(' 반려동물', await ev('JSON.stringify({x:Math.round(G.game.pet.x),y:Math.round(G.game.pet.y),st:G.game.pet.state,d:Math.round(Math.hypot(G.game.pet.x-G.game.player.x,G.game.pet.y-G.game.player.y))})'));
await q.shot('12-trapped');
await q.tapKey('KeyB', 300); await b.face('down'); await q.page.waitForTimeout(150);
console.log(' 꾸미기 안내:', await ev(`document.querySelector('.b-info').textContent`), JSON.stringify(await ev('G.debug.ui.buildState()')));
await q.tapKey('Space', 300);
console.log(' 회수 후 설치 수', await ev('G.state.placed.island.length'));
await q.tapKey('KeyB', 300);
// 3) 배치한 가구 위에 서 있는 채로 집 업그레이드 등은 생략. 낚싯대 없이 물가에서 Space
await ev(`G.debug.game.goShore('sea','down')`); await q.page.waitForTimeout(300);
console.log('낚싯대 없이 물가 힌트:', await ev('QA.hint()'));
// 4) 도끼로 야자나무/덤불, 곡괭이 없이 바위
await ev(`(()=>{const n=QA.nearest('rock');for(const [dx,dy] of [[0,1],[1,0],[-1,0],[0,-1]]){if(QA.free(n.tx+dx,n.ty+dy)){G.debug.game.tp(n.tx+dx,n.ty+dy);return}}})()`); await q.page.waitForTimeout(200);
const r = await ev(`QA.nearest('rock')`); await b.faceTile(r.tx, r.ty); await q.page.waitForTimeout(150);
console.log('곡괭이 없이 바위 힌트:', await ev('QA.hint()')); await q.tapKey('Space', 400); console.log(' toast', await ev('QA.toasts()'));
// 5) 밤 22시 이후 해먹
await ev(`G.inv.add('hammock',1,true); const h=G.state.home; G.world.place('hammock',h.tx+3,h.ty+3); G.debug.game.tp(h.tx+3,h.ty+4); G.debug.game.face('up'); G.debug.game.setTime(22.5)`); await q.page.waitForTimeout(300);
console.log('밤 해먹 힌트:', await ev('QA.hint()')); await q.tapKey('Space', 400); console.log(' toast', await ev('QA.toasts()'), 'cf', await ev(`!document.querySelector('.confirm').hidden`));
// 6) 쓰다듬기 6번(하루 5번 제한)
await ev(`G.debug.game.setTime(10)`);
for (let i = 0; i < 7; i++) { await ev(`G.debug.game.face(G.game.player.dir)`); const pp = await ev('({px:G.game.player.x,py:G.game.player.y,x:G.game.pet.x,y:G.game.pet.y})'); const dx = pp.x - pp.px, dy = pp.y - pp.py; await b.face(Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down')); await q.page.waitForTimeout(120); await q.tapKey('Space', 750); }
console.log('쓰다듬기 7회: petpet', await ev('G.state.stats.petpet'), 'affection', await ev('G.state.pet.affection'), 'pettedToday', await ev('G.state.pet.pettedToday'), 'toasts', await ev('QA.toasts()'));
await q.report('misc'); await q.browser.close();
