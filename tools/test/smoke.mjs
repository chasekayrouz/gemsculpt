// Headless smoke test using the system Chrome:
//   node tools/test/smoke.mjs [outDir] [phone|desktop]
// Loads dist/index.html, checks for console errors, plays a few moves by
// tapping real screen coordinates, then auto-solves and screenshots the win.
import puppeteer from 'puppeteer-core';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = path.resolve(process.argv[2] || path.join(root, 'tools/test/out'));
const device = process.argv[3] || 'phone';
await mkdir(outDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage();
const VIEWPORTS = {
  phone: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  small: { width: 320, height: 568, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  landscape: { width: 667, height: 375, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  tiny: { width: 568, height: 320, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  desktop: { width: 1280, height: 800, deviceScaleFactor: 1 },
};
const vp = VIEWPORTS[device] || VIEWPORTS.phone;
await page.setViewport(vp);
const touch = !!vp.hasTouch;
const inView = async (sel) => page.evaluate((sel) => {
  const r = document.querySelector(sel).getBoundingClientRect();
  return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
}, sel);

const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));

// GEMSCULPT_URL=https://... tests a deployed copy instead of dist/index.html.
const url = (process.env.GEMSCULPT_URL || 'file://' + path.join(root, 'dist/index.html')) + '?seed=7';
await page.goto(url, { waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 800));
await page.screenshot({ path: path.join(outDir, `${device}-0-intro.png`) });

const tap = async (x, y) => {
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
};

console.log('start button fully on screen:', await inView('#btn-start'));
await page.click('#btn-start');
await new Promise((r) => setTimeout(r, 2600));
await page.screenshot({ path: path.join(outDir, `${device}-1-start.png`) });

// Play: pick a tray gem, then tap a matching target slot, via screen coords.
const plan = await page.evaluate(() => {
  const { puzzle, view, ui } = window.gemsculpt;
  const j = [...puzzle.tray].findIndex((c) => c >= 0);
  const color = puzzle.tray[j];
  const r = ui.trayRect;
  const col = j % ui.cols, row = Math.floor(j / ui.cols);
  const trayXY = { x: r.x + r.padX + (col + 0.5) * r.cell, y: r.y + r.padY + (row + 0.5) * r.cell };
  return { j, color, trayXY, total: puzzle.total, remaining: puzzle.remaining };
});
console.log('plan', JSON.stringify(plan));
await tap(plan.trayXY.x, plan.trayXY.y);
await new Promise((r) => setTimeout(r, 400));
const sel = await page.evaluate(() => {
  const g = window.gemsculpt;
  const sel = g.view.selected;
  const color = sel ? g.puzzle.colorAt(sel) : -1;
  const targets = g.puzzle.targetsFor(color);
  // Find a visible target and turn to it if needed.
  let best = null;
  for (const i of targets) { const p = g.view.projectSlot(i); if (!best || p.facing > best.facing) best = { i, ...p }; }
  return { sel, targets: targets.length, best };
});
console.log('selected', JSON.stringify(sel));
await page.screenshot({ path: path.join(outDir, `${device}-2-selected.png`) });
if (sel.best && sel.best.facing < 0.3) {
  await page.evaluate((i) => window.gemsculpt.view.focusSlot(i), sel.best.i);
  await new Promise((r) => setTimeout(r, 900));
}
const target = await page.evaluate((i) => { const p = window.gemsculpt.view.projectSlot(i); return { x: p.x, y: p.y, facing: p.facing }; }, sel.best.i);
await tap(target.x, target.y);
await new Promise((r) => setTimeout(r, 900));
const after = await page.evaluate(() => ({ remaining: window.gemsculpt.puzzle.remaining, moves: window.gemsculpt.puzzle.moves }));
console.log('after tap-move', JSON.stringify(after));
await page.screenshot({ path: path.join(outDir, `${device}-3-moved.png`) });

// Drag to rotate.
const W = vp.width, H = vp.height;
const yaw0 = await page.evaluate(() => window.gemsculpt.view.tYaw);
if (touch) {
  const cdp = await page.createCDPSession();
  const pts = (x, y) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(W * 0.3, H * 0.35) });
  for (let k = 1; k <= 10; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(W * 0.3 + k * 18, H * 0.35 + k * 3) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
} else {
  await page.mouse.move(W * 0.3, H * 0.35);
  await page.mouse.down();
  for (let k = 1; k <= 10; k++) await page.mouse.move(W * 0.3 + k * 25, H * 0.35 + k * 3);
  await page.mouse.up();
}
await new Promise((r) => setTimeout(r, 700));
const yaw1 = await page.evaluate(() => window.gemsculpt.view.tYaw);
console.log('drag rotated yaw by', (yaw1 - yaw0).toFixed(2));
await page.screenshot({ path: path.join(outDir, `${device}-4-rotated.png`) });

// Hint race: move the hinted gem during the camera turn; hint must bail out
// cleanly and hints must keep working afterwards.
const race = await page.evaluate(async () => {
  const g = window.gemsculpt;
  const h = g.puzzle.findHint(() => 0);
  const p = g.hint();
  await new Promise((r) => setTimeout(r, 150));
  const res = g.puzzle.move(h.from, h.to);
  try { await p; } catch (e) { return 'threw: ' + e.message; }
  await new Promise((r) => setTimeout(r, 900));
  const before = g.puzzle.remaining;
  await g.hint();
  await new Promise((r) => setTimeout(r, 900));
  return { movedManually: !!res, hintStillWorks: g.puzzle.remaining < before };
});
console.log('hint race', JSON.stringify(race));
await page.evaluate(() => window.gemsculpt.view.syncFromPuzzle());

// Hint button.
const before = await page.evaluate(() => window.gemsculpt.puzzle.remaining);
await page.click('#btn-hint');
await new Promise((r) => setTimeout(r, 1900));
const afterHint = await page.evaluate(() => window.gemsculpt.puzzle.remaining);
console.log('hint: remaining', before, '->', afterHint);

// Solve the rest.
await page.evaluate(() => window.gemsculpt.solve(120));
await new Promise((r) => setTimeout(r, 2600));
await page.screenshot({ path: path.join(outDir, `${device}-5-revealing.png`) });
await new Promise((r) => setTimeout(r, 3500));
console.log('win buttons on screen:', await inView('#btn-replay'), await inView('#btn-share'), await inView('#btn-admire'));
const fin = await page.evaluate(() => ({ state: window.gemsculpt.state, remaining: window.gemsculpt.puzzle.remaining, title: document.getElementById('level-title').textContent, revealed: window.gemsculpt.view.revealed }));
console.log('final', JSON.stringify(fin));
await page.screenshot({ path: path.join(outDir, `${device}-6-win.png`) });
await page.click('#btn-admire').catch(() => {});
await new Promise((r) => setTimeout(r, 1200));
await page.screenshot({ path: path.join(outDir, `${device}-7-admire.png`) });

console.log(errors.length ? 'CONSOLE:\n' + errors.join('\n') : 'no console errors');
await browser.close();
