import Phaser from 'phaser';
import type { GameEvent, Seat, Team } from '@buraco/engine';
import { applyEvent, type DisplayState } from '../displayState';
import { CARD_BACK_KEY, SCALE, discardPos, mortoPositions, seatAnchor, stockPos, type Placement } from '../layout';
import { playBanner } from './Banner';
import { showHandSummary } from './handSummary';
import { playSfx } from './sfx';
import { backId, screenSeat, type TableContext } from './TableContext';

/** All animation timings in ms. `zeroDurations()` (the `?fast=1` mode) sets every one to 0. */
export const DURATIONS = {
  dealFly: 240,
  dealStagger: 30,
  play: 340,
  flip: 150,
  fade: 300,
  scorePulse: 220,
  banner: 1100,
  pop: 260,
  /** How long the end-of-hand panel holds the queue before the next deal. */
  summary: 2600,
};

export function zeroDurations(): void {
  for (const k of Object.keys(DURATIONS) as Array<keyof typeof DURATIONS>) DURATIONS[k] = 0;
}

type Targets = object | object[];

/** Phaser tween as a Promise (resolves on complete or stop). Zero duration applies the end state at once. */
export function tween(
  scene: Phaser.Scene,
  targets: Targets,
  props: Record<string, number>,
  duration: number,
  extra: { ease?: string; delay?: number; yoyo?: boolean; repeat?: number } = {},
): Promise<void> {
  if (duration <= 0) {
    if (!extra.yoyo) for (const t of Array.isArray(targets) ? targets : [targets]) Object.assign(t, props);
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    scene.tweens.add({
      targets,
      ...props,
      duration,
      ease: extra.ease ?? 'Cubic.easeOut',
      delay: extra.delay ?? 0,
      yoyo: extra.yoyo,
      repeat: extra.repeat,
      onComplete: () => resolve(),
      onStop: () => resolve(),
    });
  });
}

export function wait(scene: Phaser.Scene, ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise<void>((resolve) => scene.time.delayedCall(ms, () => resolve()));
}

/** Depth of cards in flight: above the hand fan (300+), below the HUD (450) and the summary panel (500). */
const FLYING_DEPTH = 400;
/**
 * Resting depths come in bands (lixo 10+, meld rows 20-170, opponents' backs 30+, the fan 300+). A sprite whose
 * depth changes by more than this moved between bands, i.e. it flies across the table rather than reflowing.
 */
const REGION_GAP = 100;

/** Where a sprite rests on screen (what a flight starts from or lands on). */
interface Pose {
  x: number;
  y: number;
  angle: number;
  scaleX: number;
  scaleY: number;
  depth: number;
}

/** Where sprites that were not on screen before the event come from. `hidden`: they travel face-down and turn over on landing. */
interface Origin {
  at: Placement;
  scale: number;
  hidden: boolean;
}

interface FlyOptions {
  /** Flight time (default DURATIONS.play). */
  duration?: number;
  /** Delay between successive new sprites (ms). */
  stagger?: number;
  /** New sprites in this id order fly first (the deal order); others follow. */
  order?: number[];
}

/**
 * Plays the animation for one event and advances ctx.display. Sprites live in ctx.sprites keyed by Card.id, so a
 * card that stays on screen keeps its sprite: we note where every sprite rests, render the new state, then fly each
 * sprite from its old pose to its new one (hands and meld rows reflow the same way). Sprites new to the screen
 * start at the event's origin (stock, lixo, morto, or the hand of a seat whose cards are hidden).
 */
export async function playEvent(scene: Phaser.Scene, event: GameEvent, ctx: TableContext): Promise<void> {
  const before = ctx.display;
  const poses = snapshot(ctx);
  ctx.display = applyEvent(before, event);
  switch (event.type) {
    case 'handStarted':
      return animateDeal(scene, event, ctx);
    case 'drew':
      ctx.render();
      return fly(scene, ctx, poses, { at: { ...stockPos, angle: 0 }, scale: SCALE.table, hidden: true });
    case 'discarded':
      playSfx(scene, 'cardPlay');
      ctx.render();
      return fly(scene, ctx, poses, handOrigin(ctx, event.seat));
    case 'melded':
    case 'extended':
      ctx.render();
      return fly(scene, ctx, poses, handOrigin(ctx, event.seat));
    case 'discardTaken':
      ctx.render();
      return fly(scene, ctx, poses, { at: { ...discardPos, angle: 0 }, scale: SCALE.table, hidden: false }, { stagger: DURATIONS.dealStagger });
    case 'mortoTaken': {
      // The pile that leaves is the last one drawn; note where it lay before the render removes it.
      const piles = mortoPositions(before.mortoPiles);
      const at = piles[piles.length - 1] ?? { ...stockPos, angle: 0 };
      ctx.render();
      return fly(scene, ctx, poses, { at, scale: SCALE.morto, hidden: true }, { stagger: DURATIONS.dealStagger });
    }
    case 'handEnded': {
      ctx.render();
      await playBanner(scene, event.result.reason === 'bater' ? 'Bateu!' : 'Monte acabou', '#ffd24a', event.result.reason === 'bater' ? 96 : 72);
      ctx.summary?.destroy();
      ctx.summary = showHandSummary(scene, event.result, event.scores, myTeam(ctx));
      await wait(scene, DURATIONS.summary);
      return;
    }
    case 'matchEnded':
      ctx.render();
      await playBanner(scene, event.winner === myTeam(ctx) ? 'Vitória!' : 'Derrota', event.winner === myTeam(ctx) ? '#ffd24a' : '#f7f1df', 88);
      return;
    default:
      ctx.render();
      return;
  }
}

const myTeam = (ctx: TableContext): Team => (ctx.viewer % 2) as Team;

function snapshot(ctx: TableContext): Map<number, Pose> {
  const out = new Map<number, Pose>();
  for (const id of ctx.sprites.ids()) {
    const im = ctx.sprites.get(id)!;
    out.set(id, poseOf(im));
  }
  return out;
}

/** A seat's hand as the origin of cards it plays: the viewer's own cards already have sprites, others come face-down. */
function handOrigin(ctx: TableContext, seat: Seat): Origin {
  const screen = screenSeat(seat, ctx.viewer);
  return { at: seatAnchor(screen), scale: screen === 0 ? SCALE.hand : SCALE.side, hidden: true };
}

/** Signed shortest turn from `from` to `to` in degrees (Phaser keeps angles in -180..180). */
const turn = (from: number, to: number): number => ((((to - from + 540) % 360) + 360) % 360) - 180;

const moved = (a: Pose, b: Pose): boolean =>
  Math.abs(a.x - b.x) > 0.5 || Math.abs(a.y - b.y) > 0.5 || Math.abs(turn(a.angle, b.angle)) > 0.5 || Math.abs(a.scaleX - b.scaleX) > 0.001;

/**
 * Flies every sprite from where it was (`poses`, or `origin` when it is new) to where the last render put it,
 * then renders again so depths and interactivity are back to rest. A new face-up card from a hidden origin travels
 * as a card back and turns over on landing.
 */
async function fly(scene: Phaser.Scene, ctx: TableContext, poses: Map<number, Pose> | null, origin: Origin, opts: FlyOptions = {}): Promise<void> {
  const duration = opts.duration ?? DURATIONS.play;
  const stagger = opts.stagger ?? 0;
  const rank = new Map((opts.order ?? []).map((id, i) => [id, i]));
  const ids = ctx.sprites.ids();
  const flights: Promise<void>[] = [];
  // Sprites already on screen: all move at once. A card changing place (hand to meld, lixo to hand...) flies above
  // everything; a reflow inside the same row keeps its resting depth so the fan's overlap stays right.
  let lift = FLYING_DEPTH;
  for (const id of ids) {
    const from = poses?.get(id);
    if (!from) continue;
    const im = ctx.sprites.get(id)!;
    const to = poseOf(im);
    if (!moved(from, to)) continue;
    const depth = Math.abs(to.depth - from.depth) > REGION_GAP ? lift++ : to.depth;
    flights.push(flyOne(scene, im, from, to, depth, duration, 0, null));
  }
  // New sprites: from the origin, one after another (in `order` first, the rest as drawn; sort is stable).
  const fresh = ids.filter((id) => !poses?.has(id));
  fresh.sort((a, b) => (rank.get(a) ?? Infinity) - (rank.get(b) ?? Infinity));
  fresh.forEach((id, k) => {
    const im = ctx.sprites.get(id)!;
    const to = poseOf(im);
    const from: Pose = { ...origin.at, scaleX: origin.scale, scaleY: origin.scale, depth: 0 };
    const face = im.texture.key;
    const flip = origin.hidden && face !== CARD_BACK_KEY ? face : null;
    flights.push(flyOne(scene, im, from, to, FLYING_DEPTH + 100 + k, duration, k * stagger, flip));
  });
  await Promise.all(flights);
  ctx.render();
}

const poseOf = (im: Phaser.GameObjects.Image): Pose => ({ x: im.x, y: im.y, angle: im.angle, scaleX: im.scaleX, scaleY: im.scaleY, depth: im.depth });

/** One sprite from `from` to `to`; with `flipTo` it travels face-down and turns to that texture on landing. */
async function flyOne(
  scene: Phaser.Scene,
  im: Phaser.GameObjects.Image,
  from: Pose,
  to: Pose,
  depth: number,
  duration: number,
  delay: number,
  flipTo: string | null,
): Promise<void> {
  im.setPosition(from.x, from.y).setAngle(from.angle).setScale(from.scaleX, from.scaleY).setDepth(depth);
  if (flipTo) im.setTexture(CARD_BACK_KEY);
  await tween(scene, im, { x: to.x, y: to.y, angle: from.angle + turn(from.angle, to.angle), scaleX: to.scaleX, scaleY: to.scaleY }, duration, { delay });
  if (!flipTo) return;
  await tween(scene, im, { scaleX: 0 }, DURATIONS.flip, { ease: 'Sine.easeIn' });
  im.setTexture(flipTo);
  await tween(scene, im, { scaleX: to.scaleX }, DURATIONS.flip, { ease: 'Sine.easeOut' });
}

/** Deal: 11 cards to each seat, one at a time starting left of the dealer, then the two mortos slide out of the stock. */
async function animateDeal(scene: Phaser.Scene, e: Extract<GameEvent, { type: 'handStarted' }>, ctx: TableContext): Promise<void> {
  ctx.summary?.destroy();
  ctx.summary = null;
  ctx.render();
  // The mortos wait inside the stock until the hands are dealt.
  const piles = ctx.mortoPiles();
  const rest = piles.map((p) => ({ x: p.x, y: p.y, angle: p.angle }));
  for (const p of piles) p.setPosition(stockPos.x, stockPos.y).setAngle(0).setVisible(false);
  playSfx(scene, 'cardDeal');
  const order: number[] = [];
  const mine = ctx.hands.get(0)!.shown.map((c) => c.id);
  const ids = (seat: number): number[] => (seat === ctx.viewer && mine.length > 0 ? mine : dealtBacks(ctx.display, seat));
  const perSeat = [0, 1, 2, 3].map((seat) => ids(seat));
  for (let i = 0; i < 11; i++)
    for (let o = 1; o <= 4; o++) {
      const id = perSeat[(e.dealer + o) % 4]![i];
      if (id !== undefined) order.push(id);
    }
  const deck: Origin = { at: { ...stockPos, angle: 0 }, scale: SCALE.table, hidden: true };
  await fly(scene, ctx, null, deck, { duration: DURATIONS.dealFly, stagger: DURATIONS.dealStagger, order });
  for (const p of piles) p.setVisible(true);
  await Promise.all(piles.map((p, i) => tween(scene, p, { x: rest[i]!.x, y: rest[i]!.y, angle: rest[i]!.angle }, DURATIONS.dealFly, { delay: i * 80 })));
}

/** Sprite ids of a face-down hand (as HandView draws it). */
function dealtBacks(d: DisplayState, seat: number): number[] {
  return Array.from({ length: d.handSizes[seat] ?? 0 }, (_, i) => backId(seat, i));
}
