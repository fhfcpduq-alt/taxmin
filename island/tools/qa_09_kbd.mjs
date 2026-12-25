// 키보드만으로 타이틀·패널 조작 (이중 실행 여부)
import { open } from './qa_lib.mjs';
const q = await open({ w: 1280, h: 720 });
const ev = q.ev;
const step = () => ev(`document.querySelector('.title').className`);
console.log('title', await step(), 'focus', await ev('document.activeElement.tagName+":"+document.activeElement.textContent.slice(0,10)'));
await q.tapKey('Space', 400);
console.log('Space 1 →', await step(), 'mode', await ev('G.mode'), 'focus', await ev('document.activeElement.tagName+":"+document.activeElement.textContent.slice(0,10)'));
await q.shot('09-kbd-look');
await q.tapKey('ArrowRight', 300); await q.tapKey('ArrowRight', 300);
console.log('→→ focus', await ev('document.activeElement.textContent.slice(0,10)'));
await q.tapKey('Space', 400);
console.log('Space(선택) →', await step(), await ev('JSON.stringify([...document.querySelectorAll(".pick.on")].map(e=>e.textContent))'));
await q.tapKey('ArrowDown', 300);
console.log('↓ focus', await ev('document.activeElement.textContent.slice(0,10)'));
await q.tapKey('Space', 400);
console.log('Space →', await step(), 'focus', await ev('document.activeElement.tagName+":"+document.activeElement.textContent.slice(0,10)'));
await q.shot('09-kbd-pet');
// 고양이로 이동
await q.tapKey('ArrowUp', 250); await q.tapKey('ArrowUp', 250); await q.tapKey('ArrowUp', 250);
console.log('↑↑↑ focus', await ev('document.activeElement.tagName+":"+(document.activeElement.textContent||document.activeElement.value).slice(0,10)'));
await q.tapKey('ArrowRight', 250); await q.tapKey('Space', 300);
console.log('종류 선택', await ev('JSON.stringify([...document.querySelectorAll(".pick.on")].map(e=>e.textContent))'));
// 이름 칸으로: 아래
await q.tapKey('ArrowDown', 250); await q.tapKey('ArrowRight', 250); await q.tapKey('ArrowRight', 250); await q.tapKey('ArrowRight', 250);
console.log('focus', await ev('document.activeElement.tagName+":"+(document.activeElement.textContent||document.activeElement.value).slice(0,10)'));
// 입력칸에 포커스가 가면 방향키/스페이스는?
if (await ev('document.activeElement.tagName') === 'INPUT') {
  await q.page.keyboard.type('a b');
  console.log('입력칸 값', await ev('document.activeElement.value'), 'mode', await ev('G.mode'));
  await q.tapKey('ArrowDown', 300);
  console.log('입력칸에서 ↓ focus', await ev('document.activeElement.tagName'));
  await q.page.keyboard.press('Enter'); await q.page.waitForTimeout(600);
} else { await q.tapKey('ArrowDown', 250); await q.tapKey('Space', 600); }
console.log('mode', await ev('G.mode'), await step());
if (await ev('G.mode') !== 'play') { await q.shot('09-kbd-stuck'); await ev(`G.debug.start()`); }
await q.page.waitForTimeout(500);
// 패널: 마우스로 만들기 한 번 클릭 후 Space
await ev(`G.inv.add('fiber',30,true)`);
await q.tapKey('KeyC', 300); await q.click('재료'); await q.page.waitForTimeout(200);
const rb = await ev(`(()=>{const r=[...document.querySelectorAll('.rc')].find(r=>r.querySelector('.rc-name').textContent.startsWith('밧줄'));const b=r.querySelector('.rc-btn');const q=b.getBoundingClientRect();return {x:q.left+q.width/2,y:q.top+q.height/2}})()`);
await q.page.mouse.click(rb.x, rb.y); await q.page.waitForTimeout(200);
console.log('클릭 1회 → rope', await ev(`G.inv.count('rope')`));
await q.tapKey('Space', 300);
console.log('Space 1회 → rope', await ev(`G.inv.count('rope')`), '(2면 정상, 3이면 이중 실행)');
await q.page.keyboard.press('Enter'); await q.page.waitForTimeout(300);
console.log('Enter 1회 → rope', await ev(`G.inv.count('rope')`));
await q.tapKey('KeyE', 300);
console.log('E 1회 → rope', await ev(`G.inv.count('rope')`));
// 키보드만: C 열고 방향키로 탭 이동해 만들기
await q.tapKey('Escape', 300); await q.tapKey('KeyC', 300);
console.log('C 열림 focus', await ev('document.activeElement.className+":"+document.activeElement.textContent.slice(0,8)'), 'kbd class', await ev(`document.getElementById('ui').classList.contains('kbd')`));
await q.tapKey('ArrowDown', 250); console.log(' ↓', await ev('document.activeElement.className+":"+document.activeElement.textContent.slice(0,8)'));
await q.tapKey('ArrowDown', 250); console.log(' ↓', await ev('document.activeElement.className+":"+document.activeElement.textContent.slice(0,8)'));
await q.tapKey('ArrowRight', 250); console.log(' →', await ev('document.activeElement.className+":"+document.activeElement.textContent.slice(0,8)'));
await q.shot('09-kbd-craft');
await q.tapKey('Escape', 300);
// 가방 키보드: I → Space 로 먹기
await q.tapKey('KeyI', 300);
console.log('I focus', await ev('document.activeElement.className+":"+(document.activeElement.title||"")'), 'berry', await ev(`G.inv.count('berry')`));
for (let i = 0; i < 6; i++) { const t = await ev('document.activeElement.title||""'); if (t === '산딸기') break; await q.tapKey(i < 3 ? 'ArrowRight' : 'ArrowDown', 250); }
console.log(' 산딸기 focus?', await ev('document.activeElement.title||document.activeElement.className'));
await q.tapKey('Space', 300);
console.log(' Space → berry', await ev(`G.inv.count('berry')`), 'hunger', await ev('Math.round(G.state.player.hunger)'));
await q.shot('09-kbd-bag');
await q.report('kbd');
await q.browser.close();
