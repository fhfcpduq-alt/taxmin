// UI 2차 자동 검증
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const root = '/home/user/taxmin/island';
const { chromium } = createRequire(root + '/tools/x.mjs')('playwright');
const browser = await chromium.launch();
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' → ' + JSON.stringify(extra) : '')); } };
const errors = [];
async function open(opts) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }, opts || {}));
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message + '\n' + (e.stack || '')));
  await page.route('**/cdn.jsdelivr.net/**', (r) => { const f = path.join(root, 'fonts', path.basename(new URL(r.request().url()).pathname)); r.fulfill({ path: f, contentType: 'font/woff2' }).catch(() => r.abort()); });
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
  await page.waitForTimeout(400);
  return { ctx, page };
}
const key = async (page, code, ms) => { await page.keyboard.down(code); await page.waitForTimeout(ms || 60); await page.keyboard.up(code); await page.waitForTimeout(90); };
const PLACE = (id) => `(() => { const d=G.world.homeDoor(); for (const [dx,dy] of [[2,3],[3,3],[-4,3],[2,4],[4,2],[0,3]]) { const o=G.world.place('${id}', d.tx+dx, d.ty+dy); if(o) return o; } return null; })()`;

/* ── 1. 요리 패널: 장작 넣기 ── */
{
  console.log('요리 패널 · 불');
  const { ctx, page } = await open();
  await page.evaluate(`G.debug.start(); window.F=${PLACE('campfire')}; G.inv.add('wood',2,true); F.fuel=300; G.target=F; G.bus.emit('ui:open','cook'); 1`);
  await page.waitForTimeout(400);
  ok('패널 열림 + mode panel', await page.evaluate(`G.debug.ui.panel()==='cook' && G.mode==='panel'`));
  ok('불 상태 영역 보임', await page.evaluate(`!!document.querySelector('.firebox .fb-btn')`));
  ok('문구 "불 5시간 남음"', await page.evaluate(`document.querySelector('.fb-label').textContent`) === '불 5시간 남음');
  const before = await page.evaluate(`({fuel:F.fuel, wood:G.inv.count('wood'), w:document.querySelector('.fb-bar i').style.width})`);
  await page.click('.fb-btn');
  await page.waitForTimeout(150);
  const after = await page.evaluate(`({fuel:F.fuel, wood:G.inv.count('wood'), w:document.querySelector('.fb-bar i').style.width, label:document.querySelector('.fb-label').textContent, stock:document.querySelector('.fb-stock').textContent})`);
  ok('fuel 증가 (300→540)', after.fuel === 540, after);
  ok('가방의 나무 감소 (2→1)', after.wood === 1 && before.wood === 2, after);
  ok('막대 갱신', parseFloat(after.w) > parseFloat(before.w), [before.w, after.w]);
  ok('문구 갱신 "불 9시간 남음"', after.label === '불 9시간 남음', after.label);
  ok('보유 수 표시 갱신', after.stock === '12', after.stock); // 나무 1, 나뭇가지 2
  // 가득
  await page.evaluate(`F.fuel = G.fire.MAX; 1`);
  await page.click('.fb-btn'); await page.waitForTimeout(100);
  ok('가득 → "장작이 가득해요"', (await page.evaluate(`document.querySelector('.fb-note').textContent`)) === '장작이 가득해요');
  ok('가득일 때 가방 그대로', (await page.evaluate(`G.inv.count('wood')`)) === 1);
  // 없음
  await page.evaluate(`F.fuel = 100; G.inv.remove('wood', G.inv.count('wood')); G.inv.remove('branch', G.inv.count('branch')); 1`);
  await page.click('.fb-btn'); await page.waitForTimeout(100);
  ok('없음 → "나무나 나뭇가지가 필요해요"', (await page.evaluate(`document.querySelector('.fb-note').textContent`)) === '나무나 나뭇가지가 필요해요');
  // 실시간: 시간이 흐르면 막대가 줄어든다
  const w0 = await page.evaluate(`document.querySelector('.fb-bar i').style.width`);
  await page.evaluate(`G.time.advance(30); 1`); // 45분
  await page.waitForTimeout(450);
  const live = await page.evaluate(`({w:document.querySelector('.fb-bar i').style.width, label:document.querySelector('.fb-label').textContent})`);
  ok('열려 있는 동안 막대가 줄어듦', parseFloat(live.w) < parseFloat(w0), [w0, live.w]);
  ok('1시간 미만 → "곧 꺼져요"', live.label === '곧 꺼져요', live.label);
  await page.evaluate(`G.time.advance(60); 1`);
  await page.waitForTimeout(450);
  ok('꺼지면 "불이 꺼졌어요" + 요리 불가 안내', await page.evaluate(`document.querySelector('.fb-label').textContent==='불이 꺼졌어요' && document.querySelector('.firebox').classList.contains('out') && [...document.querySelectorAll('.rc-why')].some(e=>e.textContent.includes('불이 꺼져'))`));
  // 다시 붙이기 → 요리 가능
  await page.evaluate(`G.inv.add('branch',2,true); G.inv.add('berry',3,true); 1`);
  await page.click('.fb-btn'); await page.waitForTimeout(150);
  ok('장작을 넣으면 다시 켜지고 요리 가능', await page.evaluate(`G.fire.isLit(F) && !document.querySelector('.firebox').classList.contains('out') && !!document.querySelector('.rc.can')`));
  await key(page, 'Escape');
  ok('닫으면 mode play', await page.evaluate(`G.mode==='play' && G.debug.ui.panel()===null`));
  // G.target 없음 → 영역 숨김(구버전 경로)
  await page.evaluate(`G.target=null; G.bus.emit('ui:open','cook'); 1`);
  await page.waitForTimeout(200);
  ok('G.target 없으면 불 영역 숨김', await page.evaluate(`G.debug.ui.panel()==='cook' && !document.querySelector('.firebox') && !!document.querySelector('.cook-head')`));
  await key(page, 'Escape');
  // 키보드만으로 장작 넣기
  await page.evaluate(`G.inv.add('wood',3,true); G.inv.add('mushroom',2,true); F.fuel=200; G.target=F; G.bus.emit('ui:open','cook'); 1`);
  await page.waitForTimeout(350);
  await key(page, 'ArrowDown'); // 포커스 잡기(만들 수 있는 요리의 버튼)
  await key(page, 'ArrowUp');
  const foc = await page.evaluate(`document.activeElement && document.activeElement.className`);
  ok('키보드: 위로 → [장작 넣기]에 포커스', /fb-btn/.test(foc || ''), foc);
  await key(page, 'Space');
  ok('키보드: Space → fuel 증가', (await page.evaluate(`F.fuel`)) === 440, await page.evaluate(`F.fuel`));
  await key(page, 'Escape');
  await ctx.close();
}

/* ── 2. 훈제 패널 ── */
{
  console.log('훈제 패널');
  const { ctx, page } = await open();
  await page.evaluate(`G.debug.start(); window.O=${PLACE('smokehouse')}; G.inv.add('meat_raw',3,true); G.inv.add('mackerel',2,true); G.target=O; G.bus.emit('ui:open','smoke'); 1`);
  await page.waitForTimeout(400);
  ok('패널 열림', await page.evaluate(`G.debug.ui.panel()==='smoke' && G.mode==='panel'`));
  ok('탭: [훈제]+기본 탭', (await page.evaluate(`[...document.querySelectorAll('.p-tab')].map(e=>e.textContent).join(',')`)) === '훈제,가방,제작,수첩,설정');
  ok('칸 4개, 모두 빈 칸', await page.evaluate(`document.querySelectorAll('.sm-slot').length===4 && document.querySelectorAll('.sm-slot.s-empty').length===4`));
  ok('[모두 꺼내기] 비활성', await page.evaluate(`document.querySelector('.sm-take').disabled`));
  ok('안내 문구(G.SMOKE 값)', (await page.evaluate(`document.querySelector('.smoke .cook-head').textContent`)) === '넣어 두고 다른 일을 해도 돼요. 생선 3시간, 고기 4시간.');
  ok('후보 2줄(생고기·고등어)', (await page.evaluate(`document.querySelectorAll('.sm-row').length`)) === 2);
  // 넣기(버튼)
  await page.click('.sm-row .rc-btn');
  await page.waitForTimeout(150);
  let st = await page.evaluate(`({n:G.smoke.slots(O).length, inv:G.inv.count('meat_raw') + G.inv.count('mackerel'), on:document.querySelectorAll('.sm-slot.s-on').length, txt:document.querySelector('.sm-slot .sm-st').textContent})`);
  ok('넣기 → slots 1, 가방 −1', st.n === 1 && st.inv === 4 && st.on === 1, st);
  ok('진행 문구 "약 n시간 남음"', /^약 [34]시간 남음$/.test(st.txt), st.txt);
  // 줄을 눌러도 들어간다
  await page.click('.sm-row .rc-name');
  await page.waitForTimeout(150);
  ok('줄을 눌러도 넣기', (await page.evaluate(`G.smoke.slots(O).length`)) === 2);
  // 진행 막대 실시간
  const w0 = await page.evaluate(`document.querySelector('.sm-slot.s-on .sm-bar i').style.width`);
  await page.evaluate(`G.time.advance(40); 1`); // 60분
  await page.waitForTimeout(450);
  const w1 = await page.evaluate(`document.querySelector('.sm-slot.s-on .sm-bar i').style.width`);
  ok('진행 막대 실시간 갱신', parseFloat(w1) > parseFloat(w0 || '0'), [w0, w1]);
  // 가득 채우기
  await page.click('.sm-row .rc-btn'); await page.waitForTimeout(120);
  await page.click('.sm-row .rc-btn'); await page.waitForTimeout(120);
  st = await page.evaluate(`({n:G.smoke.slots(O).length, dis:[...document.querySelectorAll('.sm-row .rc-btn')].every(b=>b.disabled), rows:document.querySelectorAll('.sm-row').length, note:document.querySelector('.sm-note').textContent})`);
  ok('4칸이 차면 넣기 비활성 + "칸이 가득 찼어요"', st.n === 4 && st.dis && st.rows > 0 && st.note === '칸이 가득 찼어요', st);
  // 시간 경과 → 완성
  await page.evaluate(`G.time.advance(300); 1`);
  await page.waitForTimeout(450);
  st = await page.evaluate(`({done:document.querySelectorAll('.sm-slot.s-done').length, txt:[...document.querySelectorAll('.sm-slot .sm-st')].map(e=>e.textContent), take:!document.querySelector('.sm-take').disabled, ready:G.smoke.ready(O)})`);
  ok('advance(300) 뒤 "완성" 표시 4칸', st.done === 4 && st.txt.every((t) => t === '완성') && st.ready === 4, st);
  ok('[모두 꺼내기] 활성', st.take);
  await page.click('.sm-take');
  await page.waitForTimeout(150);
  st = await page.evaluate(`({jerky:G.inv.count('jerky'), sf:G.inv.count('smoked_fish'), n:G.smoke.slots(O).length, empty:document.querySelectorAll('.sm-slot.s-empty').length, take:document.querySelector('.sm-take').disabled, note:document.querySelector('.sm-note').textContent})`);
  ok('모두 꺼내기 → 가방에 jerky·훈제 생선', st.jerky >= 1 && st.jerky + st.sf === 4 && st.n === 0 && st.empty === 4 && st.take, st);
  ok('꺼낸 뒤 안내', /가방에 넣었어요$/.test(st.note), st.note);
  // 후보 없음
  await page.evaluate(`for (const it of G.smoke.candidates()) G.inv.remove(it.id, it.n); 1`);
  await page.waitForTimeout(200);
  ok('후보 없으면 안내', (await page.evaluate(`(document.querySelector('.sm-list .empty')||{}).textContent`)) === '훈제할 생선이나 고기가 없어요.');
  await key(page, 'Escape');
  ok('닫으면 mode play', await page.evaluate(`G.mode==='play'`));

  // 키보드만으로
  await page.evaluate(`G.inv.add('meat_raw',2,true); G.inv.add('carp',1,true); G.target=O; G.bus.emit('ui:open','smoke'); 1`);
  await page.waitForTimeout(350);
  await key(page, 'ArrowDown');
  let foc = await page.evaluate(`document.activeElement.textContent + '|' + document.activeElement.closest('.sm-row')?.querySelector('.rc-name').firstChild.textContent`);
  ok('키보드: 첫 [넣기]에 포커스', /^넣기\|/.test(foc), foc);
  await key(page, 'Space');
  await key(page, 'ArrowDown');
  await key(page, 'Space');
  ok('키보드: Space로 2개 넣음', (await page.evaluate(`G.smoke.slots(O).length`)) === 2, await page.evaluate(`G.smoke.slots(O).length`));
  await page.evaluate(`G.time.advance(300); 1`);
  await page.waitForTimeout(450);
  for (let i = 0; i < 4; i++) { if (/sm-take/.test(await page.evaluate(`document.activeElement.className`))) break; await key(page, 'ArrowUp'); }
  foc = await page.evaluate(`document.activeElement.className`);
  ok('키보드: 위로 → [모두 꺼내기]', /sm-take/.test(foc), foc);
  await key(page, 'Space');
  st = await page.evaluate(`({n:G.smoke.slots(O).length, got:G.inv.count('jerky')+G.inv.count('smoked_fish'), foc:document.activeElement && document.activeElement.className, dis:document.activeElement && document.activeElement.disabled})`);
  ok('키보드: Space → 꺼냄', st.n === 0 && st.got === 6, st);
  ok('키보드: 꺼낸 뒤 포커스가 살아 있음', st.foc && st.foc !== '' && !st.dis && !/sm-take/.test(st.foc), st);
  await key(page, 'ArrowDown');
  await key(page, 'Space');
  ok('키보드: 이어서 다시 넣기 가능', (await page.evaluate(`G.smoke.slots(O).length`)) === 1);
  await key(page, 'Escape');
  ok('키보드: Esc → mode play', await page.evaluate(`G.mode==='play'`));
  // 대상 없이 열기
  await page.evaluate(`G.target=null; G.world.unplace(O); G.bus.emit('ui:open','smoke'); 1`);
  await page.waitForTimeout(200);
  ok('훈제소가 없으면 열리지 않음', await page.evaluate(`G.mode==='play' && G.debug.ui.panel()===null`));
  await ctx.close();
}

/* ── 3. 배너 대기열 ── */
for (const [label, opts] of [['데스크톱', null], ['세로 폰', { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }]]) {
  console.log('배너 대기열 · ' + label);
  const { ctx, page } = await open(opts);
  await page.evaluate(`G.debug.start(); G.bus.emit('blueprint:found', G.BLUEPRINTS[2]); G.bus.emit('quest:done', G.QUESTS[2]); G.bus.emit('blueprint:found', G.BLUEPRINTS[0]); G.bus.emit('fish:caught', {id:'eel', size:55, isNew:true}); 1`);
  let max = 0; const seen = [];
  for (let i = 0; i < 150; i++) {
    const r = await page.evaluate(`[...document.querySelectorAll('.toasts-top .toast.qdone, .toasts-top .toast.fishcard')].map(e => (e.querySelector('.qd-t, .fc-name')||{}).textContent)`);
    max = Math.max(max, r.length);
    for (const t of r) if (seen[seen.length - 1] !== t) seen.push(t);
    if (i > 10 && r.length === 0) break;
    await page.waitForTimeout(100);
  }
  ok('동시에 보이는 배너는 1개', max === 1, max);
  ok('4개가 차례로 모두 뜸', seen.join('>') === '목수의 도안>모닥불 피우기>사냥꾼의 쪽지>뱀장어', seen);
  await page.evaluate(`G.bus.emit('blueprint:found', G.BLUEPRINTS[2]); 1`);
  await page.waitForTimeout(250);
  const txt = await page.evaluate(`document.querySelector('.toast.bp').innerText.replace(/\\s+/g,' ')`);
  ok('설계도 배너 문구', txt.includes('유리병 편지를 찾았어요') && txt.includes('목수의 도안') && txt.includes('새로 만들 수 있어요') && txt.includes('나무 그네') && txt.includes('통나무 벤치'), txt);
  await ctx.close();
}

/* ── 3-2. 패널이 열려 있는 동안 배너는 줄에서 기다린다 ── */
for (const [label, opts] of [['데스크톱', null], ['세로 폰', { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }], ['가로 폰', { viewport: { width: 780, height: 360 }, hasTouch: true, isMobile: true }]]) {
  console.log('패널 중 배너 붙잡기 · ' + label);
  const { ctx, page } = await open(opts);
  const CARDS = `[...document.querySelectorAll('.toasts-top .toast.qdone, .toasts-top .toast.fishcard')].map(e => (e.querySelector('.qd-t, .fc-name')||{}).textContent)`;
  await page.evaluate(`G.debug.start(); G.debug.ui.open('bag'); 1`);
  await page.waitForTimeout(250);
  await page.evaluate(`G.bus.emit('quest:done', G.QUESTS[2]); G.bus.emit('blueprint:found', G.BLUEPRINTS[0]); G.bus.emit('fish:caught', {id:'eel', size:55, isNew:true}); 1`);
  let maxOpen = 0;
  for (let i = 0; i < 12; i++) { maxOpen = Math.max(maxOpen, (await page.evaluate(CARDS)).length); await page.waitForTimeout(100); }
  ok('패널 열린 채 3개 emit → 보이는 배너 0', maxOpen === 0, maxOpen);
  ok('3개가 줄에서 기다림', await page.evaluate(`JSON.stringify(G.debug.ui.banners())`) === '{"shown":0,"queued":3}', await page.evaluate(`G.debug.ui.banners()`));
  // 다른 패널로 옮겨도 계속 기다린다
  await page.evaluate(`G.debug.ui.open('journal'); 1`);
  await page.waitForTimeout(500);
  ok('패널을 옮겨도 계속 기다림', (await page.evaluate(CARDS)).length === 0 && await page.evaluate(`G.debug.ui.banners().queued`) === 3);
  // 한 줄 알림은 패널 중에도 바로 뜬다
  await page.evaluate(`G.debug.ui.toast('가방이 가득 찼어요'); 1`);
  await page.waitForTimeout(150);
  ok('한 줄 알림은 패널 중에도 뜸', await page.evaluate(`[...document.querySelectorAll('.toasts-top .toast.msg')].some(e => e.textContent.includes('가방이 가득 찼어요'))`));
  await page.evaluate(`G.debug.ui.close(); 1`);
  let max = 0; const seen = [];
  for (let i = 0; i < 150; i++) {
    const r = await page.evaluate(CARDS);
    max = Math.max(max, r.length);
    for (const t of r) if (seen[seen.length - 1] !== t) seen.push(t);
    if (i > 10 && r.length === 0) break;
    await page.waitForTimeout(100);
  }
  ok('패널을 닫으면 1개씩', max === 1, max);
  ok('닫은 뒤 3개가 차례로 모두 뜸', seen.join('>') === '모닥불 피우기>사냥꾼의 쪽지>뱀장어', seen);
  // 떠 있던 배너는 패널을 열면 거뒀다가 닫으면 다시 보여 준다
  await page.evaluate(`G.bus.emit('quest:done', G.QUESTS[2]); 1`);
  await page.waitForTimeout(400);
  ok('패널 밖에서는 바로 뜸', (await page.evaluate(CARDS)).length === 1);
  await page.evaluate(`G.debug.ui.open('bag'); 1`);
  await page.waitForTimeout(200);
  ok('패널을 열면 떠 있던 배너를 거둠', (await page.evaluate(CARDS)).length === 0 && await page.evaluate(`G.debug.ui.banners().queued`) === 1, await page.evaluate(`G.debug.ui.banners()`));
  await page.evaluate(`G.debug.ui.close(); 1`);
  await page.waitForTimeout(700);
  ok('닫으면 다시 뜸', (await page.evaluate(CARDS)).join() === '모닥불 피우기', await page.evaluate(CARDS));
  await ctx.close();
}

/* ── 4. 수첩 · 제작 ── */
{
  console.log('수첩 · 제작 목록');
  const { ctx, page } = await open();
  await page.evaluate(`G.debug.start(); G.debug.ui.open('journal',{tab:'dex'}); 1`);
  await page.waitForTimeout(250);
  ok('물고기 도감 16종', await page.evaluate(`document.querySelectorAll('.dex .fish').length===16 && document.querySelector('.j-page .sec').textContent.includes('/16')`));
  await page.evaluate(`G.debug.ui.tab('bottles'); 1`);
  await page.waitForTimeout(200);
  ok('유리병 편지 4칸(모두 물음표)', await page.evaluate(`document.querySelectorAll('.bottle').length===4 && document.querySelectorAll('.bottle.got').length===0 && document.querySelector('.bottle .bt-q').textContent==='?' && document.querySelector('.bottle .bt-desc').textContent==='섬 끝자락 어딘가에…'`));
  await page.evaluate(`G.blueprints.find(); G.blueprints.find(); 1`);
  await page.waitForTimeout(300);
  ok('찾으면 이름·설명으로 바뀜(열린 채 갱신)', await page.evaluate(`document.querySelectorAll('.bottle.got').length===2 && document.querySelector('.bottle.got .bt-name').textContent===G.BLUEPRINTS[0].name && document.querySelector('.bottle.got .bt-desc').textContent===G.BLUEPRINTS[0].desc && document.querySelector('.j-page .sec').textContent==='유리병 편지 · 2/4'`));
  // blueprint 목표 진행 표시
  await page.evaluate(`for (const q of G.QUESTS) { if (q.id==='bottles') break; G.state.quests[q.id]=true; } G.debug.ui.tab('goals'); 1`);
  await page.waitForTimeout(200);
  const g = await page.evaluate(`({t:document.querySelector('.goal .g-title').textContent, n:document.querySelector('.goal .g-num').textContent, hud:document.querySelector('.q-prog').textContent})`);
  ok("goal.type 'blueprint' 진행 2/4", g.t === '섬의 비밀' && g.n === '2/4', g);
  await page.evaluate(`G.debug.ui.close(); 1`);
  await page.waitForTimeout(350);
  ok('HUD 목표도 2/4', (await page.evaluate(`document.querySelector('.q-title').textContent + ' ' + document.querySelector('.q-prog').textContent`)) === '섬의 비밀 2/4');
  // 제작 목록: 설계도 잠금
  await page.evaluate(`G.debug.ui.open('craft',{tab:'camp'}); 1`);
  await page.waitForTimeout(250);
  const rows = await page.evaluate(`[...document.querySelectorAll('.rc')].map(e => ({name:e.querySelector('.rc-name').firstChild.textContent, locked:e.classList.contains('locked'), why:e.querySelector('.rc-why').textContent, dis:e.querySelector('.rc-btn').disabled}))`);
  const by = Object.fromEntries(rows.map((r) => [r.name, r]));
  const whyBp = await page.evaluate(`G.craft.why(G.RECIPES.find(r=>r.id==='stone_oven'))`);
  ok('못 찾은 설계도 제작법이 목록에 보임(잠김)', by['돌 화덕'] && by['돌 화덕'].locked && by['돌 화덕'].dis && by['나무 그네'] && by['나무 그네'].locked && by['통나무 벤치'].locked, [by['돌 화덕'], by['나무 그네']]);
  ok('이유는 G.craft.why 문구 그대로', by['돌 화덕'].why === whyBp && /설계도가 필요해요/.test(whyBp), [by['돌 화덕'].why, whyBp]);
  ok('찾은 설계도 제작법은 잠금 해제', by['훈제소'] && !by['훈제소'].locked && by['사냥 은신처'] && !by['사냥 은신처'].locked, [by['훈제소'], by['사냥 은신처']]);
  await page.evaluate(`G.blueprints.find(); 1`); // wood
  await page.waitForTimeout(300);
  ok('열어 둔 채 설계도를 얻으면 잠금이 풀림', await page.evaluate(`![...document.querySelectorAll('.rc')].find(e=>e.querySelector('.rc-name').firstChild.textContent==='나무 그네').classList.contains('locked')`));
  await ctx.close();
}

/* ── 5. 설정: 평화 모드 ── */
{
  console.log('설정 · 평화 모드');
  const { ctx, page } = await open();
  await page.evaluate(`G.debug.start(); G.debug.ui.open('settings'); 1`);
  await page.waitForTimeout(250);
  ok('토글 있음(꺼짐)', await page.evaluate(`document.querySelector('.set-toggle').getAttribute('aria-checked')==='false' && G.state.settings.peace===false && document.querySelector('.set-toggle .tg-d').textContent==='밤 숲에 늑대가 나오지 않아요'`));
  await page.click('.set-toggle');
  await page.waitForTimeout(120);
  let s = await page.evaluate(`({st:G.state.settings.peace, rd:G.readSettings(), aria:document.querySelector('.set-toggle').getAttribute('aria-checked'), raw:localStorage.getItem(G.SETTINGS_KEY)})`);
  ok('토글 → G.state.settings.peace true', s.st === true && s.aria === 'true', s);
  ok('G.readSettings().peace 유지 + 음량 그대로', s.rd && s.rd.peace === true && s.rd.sfx === 0.8 && s.rd.music === 0.6, s);
  ok('ui 래퍼 없이 core 가 peace 를 저장', JSON.parse(s.raw).peace === true && await page.evaluate(`!(String(G.readSettings) + String(G.writeSettings)).includes('.apply(')`), s.raw);
  await page.evaluate(`G.save(); 1`);
  // 새로 열어도(같은 브라우저) 유지: 타이틀 임시 상태·이어하기·새 게임
  const p2 = await ctx.newPage();
  p2.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
  await p2.route('**/cdn.jsdelivr.net/**', (r) => { const f = path.join(root, 'fonts', path.basename(new URL(r.request().url()).pathname)); r.fulfill({ path: f, contentType: 'font/woff2' }).catch(() => r.abort()); });
  await p2.goto(pathToFileURL(path.join(root, 'index.html')).href);
  await p2.waitForTimeout(400);
  ok('다시 열어도 유지(타이틀 상태)', await p2.evaluate(`G.mode==='title' && G.state.settings.peace===true && G.readSettings().peace===true`));
  // 타이틀의 설정
  ok('타이틀에 [설정] 버튼', await p2.evaluate(`!!document.querySelector('.t-opt')`));
  await p2.click('.t-opt');
  await p2.waitForTimeout(200);
  ok('타이틀 설정에 같은 토글(켜짐)', await p2.evaluate(`document.querySelector('.title .set-toggle').getAttribute('aria-checked')==='true' && document.querySelectorAll('.title .sl').length===2`));
  await p2.click('.title .set-toggle');
  await p2.waitForTimeout(120);
  ok('타이틀에서 끄기 → 기기에 기억', await p2.evaluate(`G.state.settings.peace===false && G.readSettings().peace===false`));
  await p2.click('.title .set-toggle');
  await p2.keyboard.press('Escape');
  await p2.waitForTimeout(200);
  ok('Esc → 타이틀 첫 화면', await p2.evaluate(`!!document.querySelector('.t-menu')`));
  await p2.evaluate(`G.continue(); 1`);
  await p2.waitForTimeout(300);
  ok('이어하기 뒤에도 peace true', await p2.evaluate(`G.mode==='play' && G.state.settings.peace===true`));
  await p2.evaluate(`G.debug.ui.open('settings'); 1`);
  await p2.waitForTimeout(200);
  // 키보드로 끄기
  const trail = [];
  for (let i = 0; i < 6; i++) { const c = await p2.evaluate(`document.activeElement.className`); trail.push(c); if (/set-toggle/.test(c)) break; await key(p2, 'ArrowDown'); }
  ok('키보드: 탭 → 효과음 → 음악 → 평화 모드 순서', trail.join(">").replace(/p-tab on/, 'tab') === '>tab>sl>sl>set-row set-toggle on', trail);
  ok('슬라이더 값은 위·아래로 바뀌지 않음', await p2.evaluate(`G.state.settings.sfx===0.8 && G.state.settings.music===0.6`));
  ok('키보드로 토글에 닿음', /set-toggle/.test(await p2.evaluate(`document.activeElement.className`)), await p2.evaluate(`document.activeElement.className + '|' + document.activeElement.tagName`));
  await key(p2, 'Space');
  ok('키보드 Space → 꺼짐', await p2.evaluate(`G.state.settings.peace===false && G.readSettings().peace===false`));
  await key(p2, 'Escape');
  ok('닫으면 mode play', await p2.evaluate(`G.mode==='play'`));
  // 음량을 바꿔도 peace 가 지워지지 않는다(main 의 자동 기억 경로)
  await p2.evaluate(`G.state.settings.peace=true; G.writeSettings(G.state.settings); G.state.settings.sfx=0.3; 1`);
  await p2.waitForTimeout(700);
  s = await p2.evaluate(`G.readSettings()`);
  ok('음량 변경 뒤에도 peace 유지', s && s.peace === true && s.sfx === 0.3, s);
  await ctx.close();
}

/* ── 6. 숨는 중 안내 ── */
const SIZES = [['1280x720', null], ['390x780', { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }], ['780x360', { viewport: { width: 780, height: 360 }, hasTouch: true, isMobile: true }], ['360x640', { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }]];
const HIT = `(() => { const R = (e) => e.getBoundingClientRect(); const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const bars = [document.querySelector('.hud-hide'), document.querySelector('.hud-hint')].filter(e => e && !e.hidden).map(R);
  const ts = [...document.querySelectorAll('.toasts-side .toast')].map(R);
  const h = R(document.querySelector('.hud-hide'));
  return { toasts: ts.length, overlap: ts.some(t => bars.some(b => hit(t, b))), inView: h.left >= 0 && h.right <= innerWidth && h.height < 40 }; })()`;
for (const [label, opts] of SIZES) {
  console.log('숨는 중 안내 · ' + label);
  const touch = !!opts;
  const { ctx, page } = await open(opts);
  await page.evaluate(`G.debug.start(); window.H=${PLACE('hunting_hide')}; G.inv.remove('bow', G.inv.count('bow')); 1`);
  await page.waitForTimeout(200);
  ok('평소에는 숨김', await page.evaluate(`document.querySelector('.hud-hide').hidden && !document.querySelector('.ui').classList.contains('hiding')`));
  const can = await page.evaluate(`G.game.hiddenIn = H; !!G.game.hiddenIn`);
  await page.waitForTimeout(200);
  if (can) {
    const TX = `document.querySelector('.hud-hide').innerText.replace(/\\s+/g,' ').trim()`;
    ok('활이 없으면 흐린 "활이 없어요"', await page.evaluate(`!document.querySelector('.hud-hide').hidden && !document.querySelector('.hh-no').hidden && document.querySelector('.hh-bow').hidden && +getComputedStyle(document.querySelector('.hh-no')).opacity < 1`) && (await page.evaluate(TX)) === '숨는 중 움직이면 나와요 활이 없어요', await page.evaluate(TX));
    await page.evaluate(`G.inv.add('bow', 1, true); 1`);
    await page.waitForTimeout(200);
    const want = '숨는 중 움직이면 나와요 ' + (touch ? 'B' : 'F') + ' 활쏘기';
    ok('활이 있으면 "' + (touch ? 'B' : 'F') + ' 활쏘기"', (await page.evaluate(TX)) === want && await page.evaluate(`document.querySelector('.hh-no').hidden`), await page.evaluate(TX));
    ok('나오기 안내도 함께', await page.evaluate(`!document.querySelector('.hud-hint').hidden && document.querySelector('.hud-hint').textContent.includes('나오기')`), await page.evaluate(`document.querySelector('.hud-hint').textContent`));
    // 아이템 알림 3개가 떠도 "숨는 중" 막대·행동 안내와 겹치지 않는다
    await page.evaluate(`G.inv.add('meat_raw', 1); G.inv.add('hide', 2); G.inv.add('wood', 1); 1`);
    await page.waitForTimeout(350);
    const r = await page.evaluate(HIT);
    ok('아이템 알림과 겹치지 않음', r.toasts === 3 && !r.overlap, r);
    ok('막대가 화면 안에 한 줄로', r.inView, r);
    await page.evaluate(`G.game.hiddenIn = null; 1`);
    await page.waitForTimeout(200);
    ok('나오면 사라짐', await page.evaluate(`document.querySelector('.hud-hide').hidden && !document.querySelector('.ui').classList.contains('hiding')`));
  } else console.log('  (게임플레이의 hiddenIn 이 아직 연결되지 않아 건너뜀)');
  await ctx.close();
}

/* ── 7. 길어진 설명 문구(장작 더미·덫) ── */
for (const [label, opts] of [SIZES[3], SIZES[0]]) {
  console.log('설명 문구 · ' + label);
  const { ctx, page } = await open(opts);
  await page.evaluate(`G.debug.start(); G.inv.add('snare',1,true); G.inv.add('firewood_rack',1,true); G.debug.ui.build('snare'); 1`);
  await page.waitForTimeout(400);
  const FIT = `(() => { const d = document.querySelector('.b-desc'), b = document.querySelector('.build'); const r = d.getBoundingClientRect(), q = b.getBoundingClientRect();
    return { text: d.textContent, hidden: d.hidden, fit: d.scrollWidth <= d.clientWidth + 1 && r.left >= q.left && r.right <= q.right + 1 && r.bottom <= q.bottom + 1 && q.right <= innerWidth && q.left >= 0 }; })()`;
  let r = await page.evaluate(FIT);
  ok('꾸미기: 덫 설명이 잘리지 않음', !r.hidden && r.text === await page.evaluate(`G.FURN.snare.desc`) && r.fit, r);
  await page.evaluate(`G.debug.ui.select('firewood_rack'); 1`);
  await page.waitForTimeout(300);
  r = await page.evaluate(FIT);
  ok('꾸미기: 장작 더미 설명이 잘리지 않음', !r.hidden && r.text === await page.evaluate(`G.FURN.firewood_rack.desc`) && r.fit, r);
  await page.evaluate(`G.debug.ui.select(null); 1`);
  await page.waitForTimeout(300);
  ok('고른 것이 없으면 설명 줄 숨김', await page.evaluate(`document.querySelector('.b-desc').hidden`));
  await page.evaluate(`G.debug.ui.endBuild(); G.debug.ui.open('bag'); 1`);
  await page.waitForTimeout(300);
  for (const [id, nm] of [['snare', '덫'], ['firewood_rack', '장작 더미']]) {
    await page.evaluate(`[...document.querySelectorAll('.panel .slot')].find(x => (x.title || x.getAttribute('aria-label') || '').includes(G.ITEMS.${id}.name)).click(); 1`);
    await page.waitForTimeout(200);
    const q = await page.evaluate(`(() => { const d = document.querySelector('.d-desc'), p = document.querySelector('.panel').getBoundingClientRect(), r = d.getBoundingClientRect(); return { text: d.textContent, fit: d.scrollWidth <= d.clientWidth + 1 && r.left >= p.left && r.right <= p.right && r.bottom <= p.bottom }; })()`);
    ok('가방: ' + nm + ' 설명이 잘리지 않음', q.text === await page.evaluate(`G.FURN.${id}.desc`) && q.fit, q);
  }
  await ctx.close();
}

await browser.close();
const real = errors.filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED/.test(e));
console.log(`\n통과 ${pass} / 실패 ${fail} · 콘솔 문제 ${real.length}건`);
for (const e of real.slice(0, 20)) console.log('  ' + e);
process.exit(fail || real.length ? 1 : 0);
