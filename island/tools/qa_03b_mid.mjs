// 시나리오 3 보충: 작업대 거리, 오두막(2단계), 벽난로, 침대, 수첩
import { open } from './qa_lib.mjs';
import { inject, bot } from './qa_play.mjs';

const q = await open({ w: 1280, h: 720 });
const ev = q.ev;
const log = (...a) => console.log(...a);
await q.click('새로 시작'); await q.click('다음'); await q.click('섬으로 떠나기');
await q.page.waitForTimeout(700);
await inject(q);
const b = bot(q);
const home = await ev('G.state.home');
const tileXY = (tx, ty) => ev(`(()=>{const v=G.view,c=G.world.cam,r=v.screen.getBoundingClientRect();return {x:r.left+(${tx}*16+8-c.x)*v.scale,y:r.top+(${ty}*16+8-c.y)*v.scale}})()`);
const place = async (name, tx, ty) => {
  const s = await ev(`(()=>{const s=[...document.querySelectorAll('.tray .slot')].find(s=>s.title==='${name}');if(!s)return null;s.scrollIntoView({inline:'center'});const r=s.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,off:s.classList.contains('off'),on:s.classList.contains('on')}})()`);
  if (!s) { log('  tray에 없음', name); return false; }
  if (!s.on) { await q.page.mouse.click(s.x, s.y); await q.page.waitForTimeout(120); }
  const c = await tileXY(tx, ty);
  const under = await ev(`(()=>{const e=document.elementFromPoint(${c.x},${c.y});return e?e.tagName+'.'+(e.className||''):null})()`);
  await q.page.mouse.move(c.x, c.y); await q.page.waitForTimeout(120);
  const st = await ev('G.debug.ui.buildState()');
  const n0 = await ev('G.state.placed[G.world.cur].length');
  await q.page.mouse.click(c.x, c.y); await q.page.waitForTimeout(150);
  const n1 = await ev('G.state.placed[G.world.cur].length');
  log('  place', name, tx, ty, 'ok?', st.ok, n1 > n0 ? '→ 설치됨' : '→ 설치 안 됨 (가리킨 곳 요소: ' + under + ')');
  return n1 > n0;
};
const rcBtn = (name) => ev(`(()=>{const r=[...document.querySelectorAll('.rc')].find(r=>r.querySelector('.rc-name').firstChild.textContent.trim()==='${name}');if(!r)return null;const b=r.querySelector('.rc-btn');b.scrollIntoView({block:'center'});const q=b.getBoundingClientRect();return {x:q.left+q.width/2,y:q.top+q.height/2,dis:b.disabled,why:r.querySelector('.rc-why').textContent}})()`);

await ev('G.debug.game.giveAll()');
await ev(`G.world.place('workbench', ${home.tx - 3}, ${home.ty + 2})`); await ev(`G.inv.remove('workbench',1)`);
// 작업대 중심에서 거리별 판자 제작 가능 여부(실제로 걸어가서 패널 열기)
for (const [dx, dy] of [[0, 1], [3, 1], [4, 1], [5, 1], [6, 2]]) {
  const r = await b.walkTo(home.tx - 3 + dx, home.ty + 2 + dy);
  await q.tapKey('KeyC', 300); await q.click('재료'); await q.page.waitForTimeout(150);
  const p = await b.pos();
  const dist = await ev(`Math.hypot((${home.tx - 3}+1)*16-G.state.player.x, (${home.ty + 2}+0.5)*16-G.state.player.y)/16`);
  log('작업대에서', dist.toFixed(1), '칸 (walk', r, ') → 판자 버튼', JSON.stringify(await rcBtn('판자')));
  await q.tapKey('Escape', 250);
}

// 캠프 꾸미고 2단계까지
const put = async (id, x, y) => { const ok = await ev(`!!G.world.place('${id}', ${home.tx + x}, ${home.ty + y})`); if (!ok) log('  !! world.place 실패', id, x, y); else await ev(`G.inv.remove('${id}',1)`); return ok; };
await b.walkTo(home.tx, home.ty + 6);
for (const [id, x, y] of [['campfire', 2, 3], ['log_seat', 2, 4], ['camp_chair', 3, 3], ['hammock', 4, 1], ['lantern_post', -2, 1]]) await put(id, x, y);
await ev(`G.inv.add('cloth',10,true);G.inv.add('rope',10,true);G.inv.add('wood',10,true)`);
log('cozy', await ev('G.cozy()'), 'why', await ev('G.home.why()'));
const hr0 = await ev('G.world.homeRect()');
log('tier0 rect', JSON.stringify(hr0));
await ev(`G.inv.add('fence',6,true)`);
log(' 텐트 왼쪽 옆칸 울타리', await ev(`!!G.world.place('fence', ${hr0.tx - 1}, ${hr0.ty + hr0.h - 1})`), ' 텐트 위칸 울타리', await ev(`!!G.world.place('fence', ${hr0.tx + 1}, ${hr0.ty - 1})`));
log(' walk', await b.walkTo(hr0.tx + hr0.w, hr0.ty + hr0.h - 1)); // 텐트 오른쪽 바로 옆에 서 있기
log(' 플레이어 위치', JSON.stringify(await b.pos()));
await q.shot('03b-a-before-up1');
await q.tapKey('KeyC', 300); await q.click('집'); await q.page.waitForTimeout(150); await q.click('짓기'); await q.page.waitForTimeout(400); await q.tapKey('Escape', 600);
log('tier', await ev('G.state.home.tier'), 'rect', JSON.stringify(await ev('G.world.homeRect()')), '플레이어', JSON.stringify(await b.pos()), '막힘?', await ev('G.world.blocked(G.game.player.x,G.game.player.y-5,5)'), '섬 가구', await ev('JSON.stringify(G.state.placed.island.map(o=>o.id+"@"+o.tx+","+o.ty))'), 'fence inv', await ev(`G.inv.count('fence')`), 'toasts', await ev('QA.toasts()'));
await q.shot('03b-b-after-up1');
// 2단계
await ev(`G.inv.add('plank',40,true);G.inv.add('stone',30,true);G.inv.add('iron',10,true);G.inv.add('rope',10,true)`);
await ev(`for (const id of ['flowerbed','flowerbed','string_lights','string_lights','drying_rack','pet_house','camp_table','firewood_rack','signpost','chest']) G.inv.add(id,1,true)`);
for (const [id, x, y] of [['flowerbed', -2, 3], ['flowerbed', -1, 4], ['string_lights', 5, 3], ['string_lights', -6, 4], ['drying_rack', 5, 5], ['pet_house', -2, 5], ['camp_table', 4, 4], ['firewood_rack', 1, 4], ['signpost', -1, 2], ['chest', -4, 4]]) await put(id, x, y);
await ev(`(()=>{for(const id of ['drying_rack','camp_table']){let done=false;for(let y=4;y<9&&!done;y++)for(let x=-8;x<9&&!done;x++){if(G.world.place(id,${home.tx}+x,${home.ty}+y)){G.inv.remove(id,1);done=true;}}}})()`);
log('cozy', await ev('G.cozy()'), 'tier2 why', await ev('G.home.why()'));
const hr1 = await ev('G.world.homeRect()');
log(' 벨텐트 양옆·위에 울타리', await ev(`[!!G.world.place('fence', ${hr1.tx - 1}, ${hr1.ty + hr1.h - 1}), !!G.world.place('fence', ${hr1.tx + hr1.w}, ${hr1.ty + hr1.h - 1}), !!G.world.place('fence', ${hr1.tx + 2}, ${hr1.ty - 1})]`));
await b.walkTo(home.tx, home.ty + 3);
await q.shot('03b-c-camp-full');
await q.tapKey('KeyC', 300); await q.click('집'); await q.page.waitForTimeout(150); await q.shot('03b-c-home-tab'); await q.click('짓기'); await q.page.waitForTimeout(400); await q.tapKey('Escape', 600);
log('tier', await ev('G.state.home.tier'), 'rect', JSON.stringify(await ev('G.world.homeRect()')), '섬 가구', await ev('JSON.stringify(G.state.placed.island.map(o=>o.id+"@"+o.tx+","+o.ty))'), 'fence inv', await ev(`G.inv.count('fence')`), 'toasts', await ev('QA.toasts()'));
await q.page.waitForTimeout(400);
await q.shot('03b-d-cabin-out');
await ev('G.debug.game.setTime(21.5)'); await q.page.waitForTimeout(900); await q.shot('03b-d-cabin-night'); await ev('G.debug.game.setTime(10)');
// 오두막 뒤로 걸어가 보기(y정렬/가림)
log(' 뒤로 걷기', await b.walkTo(home.tx - 4, home.ty - 5), await b.walkTo(home.tx, home.ty - 4));
await q.shot('03b-d-cabin-behind');
log('오두막 뒤 위치', JSON.stringify(await b.pos()));
// 안으로
await b.walkTo(home.tx, home.ty + 1);
await q.hold('ArrowUp', 900); await q.page.waitForTimeout(1300);
log('오두막 안', await ev('G.world.cur'), 'map', await ev('[G.world.map.w,G.world.map.h]'), 'view', await ev('[G.view.w,G.view.h]'), 'cam', JSON.stringify(await ev('G.world.cam')));
await q.shot('03b-e-cabin-in');
await ev(`for (const id of ['rug','stool','picture','plant_pot','shelf','shell_mobile','desk','table_lamp','pet_bed','chest','bed','bookshelf','fireplace']) G.inv.add(id,1,true)`);
await q.tapKey('KeyB', 300);
await q.shot('03b-e-cabin-build0');
await place('벽난로', 9, 2); await place('스탠드 조명', 11, 4); await place('나무 침대', 2, 2); await place('책장', 4, 2);
await place('러그', 5, 5); await place('꽃 액자', 3, 1); await place('벽 선반', 6, 1); await place('조개 모빌', 8, 1);
await place('나무 책상', 9, 6); await place('스툴', 8, 7);
log(' 맨 아래 줄(ty=9)에 마우스로 놓기:'); await place('반려동물 방석', 8, 9); await place('화분', 1, 9); await place('나무 상자', 11, 9);
log(' 아래에서 둘째 줄(ty=8):'); await place('화분', 1, 8);
await q.shot('03b-e-cabin-build1');
await q.tapKey('KeyB', 300);
await q.shot('03b-e-cabin-furn');
await ev('G.debug.game.setTime(21)'); await q.page.waitForTimeout(800); await q.shot('03b-e-cabin-night');
// 벽난로 요리 / 침대
log(' walk', await b.walkTo(9, 3)); await b.face('up'); await q.page.waitForTimeout(150);
log(' 벽난로 힌트', await ev('QA.hint()'));
await b.act(60, 400); log(' panel', await ev('G.debug.ui.panel()')); await q.shot('03b-f-fireplace-cook');
if (await ev('G.debug.ui.panel()')) await q.tapKey('Escape', 300);
log(' walk', await b.walkTo(3, 3)); await b.face('left'); await q.page.waitForTimeout(150);
log(' 침대 힌트', await ev('QA.hint()'));
await b.act(60, 400); log(' confirm', await ev(`!document.querySelector('.confirm').hidden && document.querySelector('.cf-text').textContent`));
await q.tapKey('Escape', 300);
// 의자(스툴) 실내 앉기
log(' walk', await b.walkTo(7, 7)); await b.face('right'); await q.page.waitForTimeout(150);
log(' 스툴 힌트', await ev('QA.hint()'));
await b.act(60, 800); await q.shot('03b-f-stool-sit'); await q.tapKey('Space', 300);
// 수첩
await ev(`G.state.fishdex={horse_mackerel:{n:3,best:22.5},crucian:{n:1,best:12},seabream:{n:1,best:64.2}}; G.state.pet.affection=57`);
await q.tapKey('KeyJ', 300); await q.shot('03b-g-journal-goals');
log('journal overflow', await q.overflow('.panel, .panel > *'));
await q.click('물고기 도감'); await q.page.waitForTimeout(200); await q.shot('03b-g-journal-dex');
await q.click('길동무'); await q.page.waitForTimeout(200); await q.shot('03b-g-journal-pet');
await q.tapKey('Escape', 300);
// 가방(가구 많이)
await q.tapKey('KeyI', 300); await q.shot('03b-h-bag-full'); await q.tapKey('Escape', 300);
await q.report('mid-b');
await q.browser.close();
