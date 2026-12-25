import { open } from './qa_lib.mjs';
const q = await open({ w: 1280, h: 720 });
const ev = q.ev;
await q.click('새로 시작'); await q.click('다음'); await q.click('섬으로 떠나기'); await q.page.waitForTimeout(3000);
console.log('state', await ev(`JSON.stringify(G.audio._state())`));
console.log('tap', await ev(`(()=>{const t=G.audio._tap(); return t ? JSON.stringify(t, (k,v)=> (v&&v.length>8)? ('['+v.length+']') : v).slice(0,400) : 'null'})()`));
await ev(`G.sfx('chop'); G.sfx('quest')`); await q.page.waitForTimeout(300);
console.log('tap after sfx', await ev(`(()=>{const t=G.audio._tap(); return t ? JSON.stringify(t, (k,v)=> (v&&v.length>8)? ('['+v.length+']') : v).slice(0,400) : 'null'})()`));
// 탭 숨김 → 음소거?
await ev(`Object.defineProperty(document,'hidden',{value:true,configurable:true}); document.dispatchEvent(new Event('visibilitychange'))`); await q.page.waitForTimeout(600);
console.log('hidden state', await ev(`JSON.stringify(G.audio._state())`), 'tap', await ev(`(()=>{const t=G.audio._tap(); return t ? JSON.stringify(t, (k,v)=> (v&&v.length>8)? ('['+v.length+']') : v).slice(0,300) : 'null'})()`));
await q.report('audio2'); await q.browser.close();
