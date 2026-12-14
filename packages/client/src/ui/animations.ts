import Phaser from 'phaser';
import type { GameEvent } from '@buraco/engine';
import { applyEvent } from '../displayState';
import type { TableContext } from './TableContext';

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

/**
 * Advances ctx.display by one event and redraws the table. No animation yet (Task 13 adds one per event type);
 * the scene already runs this through the event queue, one task per event.
 */
export async function playEvent(_scene: Phaser.Scene, event: GameEvent, ctx: TableContext): Promise<void> {
  ctx.display = applyEvent(ctx.display, event);
  ctx.render();
}
