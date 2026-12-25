// 저장소가 막힌 환경(사파리 사생활 보호·저장 공간 초과 등)에서 저장 안내가 맞나
import { open } from './qa_lib.mjs';
const q = await open({ w: 1280, h: 720 });
const ev = q.ev;
await ev(`Storage.prototype.setItem = function(){ throw new DOMException('QuotaExceededError') }`);
await q.click('새로 시작'); await q.click('다음'); await q.click('섬으로 떠나기'); await q.page.waitForTimeout(600);
await ev(`G.inv.add('wood',5,true)`);
await q.tapKey('Escape', 300); await q.click('저장하기'); await q.page.waitForTimeout(200);
console.log('저장 안내:', await ev(`document.querySelector('.save-note').textContent`), '| localStorage에 실제로 있나:', await ev(`localStorage.getItem(G.SAVE_KEY)!==null`), '| G.hasSave()', await ev('G.hasSave()'));
await q.shot('14-storage-blocked');
await q.tapKey('Escape', 200);
await q.page.reload(); await q.page.waitForTimeout(600);
console.log('새로고침 후 이어하기 버튼:', JSON.stringify(await q.btn('이어하기')));
await q.report('storage'); await q.browser.close();
