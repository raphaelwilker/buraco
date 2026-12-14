import Phaser from 'phaser';
import { CARD_BACK_KEY, SCALE, SHADOW_KEY } from '../layout';

/** Tint of the bottom layer; each layer up is lighter, so the visible edges of the lower cards read as a darker side. */
const BOTTOM_SHADE = 0x80;
/** Offset of each layer from the one below (stage px) and a fixed rotation jitter per layer (degrees). */
const STEP = { x: -1, y: -1.4 };
const JITTER = [-1.2, 0.9, -0.6, 1.4, -0.9, 1.1, 0.4];
const SHADOW = { x: 2, y: 3 };

/** Layers drawn for a pile of `count` cards (at least 1, at most 7). */
export const pileLayerCount = (count: number): number => Math.max(1, Math.min(JITTER.length, Math.ceil(count / 6)));

/** A face-down pile as a stack of card backs with a soft shadow. One Container, so it moves and is destroyed as a whole. */
export class DeckPile extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x: number, y: number, count: number, scale: number = SCALE.table, angle = 0) {
    super(scene, x, y);
    this.setAngle(angle);
    this.add(scene.add.image(SHADOW.x, SHADOW.y, SHADOW_KEY).setScale(scale));
    const n = pileLayerCount(count);
    for (let i = 0; i < n; i++) {
      const lift = n > 1 ? i / (n - 1) : 1;
      const v = Math.round(BOTTOM_SHADE + (0xff - BOTTOM_SHADE) * lift);
      const card = scene.add.image(STEP.x * i, STEP.y * i, CARD_BACK_KEY).setAngle(JITTER[i]!).setScale(scale);
      if (i < n - 1) card.setTint(Phaser.Display.Color.GetColor(v, v, v));
      this.add(card);
    }
    scene.add.existing(this);
  }
}
