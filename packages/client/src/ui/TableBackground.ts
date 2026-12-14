import Phaser from 'phaser';
import { STAGE } from '../layout';

/** Green felt over the whole stage, darker towards the edges, with a faint frame around the play area. */
export class TableBackground {
  constructor(scene: Phaser.Scene) {
    const g = scene.add.graphics().setDepth(-10);
    g.fillStyle(0x145229, 1).fillRect(0, 0, STAGE.width, STAGE.height);
    g.fillStyle(0x1d6b3a, 1).fillRoundedRect(10, 10, STAGE.width - 20, STAGE.height - 20, 40);
    // vignette: darker edges
    for (let i = 0; i < 8; i++) g.lineStyle(12, 0x000000, 0.045).strokeRoundedRect(i * 6, i * 6, STAGE.width - i * 12, STAGE.height - i * 12, 44);
    // faint frame around the melds and the piles
    g.lineStyle(2, 0x2f8250, 0.45).strokeRoundedRect(128, 144, 1024, 410, 22);
    // watermark: two overlapping rings behind the piles
    g.lineStyle(12, 0x226e40, 0.5).strokeCircle(600, 346, 62).strokeCircle(690, 346, 62);
  }
}
