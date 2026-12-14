// Usage: node scripts/anim-check.mjs  (dev server on :5173; set PLAYWRIGHT_MODULE if playwright is not resolvable).
// Writes frames to $SHOTS (default ./shots) and exits 1 on any page error or console error.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const SHOTS = process.env.SHOTS ?? 'shots';
const base = process.env.URL ?? 'http://localhost:5173';
mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch();
const errors = [];

async function open(q) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/?${q}`);
  await page.waitForSelector('canvas');
  await page.waitForFunction(() => window.__buraco && window.__buraco.view(), null, { timeout: 15000 });
  return page;
}

const sprites = (page) => page.evaluate(() => window.__buraco.spriteIds().length);
const idle = (page, timeout = 30000) => page.waitForFunction(() => !window.__buraco.busy(), null, { timeout });

// (1) the deal, in slow motion: one frame early in it, then the table at rest
{
  const page = await open('autostart=1&seed=1');
  // screenshots take ~0.5s, so slow the tween clock to 5% while capturing
  await page.evaluate(() => window.__buraco.slow(0.05));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/deal-mid.png` });
  console.log('deal mid: busy', await page.evaluate(() => window.__buraco.busy()), 'sprites', await sprites(page));
  await page.evaluate(() => window.__buraco.slow(1));
  await idle(page);
  await page.waitForFunction(() => window.__buraco.inputEnabled(), null, { timeout: 15000 });
  await page.screenshot({ path: `${SHOTS}/deal-done.png` });

  // (2) the human draws from the stock: a frame of the card in flight
  const stock = await page.evaluate(() => window.__buraco.stockPoint());
  const before = await page.evaluate(() => window.__buraco.view().hand.length);
  await page.evaluate(() => window.__buraco.slow(0.05));
  await page.mouse.click(stock.x, stock.y);
  await page.waitForTimeout(2200); // ~110 ms of animation time into the 340 ms flight
  await page.screenshot({ path: `${SHOTS}/draw-mid.png` });
  const mid = await page.evaluate(() => ({ busy: window.__buraco.busy(), input: window.__buraco.inputEnabled() }));
  console.log('draw mid:', JSON.stringify(mid));
  if (!mid.busy || mid.input) errors.push('draw: expected an animation in flight with input off');
  await page.evaluate(() => window.__buraco.slow(1));
  await idle(page);
  const after = await page.evaluate(() => window.__buraco.view().hand.length);
  if (after !== before + 1) errors.push(`draw: hand ${before} -> ${after}`);

  // (3) discard the first card of the fan and watch the bots answer at normal speed
  const first = await page.evaluate(() => window.__buraco.handOrder()[0]);
  const pt = await page.evaluate((id) => window.__buraco.cardPoint(id), first);
  await page.mouse.click(pt.x, pt.y);
  const buttons = await page.evaluate(() => window.__buraco.buttonPoints());
  await page.mouse.click(buttons.discard.x, buttons.discard.y);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${SHOTS}/discard-flight.png` });
  await page.waitForFunction(() => window.__buraco.inputEnabled(), null, { timeout: 30000 });
  const d = await page.evaluate(() => ({ discard: window.__buraco.view().discard.length, sent: window.__buraco.sent().length }));
  console.log('after discard and the bots:', JSON.stringify(d));
  await page.screenshot({ path: `${SHOTS}/bots-done.png` });
  await page.close();
}

// (4) fast mode, bots in every seat: a whole match to the end
{
  const page = await open('autostart=1&seed=1&fast=1&bots=all');
  // The table hands over to the end scene once the last animation has played.
  await page.waitForFunction(() => window.__buracoScene === 'End', null, { timeout: 120000, polling: 250 });
  const fin = await page.evaluate(() => ({ v: window.__buraco.view(), d: window.__buraco.display(), end: window.__buracoEnd }));
  console.log('match over: view scores', fin.v.scores, 'end screen', fin.end.scores, 'winner', fin.v.winner);
  if (fin.d.phase !== 'matchOver' || fin.d.scores.join() !== fin.v.scores.join() || fin.end.scores.join() !== fin.v.scores.join() || fin.end.winner !== fin.v.winner)
    errors.push('fast match did not end cleanly');
  await page.screenshot({ path: `${SHOTS}/fast-end.png` });
  await page.close();
}

// (5) normal speed, match to 1 point: the match-end banner must show above the end-of-hand panel
{
  const page = await open('autostart=1&seed=1&bots=all&target=1');
  const handle = await page.waitForFunction(
    () => {
      const t = window.__buraco.overlayTexts().find((o) => (o.text === 'Vitória!' || o.text === 'Derrota') && o.alpha > 0.9);
      return t ? { banner: t, summary: window.__buraco.summaryDepth() } : null;
    },
    null,
    { timeout: 300000, polling: 100 },
  );
  const top = await handle.jsonValue();
  console.log('match-end banner:', JSON.stringify(top));
  await page.screenshot({ path: `${SHOTS}/match-end-banner.png` });
  if (top.summary === null) errors.push('match end: the hand summary panel is not up');
  else if (top.banner.depth <= top.summary) errors.push(`match end: banner depth ${top.banner.depth} under panel ${top.summary}`);
  await page.close();
}

console.log(errors.length ? 'ERRORS: ' + errors.join(' | ') : 'no console errors');
await browser.close();
process.exit(errors.length ? 1 : 0);
