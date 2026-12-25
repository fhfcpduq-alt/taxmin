// 꾸미기(키보드): 서 있는 위치(타일 안 오프셋)에 따라 앞 칸 설치가 거부되는 비율
import { open } from './qa_lib.mjs';
const q = await open({ w: 1280, h: 720 });
const ev = q.ev;
await ev(`G.debug.start({petKind:'dog'})`); await q.page.waitForTimeout(400);
await ev(`G.debug.game.giveAll(); G.inv.add('fence',10,true)`);
// 빈 풀밭 찾기(주변 5x5에 노드·물 없음)
const spot = await ev(`(()=>{const h=G.state.home;for(let ty=h.ty+2;ty<h.ty+8;ty++)for(let tx=h.tx-8;tx<h.tx+8;tx++){let ok=true;for(let y=-2;y<=2&&ok;y++)for(let x=-2;x<=2;x++){if(G.world.nodeAt(tx+x,ty+y)||G.world.blocked((tx+x)*16+8,(ty+y)*16+8,7)){ok=false;break}}if(ok)return {tx,ty}}return null})()`);
console.log('spot', spot);
await q.tapKey('KeyB', 300);
await ev(`G.debug.ui.select('fence')`);
const res = {};
for (const dir of ['up', 'down', 'left', 'right']) {
  let ok = 0, n = 0; const bad = [];
  for (let off = 0; off < 16; off++) {
    // 반려동물은 멀리 치워 둔다(face behind=false) — 순수하게 플레이어 위치만 본다
    await ev(`(()=>{const x=${spot.tx}*16+${dir === 'up' || dir === 'down' ? 8 : off}, y=${spot.ty}*16+${dir === 'up' || dir === 'down' ? off + 5 : 13}; G.debug.game.tpx(x,y); G.debug.game.face('${dir}', false); G.game.pet.x=x+60; G.game.pet.y=y+60; G.state.pet.x=x+60; G.state.pet.y=y+60;})()`);
    await q.page.waitForTimeout(60);
    const st = await ev('G.debug.ui.buildState()');
    n++; if (st.ok) ok++; else bad.push(off);
  }
  res[dir] = { ok, n, badOffsets: bad.join(',') };
}
console.log(JSON.stringify(res, null, 1));
await ev(`G.debug.game.tpx(${spot.tx}*16+8, ${spot.ty}*16+11); G.debug.game.face('up', false)`);
await q.page.waitForTimeout(200);
console.log('예: y오프셋 6에서 위쪽', JSON.stringify(await ev('G.debug.ui.buildState()')), await ev(`document.querySelector('.b-info').textContent`));
await q.shot('10-place-refused');
await q.browser.close();
