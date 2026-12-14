import Phaser from 'phaser';
import { devExpose, markScene } from '../devHooks';
import { STAGE } from '../layout';
import { newMatchSeed } from '../session';
import { HelpPanel } from '../ui/HelpPanel';
import { TableBackground } from '../ui/TableBackground';
import { bigButton } from '../ui/bigButton';
import { makeText } from '../ui/text';

const PLAY = { x: STAGE.width / 2, y: 450 } as const;
const HELP = { x: 1234, y: 40 } as const;

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    const cx = STAGE.width / 2;
    new TableBackground(this);
    this.add.rectangle(cx, STAGE.height / 2, STAGE.width, STAGE.height, 0x000000, 0.55);
    makeText(this, cx, 180, 'BURACO', 150, '#f7f1df', { fontStyle: 'bold italic', padding: { x: 20, y: 10 } }).setStroke('#1a0f07', 12);
    makeText(this, cx, 290, 'Você e o Bot 3 contra o Bot 2 e o Bot 4', 22, '#c9b89f');
    makeText(this, cx, 322, 'Partida até 3000 pontos', 18, '#c9b89f');
    const help = new HelpPanel(this);
    bigButton(this, PLAY.x, PLAY.y, 'Jogar', () => {
      if (!help.visible) this.scene.start('Table', { mode: 'local', seed: newMatchSeed() });
    });
    this.helpIcon(() => help.open());
    devExpose('__buracoMenu', { play: { ...PLAY }, help: { ...HELP }, helpOpen: () => help.visible });
    markScene('Menu');
  }

  /** Round "?" button in the top-right corner, like the table's. */
  private helpIcon(onClick: () => void): void {
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.4).fillCircle(1, 3, 22);
    g.fillStyle(0xf0ece2, 1).fillCircle(0, 0, 22);
    const icon = this.add.container(HELP.x, HELP.y, [g, makeText(this, 0, 1, '?', 30, '#2c1b10')]).setSize(44, 44);
    icon.setInteractive({ useHandCursor: true });
    icon.on('pointerdown', onClick);
  }
}
