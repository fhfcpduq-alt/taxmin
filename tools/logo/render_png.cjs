// SVG → PNG (투명 배경). 사용법: node render_png.cjs <in.svg> <out.png> <가로 픽셀>
const { chromium } = require('playwright');
const fs = require('node:fs');
(async () => {
  const jobs = [];
  const args = process.argv.slice(2);
  for (let i = 0; i + 2 < args.length + 0; i += 3) jobs.push([args[i], args[i + 1], parseFloat(args[i + 2])]);
  const browser = await chromium.launch();
  for (const [inp, out, targetW] of jobs) {
    const svg = fs.readFileSync(inp, 'utf8');
    const m = svg.match(/width="([\d.]+)" height="([\d.]+)"/);
    const w = parseFloat(m[1]), h = parseFloat(m[2]);
    const page = await browser.newPage({ viewport: { width: Math.ceil(w), height: Math.ceil(h) }, deviceScaleFactor: targetW / w });
    await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${svg.replace('<svg ', '<svg style="display:block" ')}</body></html>`);
    await page.screenshot({ path: out, omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
    await page.close();
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
