// 스크린샷·검수 도구
// 사용: node tools/shot.mjs <out.png> [--w 1280] [--h 720] [--mobile] [--js "<평가할 JS>"] [--wait 800] [--page <html 경로>] [--keys "KeyD:600,Space"]
//  --js   : 페이지 로드 후 실행할 JS (예: "G.debug.start({petKind:'cat'})"). 반환값은 JSON으로 출력
//  --keys : 순서대로 누를 키. "코드:밀리초" 는 누르고 있는 시간(생략 시 60ms)
//  --page : 기본 index.html 대신 열 파일(island 폴더 기준 상대 경로)
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const out = args[0] && !args[0].startsWith('--') ? args[0] : null;
const opt = (name, def) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : def; };
const flag = (name) => args.includes('--' + name);

const mobile = flag('mobile');
const w = +opt('w', mobile ? 390 : 1280), h = +opt('h', mobile ? 780 : 720);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message + '\n' + (e.stack || '')));
// 폰트 CDN은 이 작업 환경에서 막혀 있으므로 로컬 fonts/ 로 대신 응답한다
await page.route('**/cdn.jsdelivr.net/**', (r) => { const f = path.join(root, 'fonts', path.basename(new URL(r.request().url()).pathname)); r.fulfill({ path: f, contentType: 'font/woff2' }).catch(() => r.abort()); });
await page.goto(pathToFileURL(path.join(root, opt('page', 'index.html'))).href);
await page.waitForTimeout(400);
const js = opt('js', null);
if (js) {
  try {
    const r = await page.evaluate(js);
    if (r !== undefined) console.log('JS →', JSON.stringify(r));
  } catch (e) { errors.push('[eval] ' + e.message); }
}
const keys = opt('keys', null);
if (keys) {
  for (const k of keys.split(',')) {
    const [code, ms] = k.split(':');
    await page.keyboard.down(code);
    await page.waitForTimeout(+(ms || 60));
    await page.keyboard.up(code);
    await page.waitForTimeout(80);
  }
}
await page.waitForTimeout(+opt('wait', 800));
if (out) { await page.screenshot({ path: path.resolve(root, out) }); console.log('saved', out); }
const missing = await page.evaluate('window.G && G.sprites ? G.sprites.missing() : []').catch(() => []);
if (missing.length) console.log('누락 스프라이트:', missing.join(', '));
if (errors.length) { console.log('콘솔 문제 ' + errors.length + '건:'); for (const e of errors.slice(0, 30)) console.log('  ' + e); }
else console.log('콘솔 문제 없음');
await browser.close();
