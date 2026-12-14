import Phaser from 'phaser';
import { BUTTONS } from '../layout';
import { makeText } from './text';

const DEPTH = 420;

class PillButton {
  private readonly container: Phaser.GameObjects.Container;
  private enabled = false;

  constructor(scene: Phaser.Scene, x: number, y: number, label: string, fill: number, rim: number, onClick: () => void) {
    const w = BUTTONS.width;
    const h = BUTTONS.height;
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.4).fillRoundedRect(-w / 2 + 2, -h / 2 + 5, w, h, h / 2);
    g.fillStyle(rim, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.fillStyle(fill, 1).fillRoundedRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, (h - 8) / 2);
    g.fillStyle(0xffffff, 0.18).fillRoundedRect(-w / 2 + 12, -h / 2 + 7, w - 24, 10, 5);
    const text = makeText(scene, 0, 0, label, 19, '#ffffff').setStroke('#000000', 3);
    this.container = scene.add.container(x, y, [g, text]).setDepth(DEPTH);
    this.container.setSize(w, h);
    this.container.setInteractive({ useHandCursor: true });
    this.container.on('pointerdown', () => this.enabled && onClick());
    this.container.on('pointerover', () => this.enabled && this.container.setScale(1.05));
    this.container.on('pointerout', () => this.container.setScale(1));
    this.setEnabled(false);
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.container.setAlpha(on ? 1 : 0.35);
    if (!on) this.container.setScale(1);
    if (this.container.input) this.container.input.cursor = on ? 'pointer' : 'default';
  }

  get isEnabled(): boolean {
    return this.enabled;
  }
}

/** "Baixar" (selection as a new meld) and "Descartar" (the one selected card). Enabled by the scene from `buttonStates`. */
export class ActionButtons {
  onMeld: () => void = () => {};
  onDiscard: () => void = () => {};
  private readonly meld: PillButton;
  private readonly discard: PillButton;

  constructor(scene: Phaser.Scene) {
    this.meld = new PillButton(scene, BUTTONS.meld.x, BUTTONS.meld.y, 'Baixar', 0x2e9b57, 0xf2d27a, () => this.onMeld());
    this.discard = new PillButton(scene, BUTTONS.discard.x, BUTTONS.discard.y, 'Descartar', 0xd8322f, 0xf2b632, () => this.onDiscard());
  }

  setEnabled(meld: boolean, discard: boolean): void {
    this.meld.setEnabled(meld);
    this.discard.setEnabled(discard);
  }

  /** Debug/tests. */
  states(): { meld: boolean; discard: boolean } {
    return { meld: this.meld.isEnabled, discard: this.discard.isEnabled };
  }
}
