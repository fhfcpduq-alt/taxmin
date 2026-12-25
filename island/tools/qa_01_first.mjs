// 시나리오 1: 첫 실행 흐름 (데스크톱/모바일)
import { open } from './qa_lib.mjs';

async function run(tag, opt, pick) {
  const q = await open(opt);
  await q.shot(`01-${tag}-title`);
  console.log(tag, 'title overflow:', await q.overflow());
  console.log(' buttons:', await q.ev(`[...document.querySelectorAll('#ui button')].filter(b=>b.offsetParent).map(b=>{const r=b.getBoundingClientRect();return b.textContent.trim()+' '+Math.round(r.width)+'x'+Math.round(r.height)})`));
  await q.click('새로 시작');
  await q.page.waitForTimeout(300);
  await q.shot(`01-${tag}-look`);
  console.log(tag, 'look overflow:', await q.overflow());
  console.log(' buttons:', await q.ev(`[...document.querySelectorAll('#ui button')].filter(b=>b.offsetParent).map(b=>{const r=b.getBoundingClientRect();return b.textContent.trim()+' '+Math.round(r.width)+'x'+Math.round(r.height)})`));
  await q.click(pick.look);
  await q.click('다음');
  await q.page.waitForTimeout(300);
  await q.shot(`01-${tag}-pet0`);
  await q.click(pick.kind);
  await q.click(pick.variant);
  // 이름 입력
  const inp = await q.ev(`(()=>{const i=document.querySelector('.name-input');const r=i.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height,v:i.value}})()`);
  console.log(' name input', inp);
  if (q.mobile) await q.page.touchscreen.tap(inp.x, inp.y); else await q.page.mouse.click(inp.x, inp.y);
  await q.page.keyboard.press('Control+A');
  await q.page.keyboard.type(pick.name);
  await q.page.waitForTimeout(200);
  await q.shot(`01-${tag}-pet1`);
  console.log(tag, 'pet overflow:', await q.overflow());
  console.log(' buttons:', await q.ev(`[...document.querySelectorAll('#ui button')].filter(b=>b.offsetParent).map(b=>{const r=b.getBoundingClientRect();return b.textContent.trim()+' '+Math.round(r.width)+'x'+Math.round(r.height)})`));
  console.log(' input value:', await q.ev(`document.querySelector('.name-input').value`));
  await q.click('섬으로 떠나기');
  await q.page.waitForTimeout(1200);
  await q.shot(`01-${tag}-start`);
  console.log(tag, 'state:', await q.ev(`JSON.stringify({mode:G.mode, look:G.state.player.look, pet:G.state.pet, p:[G.state.player.x,G.state.player.y], home:G.state.home, view:[G.view.w,G.view.h,G.view.scale]})`));
  console.log(tag, 'hud overflow:', await q.overflow());
  await q.page.waitForTimeout(4000);
  await q.shot(`01-${tag}-start2`);
  await q.report(tag);
  await q.browser.close();
}

await run('d', { w: 1280, h: 720 }, { look: '파란 셔츠', kind: '고양이', variant: '턱시도', name: '까망이' });
await run('m', { w: 390, h: 780, mobile: true }, { look: '노란 우비', kind: '강아지', variant: '검둥이', name: '초코' });
await run('s', { w: 360, h: 640, mobile: true }, { look: '초록 후드', kind: '고양이', variant: '고등어', name: '가나다라마바사아' });
