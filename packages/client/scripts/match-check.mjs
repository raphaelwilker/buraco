// Usage: node scripts/match-check.mjs  (dev server on :5173; set PLAYWRIGHT_MODULE if playwright is not resolvable).
// Plays whole matches (to TARGET points, default 300) by always taking the first legal option, replays the same seed
// from the end screen, checks the opening table, the menu and the help panel. Writes frames to $SHOTS (default ./shots)
// and exits 1 on any page error, console error or failed check.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const SHOTS = process.env.SHOTS ?? 'shots';
const base = process.env.URL ?? 'http://localhost:5173';
const seeds = (process.env.SEEDS ?? '1,2').split(',').map(Number);
const target = Number(process.env.TARGET ?? 300);
mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch();
const errors = [];

async function open(label, q) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('console', (m) => m.type() === 'error' && errors.push(`${label}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  await page.goto(`${base}/?${q}`);
  await page.waitForSelector('canvas');
  return page;
}

const onTable = (page) =>
  page.waitForFunction(() => window.__buracoScene === 'Table' && window.__buraco && window.__buraco.view(), null, { timeout: 15000 });

/** The next click of the "first legal option" player, or what to wait for. Runs in the page. */
function nextStep() {
  const b = window.__buraco;
  if (window.__buracoScene === 'End') return { end: true };
  const v = b.view();
  if (!v || !b.inputEnabled()) return { wait: true };
  const sel = b.selected();
  const order = b.handOrder();
  const point = (id) => b.cardPoint(id);
  // Bring the selection to `want` one click at a time; null when it already matches.
  const select = (want) => {
    const extra = sel.find((id) => !want.includes(id));
    if (extra !== undefined) return point(extra);
    const missing = want.find((id) => !sel.includes(id));
    return missing === undefined ? null : point(missing);
  };
  if (v.stage === 'draw') {
    if (b.states([]).draw) return sel.length ? { click: point(sel[0]) } : { click: b.stockPoint(), kind: 'draw' };
    if (b.states([]).takeDiscard) return sel.length ? { click: point(sel[0]) } : { click: b.discardPoint(), kind: 'take' };
    for (let i = 0; i < order.length; i++)
      for (let j = i + 1; j < order.length; j++) {
        const pair = [order[i], order[j]];
        if (!b.states(pair).takeDiscard) continue;
        const p = select(pair);
        return p ? { click: p } : { click: b.discardPoint(), kind: 'take' };
      }
    return { stuck: 'no draw and no lixo option' };
  }
  const id = order.find((c) => b.states([c]).discard);
  if (id === undefined) return { stuck: 'no legal discard' };
  const p = select([id]);
  return p ? { click: p } : { click: b.buttonPoints().discard, kind: 'discard' };
}

async function playToEnd(page, label) {
  const t0 = Date.now();
  let actions = 0;
  let stuckSince = null;
  while (Date.now() - t0 < 240000) {
    const st = await page.evaluate(nextStep);
    if (st.end) return actions;
    if (st.stuck) {
      stuckSince ??= Date.now();
      if (Date.now() - stuckSince > 3000) throw new Error(`${label}: stuck (${st.stuck})`);
      await page.waitForTimeout(50);
      continue;
    }
    stuckSince = null;
    if (!st.click) {
      await page.waitForTimeout(15);
      continue;
    }
    const before = await page.evaluate(() => JSON.stringify([window.__buraco.sent().length, window.__buraco.selected()]));
    await page.mouse.click(st.click.x, st.click.y);
    if (st.kind) actions++;
    // Wait until the click registered (an action sent or the selection changed), or a short while.
    for (let i = 0; i < 25; i++) {
      const now = await page.evaluate(() =>
        window.__buracoScene !== 'Table' ? 'left' : JSON.stringify([window.__buraco.sent().length, window.__buraco.selected()]),
      );
      if (now !== before) break;
      await page.waitForTimeout(10);
    }
  }
  throw new Error(`${label}: timeout (not at End)`);
}

const handIds = (page) => page.evaluate(() => window.__buraco.view().hand.map((c) => c.id).sort((a, b) => a - b).join(','));

// (1) the opening table, against the reference print: after the first draw the stock shows (37)
{
  const page = await open('opening', 'autostart=1&fast=1&seed=1');
  await onTable(page);
  await page.waitForFunction(() => window.__buraco.inputEnabled(), null, { timeout: 15000 });
  const stock = await page.evaluate(() => window.__buraco.stockPoint());
  await page.mouse.click(stock.x, stock.y);
  await page.waitForFunction(() => window.__buraco.inputEnabled() && window.__buraco.view().stage === 'play', null, { timeout: 15000 });
  const v = await page.evaluate(() => {
    const v = window.__buraco.view();
    return { stock: v.stockCount, sizes: v.handSizes, morto: v.mortoPiles, discard: v.discard.length };
  });
  console.log('opening after the first draw:', JSON.stringify(v));
  if (v.stock !== 37 || v.sizes.join() !== '12,11,11,11' || v.morto !== 2 || v.discard !== 0) errors.push(`opening: ${JSON.stringify(v)}`);
  await page.screenshot({ path: `${SHOTS}/opening.png` });
  await page.close();
}

// (2) whole matches, then "Jogar de novo" with the same seed
for (const seed of seeds) {
  const label = `seed ${seed}`;
  const page = await open(label, `fast=1&autostart=1&seed=${seed}&target=${target}`);
  await onTable(page);
  const firstHand = await handIds(page);
  const a1 = await playToEnd(page, label);
  const end = await page.evaluate(() => window.__buracoEnd);
  console.log(`${label}: End after ${a1} actions, scores ${end.scores}, winner ${end.winner}, ${end.hands.length} hands`);
  const sums = [0, 1].map((t) => end.hands.reduce((s, h) => s + h[t], 0));
  if (sums.join() !== end.scores.join()) errors.push(`${label}: hand points ${sums} do not add up to ${end.scores}`);
  if (Math.max(...end.scores) < target || end.scores[end.winner] <= end.scores[1 - end.winner]) errors.push(`${label}: bad final ${JSON.stringify(end)}`);
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/end-${seed}.png` });
  await page.mouse.click(end.again.x, end.again.y);
  await onTable(page);
  const s = await page.evaluate(() => ({ scores: window.__buraco.view().scores, sent: window.__buraco.sent().length }));
  const again = await handIds(page);
  console.log(`${label}: restarted`, JSON.stringify(s), again === firstHand ? 'same deal' : 'DIFFERENT deal');
  if (s.scores[0] !== 0 || s.scores[1] !== 0 || s.sent !== 0) errors.push(`${label}: bad restart ${JSON.stringify(s)}`);
  if (again !== firstHand) errors.push(`${label}: "Jogar de novo" did not repeat the deal`);
  const a2 = await playToEnd(page, `${label} (2nd)`);
  console.log(`${label}: second match reached End after ${a2} actions`);
  await page.close();
}

// (3) help on the table: opens, the blocker closes it, game input works afterwards
{
  const page = await open('help', 'autostart=1&fast=1&seed=3');
  await onTable(page);
  await page.waitForFunction(() => window.__buraco.inputEnabled(), null, { timeout: 15000 });
  await page.mouse.click(1186, 40);
  await page.waitForTimeout(150);
  if (!(await page.evaluate(() => window.__buraco.help()))) errors.push('help did not open');
  await page.screenshot({ path: `${SHOTS}/help.png` });
  await page.mouse.click(40, 360); // the blocker, outside the panel
  await page.waitForTimeout(100);
  if (await page.evaluate(() => window.__buraco.help())) errors.push('help did not close');
  const stock = await page.evaluate(() => window.__buraco.stockPoint());
  await page.mouse.click(stock.x, stock.y);
  await page.waitForTimeout(200);
  const sent = await page.evaluate(() => window.__buraco.sent().map((a) => a.type).join());
  if (sent !== 'draw') errors.push(`input after help closed: sent [${sent}]`);
  else console.log('table help opens, closes, and game input works afterwards');
  await page.close();
}

// (4) menu without autostart: help icon, then "Jogar" opens the table
{
  const page = await open('menu', 'fast=1');
  await page.waitForFunction(() => window.__buracoScene === 'Menu', null, { timeout: 15000 });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/menu.png` });
  const m = await page.evaluate(() => ({ play: window.__buracoMenu.play, help: window.__buracoMenu.help }));
  await page.mouse.click(m.help.x, m.help.y);
  await page.waitForTimeout(150);
  if (!(await page.evaluate(() => window.__buracoMenu.helpOpen()))) errors.push('menu: help did not open');
  await page.screenshot({ path: `${SHOTS}/menu-help.png` });
  await page.mouse.click(40, 360);
  await page.waitForTimeout(100);
  if (await page.evaluate(() => window.__buracoMenu.helpOpen())) errors.push('menu: help did not close');
  await page.mouse.click(m.play.x, m.play.y);
  await onTable(page);
  console.log('menu -> table ok');
  await page.close();
}

console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors');
await browser.close();
process.exit(errors.length ? 1 : 0);
