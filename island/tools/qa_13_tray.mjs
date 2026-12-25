// 꾸미기 줄이 실내 바닥을 얼마나 가리나 (해상도·집 단계별)
import { open } from './qa_lib.mjs';
for (const [w, h] of [[1280, 720], [1920, 1080], [1366, 768]]) {
  const q = await open({ w, h });
  const ev = q.ev;
  await ev(`G.debug.start()`); await q.page.waitForTimeout(300);
  for (const tier of [0, 1, 2]) {
    await ev(`G.state.home.tier=${tier}; G.world.rebuildHome(); G.world.setMap('home'); G.state.player.map='home'; const e=G.world.homeExit(); G.debug.game.tpx(e.tx*16+8, e.ty*16-3); G.inv.add('stool',1,true)`);
    await q.page.waitForTimeout(200);
    if (await ev('G.mode') !== 'build') await q.tapKey('KeyB', 300);
    const r = await ev(`(()=>{const v=G.view,c=G.world.cam,rc=v.screen.getBoundingClientRect();const room=G.HOMES[${tier}].room;const rows=[];for(let ty=2;ty<=room.h+1;ty++){let hid=0;for(let tx=1;tx<=room.w;tx++){const x=rc.left+(tx*16+8-c.x)*v.scale,y=rc.top+(ty*16+8-c.y)*v.scale;const e=document.elementFromPoint(x,y);if(!e||e.tagName!=='CANVAS')hid++}rows.push(hid+'/'+room.w)}const bar=document.querySelector('.b-bar').getBoundingClientRect();return {scale:v.scale,barTop:Math.round(bar.top),rows}})()`);
    console.log(`${w}x${h} tier${tier}`, JSON.stringify(r));
    if (w === 1280 && tier === 2) {
      // 키보드로 가려진 맨 아랫줄에 놓기 가능? (유령은 안 보임)
      await ev(`G.debug.ui.select('stool'); G.debug.game.tpx(2*16+8, 9*16+13); G.debug.game.face('left', false); G.game.pet.x=160; G.game.pet.y=60;`); await q.page.waitForTimeout(150);
      await q.tapKey('Space', 250);
      console.log('  키보드로 (1,9)에 설치:', await ev(`JSON.stringify(G.state.placed.home.filter(o=>o.id==='stool'))`));
      await q.shot('13-cabin-bottom-hidden');
    }
  }
  await q.browser.close();
}
