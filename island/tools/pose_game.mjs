// 게임플레이 섹터: 플레이어 동작 포즈(도구 오버레이 포함)를 한 장에 모아 보는 도구
// 사용: node tools/pose_game.mjs shots/game-poses.png
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || 'shots/game-poses.png';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
await page.waitForTimeout(400);
const url = await page.evaluate(async () => {
  G.debug.start({ petKind: 'dog' });
  const g = G.debug.game;
  g.noSpawn(true); g.clearAnimals();
  G.inv.add('rod', 1, true);
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const poses = [];
  for (const dir of ['right', 'left', 'down', 'up']) {
    for (const tool of ['axe', 'pickaxe']) for (let f = 0; f < 3; f++) poses.push(['swing', tool, f, dir]);
    poses.push(['bow', null, 0, dir]);
    poses.push(['pick', null, 1, dir]);
  }
  const C = 44, cols = 8, Z = 5;
  await new Promise((r) => setTimeout(r, 700));
  const sheet = document.createElement('canvas');
  sheet.width = cols * C * Z; sheet.height = Math.ceil(poses.length / cols) * C * Z;
  const sx = sheet.getContext('2d'); sx.imageSmoothingEnabled = false;
  for (let i = 0; i < poses.length; i++) {
    g.pose(...poses[i]);
    G.game.pet.x = G.game.player.x - 30; G.game.pet.y = G.game.player.y + 14; G.game.pet.state = 'sit'; // 옆에 얌전히
    await frame();
    const p = G.game.player, cam = G.world.cam;
    const px = Math.round(p.x - cam.x), py = Math.round(p.y - cam.y);
    sx.drawImage(G.view.buf, px - C / 2, py - C + 12, C, C, (i % cols) * C * Z, Math.floor(i / cols) * C * Z, C * Z, C * Z);
  }
  g.pose(null);
  return sheet.toDataURL();
});
fs.writeFileSync(path.resolve(root, out), Buffer.from(url.split(',')[1], 'base64'));
console.log('saved', out, errs.length ? errs : '');
await browser.close();
