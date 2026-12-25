import { open } from './qa_lib.mjs';
const q = await open({ w: 1280, h: 720 });
const ev = q.ev;
console.log('제스처 전:', await ev(`JSON.stringify(G.audio._state ? G.audio._state() : Object.keys(G.audio))`));
await q.click('새로 시작'); await q.click('다음'); await q.click('섬으로 떠나기'); await q.page.waitForTimeout(1500);
console.log('제스처 후 keys:', await ev(`JSON.stringify(Object.keys(G.audio))`));
console.log('ctx:', await ev(`(()=>{for(const k of Object.keys(G.audio)){const v=G.audio[k];if(v&&v.state&&v.sampleRate)return k+':'+v.state+' '+v.sampleRate}return 'ctx 비공개'})()`));
// 모든 효과음 이름을 한 번씩
await ev(`for (const n of ['step','chop','treefall','mine','rockbreak','pick','splash','cast','bite','reel','catch','bow','hit','puff','craft','cook','eat','place','pickup','build','ui','open','close','error','quest','sleep','wake','bark','meow','purr','heart','door','없는이름']) G.sfx(n)`);
await q.page.waitForTimeout(800);
// 볼륨 0/최대
await ev(`G.audio.setVolume(0,0)`); await q.page.waitForTimeout(200); await ev(`G.audio.setVolume(1,1)`);
await ev(`G.audio.setScene({night:1,rain:true,fire:1,water:1,indoors:true,title:false})`); await q.page.waitForTimeout(600);
// 설정 슬라이더 조작
await q.tapKey('Escape', 300);
const sl = await ev(`(()=>{const s=document.querySelectorAll('.sl');return [...s].map(e=>{const r=e.getBoundingClientRect();return {x:r.left,y:r.top+r.height/2,w:r.width,v:e.value}})})()`);
console.log('sliders', JSON.stringify(sl));
await q.page.mouse.click(sl[0].x + sl[0].w * 0.2, sl[0].y); await q.page.mouse.click(sl[1].x + sl[1].w * 0.95, sl[1].y); await q.page.waitForTimeout(200);
console.log('settings →', await ev('JSON.stringify(G.state.settings)'));
await q.shot('11-settings');
await q.tapKey('Escape', 300);
await q.report('audio');
await q.browser.close();
