// QA 공통 도우미 (검수자 전용)
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const url = pathToFileURL(path.join(root, 'index.html')).href;

export async function open({ w = 1280, h = 720, mobile = false, storage = null } = {}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
  await page.goto(url);
  await page.waitForTimeout(500);
  const shot = async (name) => { await page.screenshot({ path: path.join(root, 'shots', 'qa-' + name + '.png') }); };
  const ev = (js) => page.evaluate(js);
  const hold = async (code, ms) => { await page.keyboard.down(code); await page.waitForTimeout(ms); await page.keyboard.up(code); await page.waitForTimeout(50); };
  const tapKey = async (code, wait = 120) => { await page.keyboard.down(code); await page.waitForTimeout(50); await page.keyboard.up(code); await page.waitForTimeout(wait); };
  const report = async (label) => {
    const missing = await page.evaluate('window.G && G.sprites ? G.sprites.missing() : []').catch(() => []);
    console.log(`--- ${label}: errors=${errors.length} missing=${missing.join(',')}`);
    for (const e of errors.slice(0, 20)) console.log('   ' + e);
    errors.length = 0;
  };
  // 텍스트로 버튼 찾아 중심 좌표 반환
  const btn = async (text) => page.evaluate((t) => {
    const all = [...document.querySelectorAll('#ui button, #ui [role=button], #ui [role=radio], #ui [role=tab]')];
    const b = all.find((x) => x.offsetParent !== null && x.textContent.replace(/\s+/g, ' ').includes(t));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 30) };
  }, text);
  const click = async (text) => {
    const b = await btn(text);
    if (!b) { console.log('   !! 버튼 없음: ' + text); return false; }
    if (mobile) await page.touchscreen.tap(b.x, b.y); else await page.mouse.click(b.x, b.y);
    await page.waitForTimeout(200);
    return true;
  };
  // 화면 밖/잘림 검사: 보이는 요소 중 뷰포트를 벗어난 것, 텍스트가 넘친 것
  const overflow = async (sel = '#ui *') => page.evaluate((sel) => {
    const W = innerWidth, H = innerHeight, out = [];
    for (const e of document.querySelectorAll(sel)) {
      if (e.offsetParent === null && getComputedStyle(e).position !== 'fixed') continue;
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
      const r = e.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const cls = (e.className && e.className.baseVal === undefined ? e.className : '') + '';
      if (r.right > W + 1 || r.bottom > H + 1 || r.left < -1 || r.top < -1) out.push(`OUT ${e.tagName}.${cls} [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}] "${e.textContent.trim().slice(0, 20)}"`);
      if (e.children.length === 0 && e.textContent.trim() && (e.scrollWidth > e.clientWidth + 1) && cs.overflow !== 'visible') out.push(`CLIP ${e.tagName}.${cls} sw=${e.scrollWidth} cw=${e.clientWidth} "${e.textContent.trim().slice(0, 20)}"`);
    }
    return out.slice(0, 40);
  }, sel);
  return { browser, ctx, page, errors, shot, ev, hold, tapKey, report, btn, click, overflow, mobile };
}
