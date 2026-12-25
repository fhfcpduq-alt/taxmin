import { open } from './qa_lib.mjs';
import { inject } from './qa_play.mjs';
const q = await open({ w: 1280, h: 720 });
const ev = q.ev;
await ev(`G.debug.start({petKind:'cat', petVariant:0, look:3})`); await q.page.waitForTimeout(400); await inject(q);
const h = await ev('G.state.home');
// 텐트 뒤
await ev(`G.debug.game.tpx(${h.tx}*16+8, ${h.ty - 2}*16+4); G.debug.game.face('down', false)`); await q.page.waitForTimeout(300);
await q.shot('06-behind-tent');
console.log('텐트 뒤 blocked?', await ev('G.world.blocked(G.game.player.x,G.game.player.y-5,5)'), JSON.stringify(await ev('G.world.homeRect()')));
// 나무 뒤/앞/옆
const t = await ev(`QA.nearest('tree_pine')`);
for (const [dx, dy, tag] of [[0, -1, 'behind'], [0, 1, 'front'], [-1, 0, 'left']]) {
  await ev(`G.debug.game.tpx(${t.tx + dx}*16+8, ${t.ty + dy}*16+13); G.debug.game.face('down', false); G.game.pet.x=G.game.player.x-30;`); await q.page.waitForTimeout(250);
  await q.shot('06-tree-' + tag);
}
// 덤불·바위 옆, 모닥불 위쪽(뒤)
await ev(`G.debug.game.giveAll(); G.world.place('campfire', ${h.tx + 2}, ${h.ty + 3}); G.world.place('workbench', ${h.tx - 3}, ${h.ty + 3}); G.world.place('lantern_post', ${h.tx + 4}, ${h.ty + 3}); G.world.place('hammock', ${h.tx - 3}, ${h.ty + 5}); G.world.place('string_lights', ${h.tx + 1}, ${h.ty + 5})`);
await ev(`G.debug.game.tpx(${h.tx + 2}*16+8, ${h.ty + 3}*16+3); G.debug.game.face('down', false)`); await q.page.waitForTimeout(250);
await q.shot('06-behind-fire');
await ev(`G.debug.game.tpx(${h.tx - 3}*16+16, ${h.ty + 3}*16+3); G.debug.game.face('down', false)`); await q.page.waitForTimeout(250);
await q.shot('06-behind-bench');
await ev(`G.debug.game.tpx(${h.tx + 1}*16+16, ${h.ty + 5}*16+3); G.debug.game.face('down', false)`); await q.page.waitForTimeout(250);
await q.shot('06-behind-lights');
// 연못·바위 언덕 전경
const rock = await ev(`QA.nearest('ore')`);
await ev(`(()=>{const n=QA.nearest('ore');for(const [dx,dy] of [[0,1],[1,0],[-1,0],[0,-1]]){if(QA.free(n.tx+dx,n.ty+dy)){G.debug.game.tp(n.tx+dx,n.ty+dy);return}}})()`); await q.page.waitForTimeout(300);
await q.shot('06-rockhill');
await ev('G.debug.game.setTime(19.2)'); await q.page.waitForTimeout(500); await q.shot('06-rockhill-dusk');
await ev(`G.debug.game.setTime(12); G.debug.game.goShore('pond')`); await q.page.waitForTimeout(400); await q.shot('06-pond');
// 버섯 숲
const mu = await ev(`QA.nearest('mushroom')`);
await ev(`G.debug.game.tp(${mu.tx}, ${mu.ty + 1})`); await q.page.waitForTimeout(400); await q.shot('06-forest');
// 섬 전체 조감(디버그 오버뷰가 있으면)
console.log('overview', await ev(`typeof G.world.debugOverview`));
await ev(`G.world.debugOverview && G.world.debugOverview(true)`); await q.page.waitForTimeout(400); await q.shot('06-overview');
await q.report('vis'); await q.browser.close();
