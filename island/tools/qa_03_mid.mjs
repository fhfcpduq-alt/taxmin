// 시나리오 3: 중후반 기능 (디버그로 재료 지급, 조작은 실제 입력)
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
  const s = await ev(`(()=>{const s=[...document.querySelectorAll('.tray .slot')].find(s=>s.title==='${name}');if(!s)return null;const r=s.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,off:s.classList.contains('off'),on:s.classList.contains('on')}})()`);
  if (!s) { log('  tray에 없음', name); return false; }
  if (!s.on) { await q.page.mouse.click(s.x, s.y); await q.page.waitForTimeout(120); }
  const c = await tileXY(tx, ty);
  await q.page.mouse.move(c.x, c.y); await q.page.waitForTimeout(120);
  const st = await ev('G.debug.ui.buildState()');
  const n0 = await ev('G.state.placed[G.world.cur].length');
  await q.page.mouse.click(c.x, c.y); await q.page.waitForTimeout(150);
  const n1 = await ev('G.state.placed[G.world.cur].length');
  log('  place', name, tx, ty, 'ok?', st.ok, 'tgt', JSON.stringify(st.tgt), n1 > n0 ? '→ 설치됨' : '→ 설치 안 됨', '|', await ev(`document.querySelector('.b-info').textContent`));
  return n1 > n0;
};
const rcBtn = (name) => ev(`(()=>{const r=[...document.querySelectorAll('.rc')].find(r=>r.querySelector('.rc-name').firstChild.textContent.trim()==='${name}');if(!r)return null;const b=r.querySelector('.rc-btn');b.scrollIntoView({block:'center'});const q=b.getBoundingClientRect();return {x:q.left+q.width/2,y:q.top+q.height/2,dis:b.disabled,why:r.querySelector('.rc-why').textContent}})()`);

await ev('G.debug.game.giveAll()');
// ── a) 작업대: 멀리서 판자 제작 불가 → 설치 후 가능
await q.tapKey('KeyC', 300); await q.click('재료'); await q.page.waitForTimeout(150);
log('a) 작업대 없이 판자:', JSON.stringify(await rcBtn('판자')));
await q.tapKey('Escape', 250);
await b.walkTo(home.tx, home.ty + 3);
await q.tapKey('KeyB', 300);
await place('작업대', home.tx - 3, home.ty + 2);
await place('모닥불', home.tx + 2, home.ty + 3);
await place('통나무 의자', home.tx + 2, home.ty + 4);
await place('캠핑 의자', home.tx + 3, home.ty + 3);
await place('해먹', home.tx + 3, home.ty + 1);
await place('랜턴 걸이', home.tx - 2, home.ty + 1);
await q.tapKey('KeyB', 300);
await b.walkTo(home.tx - 3, home.ty + 3); await b.face('up'); await q.page.waitForTimeout(120);
log('   작업대 앞 힌트:', await ev('QA.hint()'));
await b.act(60, 400);
log('   작업대 act → panel', await ev('G.debug.ui.panel()'));
await q.click('재료'); await q.page.waitForTimeout(150);
let pb = await rcBtn('판자');
log('   작업대 옆 판자:', JSON.stringify(pb));
for (let i = 0; i < 3; i++) { await q.page.mouse.click(pb.x, pb.y); await q.page.waitForTimeout(100); }
// 빠른 연속 제작: 20연타
const w0 = await ev(`[G.inv.count('wood'),G.inv.count('plank')]`);
for (let i = 0; i < 20; i++) await q.page.mouse.click(pb.x, pb.y, { delay: 5 });
await q.page.waitForTimeout(200);
log('   연타 제작 wood/plank', w0, '→', await ev(`[G.inv.count('wood'),G.inv.count('plank')]`), '버튼 비활성?', (await rcBtn('판자')).dis);
await q.shot('03-a-craft-mat');
await q.tapKey('Escape', 250);
// 4칸 떨어지면?
await b.walkTo(home.tx + 2, home.ty + 6);
await q.tapKey('KeyC', 300); await q.click('재료'); await q.page.waitForTimeout(150);
await ev(`G.inv.add('wood',4,true)`); await q.page.waitForTimeout(300);
log('   멀리(약 5칸)서 판자:', JSON.stringify(await rcBtn('판자')));
await q.tapKey('Escape', 250);

// ── i) 의자 앉기/불멍
await b.walkTo(home.tx + 2, home.ty + 5); await b.face('up'); await q.page.waitForTimeout(120);
log('i) 통나무 의자 힌트:', await ev('QA.hint()'));
const e0 = await ev('G.state.player.energy=50');
await b.act(60, 300);
await q.page.waitForTimeout(3000);
log('   앉음?', JSON.stringify(await ev('G.debug.game.info().player')), '기력 50→', await ev('Math.round(G.state.player.energy)'), 'sit stat', await ev('G.state.stats.sit'), '힌트', await ev('QA.hint()'));
await q.shot('03-i-sit-fire');
await q.hold('ArrowDown', 200);
log('   일어남?', await ev('G.debug.game.info().player.sit'));
// 캠핑 의자
await b.walkTo(home.tx + 3, home.ty + 4); await b.face('up'); await q.page.waitForTimeout(120);
log('   캠핑 의자 힌트:', await ev('QA.hint()'));
await b.act(60, 800);
await q.shot('03-i-sit-chair');
await q.tapKey('Space', 300);
log('   Space로 일어남?', await ev('G.debug.game.info().player.sit'));
// 해먹 낮잠
await b.walkTo(home.tx + 3, home.ty + 2); await b.face('up'); await q.page.waitForTimeout(120);
log('   해먹 힌트:', await ev('QA.hint()'), '시각', await ev('G.time.label()'));
await b.act(60, 400);
log('   confirm:', await ev(`document.querySelector('.cf-text') && !document.querySelector('.confirm').hidden && document.querySelector('.cf-text').textContent`));
await q.shot('03-i-nap-confirm');
await q.click('낮잠 자기'); await q.page.waitForTimeout(700);
await q.shot('03-i-nap-fade');
await q.page.waitForTimeout(1500);
log('   낮잠 후 시각', await ev('G.time.label()'), '기력', await ev('Math.round(G.state.player.energy)'), 'mode', await ev('G.mode'));

// ── b) 곡괭이로 바위
const rock = await ev(`QA.nearest('rock')`);
log('b) 가까운 바위', JSON.stringify(rock), 'ore', JSON.stringify(await ev(`QA.nearest('ore')`)));
await ev(`(()=>{const n=QA.nearest('rock');for(const [dx,dy] of [[0,1],[1,0],[-1,0],[0,-1]]){if(QA.free(n.tx+dx,n.ty+dy)){G.debug.game.tp(n.tx+dx,n.ty+dy);return}}})()`);
await q.page.waitForTimeout(200);
await b.faceTile(rock.tx, rock.ty); await q.page.waitForTimeout(120);
log('   바위 힌트:', await ev('QA.hint()'));
await q.shot('03-b-rock');
const st0 = await ev(`[G.inv.count('stone'),Math.round(G.state.player.energy*10)/10]`);
await q.page.keyboard.down('Space'); await q.page.waitForTimeout(700); await q.shot('03-b-rock-swing'); await q.page.waitForTimeout(1800); await q.page.keyboard.up('Space');
await q.page.waitForTimeout(300);
log('   Space 누른 채 2.5초: stone/energy', st0, '→', await ev(`[G.inv.count('stone'),Math.round(G.state.player.energy*10)/10]`), 'mine stat', await ev('G.state.stats.mine'));
await q.shot('03-b-rockhill');
// 나무 베기
const tree = await ev(`QA.nearest('tree_pine')`);
await ev(`(()=>{const n=QA.nearest('tree_pine');for(const [dx,dy] of [[0,1],[1,0],[-1,0]]){if(QA.free(n.tx+dx,n.ty+dy)){G.debug.game.tp(n.tx+dx,n.ty+dy);return}}})()`);
await q.page.waitForTimeout(200);
await b.faceTile(tree.tx, tree.ty); await q.page.waitForTimeout(120);
log('   나무 힌트:', await ev('QA.hint()'));
await q.page.keyboard.down('Space'); await q.page.waitForTimeout(600); await q.shot('03-b-chop'); await q.page.waitForTimeout(1900); await q.page.keyboard.up('Space');
await q.page.waitForTimeout(400);
log('   나무 벤 뒤 wood', await ev(`G.inv.count('wood')`), 'chop', await ev('G.state.stats.chop'), '그루터기 타일 막힘?', await ev(`!QA.free(${tree.tx},${tree.ty})`));
await q.shot('03-b-forest');

// ── c) 활 사냥
await ev(`G.debug.game.tp(G.state.home.tx-6, G.state.home.ty+4); G.debug.game.clearAnimals(); G.debug.game.noSpawn(true)`);
await b.face('right');
await ev(`G.debug.game.spawnAnimal('rabbit', G.game.player.x+70, G.game.player.y-6)`);
await q.page.waitForTimeout(150);
log('c) 활 힌트/동물', await ev('QA.hint()'), JSON.stringify(await ev('G.debug.game.info().animals')));
await q.tapKey('KeyF', 120);
await q.shot('03-c-bow');
await q.page.waitForTimeout(900);
log('   F 1발 → hunt', await ev('G.state.stats.hunt|0'), 'inv meat/hide', await ev(`[G.inv.count('meat_raw'),G.inv.count('hide')]`), '남은 동물', await ev('G.game.animals.length'));
// 멧돼지(3발) — 도망가는 걸 실제로 맞힐 수 있나
await ev(`G.debug.game.spawnAnimal('boar', G.game.player.x+80, G.game.player.y)`);
let shots = 0;
for (let i = 0; i < 12 && (await ev('G.game.animals.length')) > 0; i++) {
  // 동물 쪽으로 방향 맞추고 쏜다
  const a = await ev('({a:G.game.animals[0],p:{x:G.game.player.x,y:G.game.player.y}})');
  const dx = a.a.x - a.p.x, dy = a.a.y - a.p.y;
  await b.face(Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down'));
  await q.tapKey('KeyF', 650); shots++;
}
log('   멧돼지: 쏜 횟수', shots, 'hunt', await ev('G.state.stats.hunt|0'), '남은 동물', await ev('G.game.animals.length'), 'meat', await ev(`G.inv.count('meat_raw')`));
await ev('G.debug.game.clearAnimals()');
// ── d) 게 잡기
await ev(`G.debug.game.goShore('sea','down')`);
await q.page.waitForTimeout(150);
await ev(`G.debug.game.spawnAnimal('crab', G.game.player.x-40, G.game.player.y-4)`);
let crabTries = 0;
for (let i = 0; i < 10 && (await ev(`G.inv.count('crab')`)) === 0; i++) {
  const a = await ev('({a:G.game.animals.find(a=>a.kind==="crab"),p:{x:G.game.player.x,y:G.game.player.y}})');
  if (!a.a) break;
  const dx = a.a.x - a.p.x, dy = a.a.y - a.p.y;
  const dir = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
  await q.hold({ left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' }[dir], Math.min(600, Math.max(60, (Math.hypot(dx, dy) - 12) / 62 * 1000)));
  const h = await ev('QA.hint()');
  if (h && h.includes('게')) { if (!crabTries) await q.shot('03-d-crab'); await b.act(60, 400); crabTries++; }
}
log('d) 게: 시도', crabTries, '잡은 수', await ev(`G.inv.count('crab')`), 'toasts', await ev('QA.toasts()'));
await ev('G.debug.game.noSpawn(false)');

// ── k) 표류 상자: 3일째 아침으로
await ev(`G.state.time.day=1; G.state.crateDay=2; G.time.nextDay(7*60)`);
const crate = await ev(`QA.nearest('crate')`);
log('k) 2일째 상자', JSON.stringify(crate), 'weather', await ev('G.state.time.weather'));
if (crate) {
  await ev(`(()=>{const n=QA.nearest('crate');for(const [dx,dy] of [[0,1],[1,0],[-1,0],[0,-1]]){if(QA.free(n.tx+dx,n.ty+dy)){G.debug.game.tp(n.tx+dx,n.ty+dy);return}}})()`);
  await q.page.waitForTimeout(200);
  await b.faceTile(crate.tx, crate.ty); await q.page.waitForTimeout(150);
  log('   상자 힌트:', await ev('QA.hint()'));
  await q.shot('03-k-crate');
  await b.act(60, 600);
  log('   연 뒤 inv marsh/cocoa/cloth', await ev(`[G.inv.count('marshmallow'),G.inv.count('cocoa'),G.inv.count('cloth')]`), 'toasts', await ev('QA.toasts()'));
}

// ── l) 반려동물 선물
await ev(`G.debug.game.tp(G.state.home.tx, G.state.home.ty+5); G.debug.game.petFetch()`);
let gift = null;
for (let i = 0; i < 40; i++) { await q.page.waitForTimeout(500); const p = await ev('G.debug.game.info().pet'); if (p.gift) { gift = p; break; } }
log('l) 선물 물어 옴:', JSON.stringify(gift));
await q.page.waitForTimeout(800);
await q.shot('03-l-gift');
if (gift) {
  for (let i = 0; i < 5; i++) {
    const pp = await ev('({px:G.game.player.x,py:G.game.player.y,x:G.game.pet.x,y:G.game.pet.y})');
    const dx = pp.x - pp.px, dy = pp.y - pp.py;
    await b.face(Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down'));
    await q.page.waitForTimeout(150);
    const h = await ev('QA.hint()');
    log('   힌트', h);
    if (h && h.includes('선물')) { await b.act(60, 600); break; }
    await q.page.waitForTimeout(400);
  }
  log('   받은 뒤 pet.gift', await ev('G.debug.game.info().pet.gift'), 'toasts', await ev('QA.toasts()'));
}

// ── j) 비 오는 날 / 노을 / 밤
await ev(`G.debug.game.tp(G.state.home.tx+1, G.state.home.ty+5); G.state.time.weather='rain'; G.debug.game.setTime(13)`);
await q.page.waitForTimeout(1500); await q.shot('03-j-rain-day');
await ev(`G.state.time.weather='clear'; G.debug.game.setTime(18.6)`);
await q.page.waitForTimeout(800); await q.shot('03-j-sunset');
await ev(`G.debug.game.setTime(22)`);
await q.page.waitForTimeout(800); await q.shot('03-j-night');
await ev(`G.state.time.weather='rain'`);
await q.page.waitForTimeout(1500); await q.shot('03-j-night-rain');
await ev(`G.state.time.weather='cloudy'; G.debug.game.setTime(11)`);
await q.page.waitForTimeout(600); await q.shot('03-j-cloudy');
// 손 랜턴 없이 밤 숲
await ev(`G.inv.remove('handlamp',1); G.state.time.weather='clear'; G.debug.game.setTime(23); G.debug.game.tp(${tree.tx}, ${tree.ty + 2})`);
await q.page.waitForTimeout(800); await q.shot('03-j-night-forest-nolamp');
await ev(`G.inv.add('handlamp',1,true)`);
await q.page.waitForTimeout(500); await q.shot('03-j-night-forest-lamp');
await ev(`G.debug.game.setTime(10)`);

// ── e) 집 업그레이드 ×2
await ev(`G.debug.game.tp(G.state.home.tx, G.state.home.ty+1)`);
await q.hold('ArrowUp', 900); await q.page.waitForTimeout(1300);
log('e) 집 안?', await ev('G.world.cur'));
await ev(`for (const id of ['rug','stool','picture','plant_pot','shelf','shell_mobile','desk','table_lamp','pet_bed','chest','bed','bookshelf','fireplace']) G.inv.add(id,1,true)`);
await q.tapKey('KeyB', 300);
await q.shot('03-e-home0-build');
log('   tier0 트레이:', await ev(`[...document.querySelectorAll('.tray .slot')].map(s=>s.title+(s.classList.contains('off')?'(off)':'')).join(',')`));
await place('러그', 3, 4);
await place('스툴', 6, 6);
await place('꽃 액자', 2, 1);
log('   벽걸이를 바닥에:'); await place('벽 선반', 4, 4);
log('   벽걸이를 창문 칸에:'); await place('벽 선반', await ev('G.world.homeExit().tx+1'), 1);
log('   벽걸이를 벽 윗줄(ty=0)에:'); await place('벽 선반', 3, 0);
await place('벽 선반', 3, 1);
log('   바닥 가구를 벽에:'); await place('화분', 5, 1);
log('   러그 위에 가구:'); await place('화분', 3, 4);
log('   출구 앞 칸에 단단한 가구:'); await place('화분', await ev('G.world.homeExit().tx'), await ev('G.world.homeExit().ty-1'));
log('   출구 매트에:'); await place('화분', await ev('G.world.homeExit().tx'), await ev('G.world.homeExit().ty'));
await place('화분', 6, 2);
log('   야외 전용(모닥불) 실내 트레이 탭:');
await ev(`G.inv.add('campfire',1,true)`); await q.page.waitForTimeout(300);
const offSlot = await ev(`(()=>{const s=[...document.querySelectorAll('.tray .slot')].find(s=>s.title==='모닥불');if(!s)return null;const r=s.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,off:s.classList.contains('off')}})()`);
if (offSlot) { await q.page.mouse.click(offSlot.x, offSlot.y); await q.page.waitForTimeout(150); log('    ', JSON.stringify(offSlot), await ev(`document.querySelector('.b-info').textContent`)); }
await q.shot('03-e-home0-furn');
await q.tapKey('KeyB', 300);
const placed0 = await ev('JSON.stringify(G.state.placed.home)');
// 제작 → 집 탭 → 바닥/벽 무늬
await q.tapKey('KeyC', 300); await q.click('집'); await q.page.waitForTimeout(200);
await q.shot('03-g-home-tab-in');
await q.click('원목 마루'); await q.click('숲색 벽지'); await q.page.waitForTimeout(200);
await q.tapKey('Escape', 300);
await q.shot('03-g-floor1-wall3');
await q.tapKey('KeyC', 300); await q.click('돗자리'); await q.click('통나무 벽'); await q.tapKey('Escape', 300); await q.shot('03-g-floor2-wall1');
await q.tapKey('KeyC', 300); await q.click('체크 매트'); await q.click('크림 벽지'); await q.tapKey('Escape', 300); await q.shot('03-g-floor3-wall2');
// 실내에서 업그레이드
await ev(`G.inv.add('cloth',10,true);G.inv.add('rope',10,true);G.inv.add('wood',10,true)`);
log('   cozy', await ev('G.cozy()'), 'why', await ev('G.home.why()'));
await q.tapKey('KeyC', 300);
await q.click('짓기'); await q.page.waitForTimeout(500);
await q.tapKey('Escape', 400);
log('   tier', await ev('G.state.home.tier'), '실내에서 업그레이드 후 위치', JSON.stringify(await b.pos()), 'map', await ev('[G.world.map.w,G.world.map.h]'), '가구 유지?', placed0 === await ev('JSON.stringify(G.state.placed.home)'), 'exit', JSON.stringify(await ev('G.world.homeExit()')));
await q.shot('03-e-home1-in');
await q.tapKey('KeyB', 300);
await place('나무 침대', 7, 2); await place('책장', 4, 2); await place('나무 책상', 5, 6);
await q.tapKey('KeyB', 300);
await q.shot('03-e-home1-furn');
// 나가서 외관
let ex = await ev('G.world.homeExit()');
log('   exit walk', await b.walkTo(ex.tx, ex.ty - 1));
await q.hold('ArrowDown', 900); await q.page.waitForTimeout(1300);
log('   밖?', await ev('G.world.cur'), JSON.stringify(await b.pos()), 'homeRect', JSON.stringify(await ev('G.world.homeRect()')));
await q.shot('03-e-home1-out');
// tier2
await ev(`G.inv.add('plank',40,true);G.inv.add('stone',30,true);G.inv.add('iron',10,true);G.inv.add('rope',10,true)`);
log('   cozy', await ev('G.cozy()'), 'tier2 why', await ev('G.home.why()'));
// 아늑함이 모자라면 가구 더
await ev(`for (const id of ['flowerbed','signpost','firewood_rack','string_lights','drying_rack','pet_house','camp_table','chest']) G.inv.add(id,2,true)`);
await q.tapKey('KeyB', 300);
await place('꽃밭', home.tx - 2, home.ty + 3); await place('꽃밭', home.tx - 1, home.ty + 4);
await place('조개 전구 줄', home.tx + 5, home.ty + 3); await place('조개 전구 줄', home.tx - 5, home.ty + 4);
await place('생선 건조대', home.tx + 5, home.ty + 5); await place('반려동물 집', home.tx - 2, home.ty + 5);
await place('캠핑 테이블', home.tx + 4, home.ty + 4); await place('장작 더미', home.tx + 1, home.ty + 4);
await place('나무 표지판', home.tx - 1, home.ty + 2); await place('나무 상자', home.tx - 4, home.ty + 3);
await q.shot('03-f-camp-build');
// 쉼터가 커질 자리에 가구를 미리 놓아 둔다(반환되는지)
log('   쉼터 확장 자리(문 왼쪽 위)에 울타리:');
await ev(`G.inv.add('fence',4,true)`); await q.page.waitForTimeout(300);
const hr = await ev('G.world.homeRect()');
await place('나무 울타리', hr.tx - 1, hr.ty + hr.h - 1);
await q.tapKey('KeyB', 300);
log('   cozy', await ev('G.cozy()'), 'tier2 why', await ev('G.home.why()'));
await q.shot('03-f-camp-day');
await ev('G.debug.game.setTime(21.5)'); await q.page.waitForTimeout(900); await q.shot('03-f-camp-night'); await ev('G.debug.game.setTime(10)');
const nI = await ev('G.state.placed.island.length');
await q.tapKey('KeyC', 300); await q.click('집'); await q.page.waitForTimeout(200); await q.shot('03-e-home-tab-t2');
await q.click('짓기'); await q.page.waitForTimeout(500); await q.tapKey('Escape', 600);
log('   tier', await ev('G.state.home.tier'), 'homeRect', JSON.stringify(await ev('G.world.homeRect()')), '섬 가구', nI, '→', await ev('G.state.placed.island.length'), 'fence inv', await ev(`G.inv.count('fence')`), '플레이어 막힘?', await ev('G.world.blocked(G.game.player.x,G.game.player.y-5,5)'));
await q.shot('03-e-home2-out');
await ev(`G.debug.game.tp(G.state.home.tx, G.state.home.ty+1)`);
await q.hold('ArrowUp', 900); await q.page.waitForTimeout(1300);
log('   오두막 안', await ev('G.world.cur'), 'map', await ev('[G.world.map.w,G.world.map.h]'), '가구', await ev('JSON.stringify(G.state.placed.home.map(o=>o.id+"@"+o.tx+","+o.ty))'));
await q.shot('03-e-home2-in');
await q.tapKey('KeyB', 300);
await place('벽난로', 9, 2); await place('스탠드 조명', 11, 4); await place('반려동물 방석', 8, 8); await place('조개 모빌', 6, 1); await place('나무 상자', 1, 8);
await q.shot('03-e-home2-furn-build');
// h) 가구 회수: 선택 해제 후 놓인 가구 클릭
const sel = await ev('G.debug.ui.buildState().sel');
log('h) 회수 전 sel', sel);
if (sel) { const s = await ev(`(()=>{const s=document.querySelector('.tray .slot.on');const r=s.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`); await q.page.mouse.click(s.x, s.y); await q.page.waitForTimeout(100); }
const c = await tileXY(6, 6); await q.page.mouse.move(c.x, c.y); await q.page.waitForTimeout(150);
log('   스툴 가리킴:', await ev(`document.querySelector('.b-info').textContent`));
const hn = await ev('G.state.placed.home.length');
await q.page.mouse.click(c.x, c.y); await q.page.waitForTimeout(200);
log('   회수 →', hn, '→', await ev('G.state.placed.home.length'), 'stool inv', await ev(`G.inv.count('stool')`), await ev(`document.querySelector('.b-info').textContent`));
// 벽걸이 회수
const c2 = await tileXY(2, 1); await q.page.mouse.move(c2.x, c2.y); await q.page.waitForTimeout(150);
log('   액자 가리킴:', await ev(`document.querySelector('.b-info').textContent`));
await q.tapKey('KeyB', 300);
await ev('G.debug.game.setTime(21)'); await q.page.waitForTimeout(800);
await q.shot('03-e-home2-night');
// 벽난로 요리
await b.walkTo(9, 3); await b.face('up'); await q.page.waitForTimeout(150);
log('   벽난로 힌트', await ev('QA.hint()'));
await b.act(60, 400); log('   panel', await ev('G.debug.ui.panel()')); await q.shot('03-e-fireplace-cook'); await q.tapKey('Escape', 300);
// 침대
await b.walkTo(8, 3); await b.face('left'); await q.page.waitForTimeout(150);
log('   침대(7,2) 옆 힌트', await ev('QA.hint()'));
// m) 물고기 도감
await ev(`G.state.fishdex={horse_mackerel:{n:3,best:22.5},crucian:{n:1,best:12},seabream:{n:1,best:64.2}}`);
await q.tapKey('KeyJ', 300); await q.shot('03-m-journal-goals');
await q.click('물고기 도감'); await q.page.waitForTimeout(200); await q.shot('03-m-journal-dex');
await q.click('길동무'); await q.page.waitForTimeout(200); await q.shot('03-m-journal-pet');
await q.tapKey('Escape', 300);
await q.report('mid');
await q.browser.close();
