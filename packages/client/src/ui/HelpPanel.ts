import Phaser from 'phaser';
import { STAGE } from '../layout';
import { makeText } from './text';

const DEPTH = 600;

/** Modal help (how to play). Fully destroyed on close. */
export class HelpPanel {
  private container: Phaser.GameObjects.Container | null = null;

  constructor(private readonly scene: Phaser.Scene) {}

  get visible(): boolean {
    return this.container !== null;
  }

  toggle(): void {
    if (this.container) this.close();
    else this.open();
  }

  close(): void {
    this.container?.destroy();
    this.container = null;
  }

  open(): void {
    if (this.container) return;
    const s = this.scene;
    const c = s.add.container(0, 0).setDepth(DEPTH);
    // Full-screen blocker: swallows clicks while the panel is open; clicking it closes the panel.
    const blocker = s.add.rectangle(STAGE.width / 2, STAGE.height / 2, STAGE.width, STAGE.height, 0x000000, 0.6);
    blocker.setInteractive();
    blocker.on('pointerdown', () => this.close());
    c.add(blocker);
    const w = 700;
    const h = 570;
    const cx = STAGE.width / 2;
    const cy = STAGE.height / 2;
    const g = s.add.graphics();
    g.fillStyle(0x000000, 0.45).fillRoundedRect(cx - w / 2 + 4, cy - h / 2 + 8, w, h, 20);
    g.fillStyle(0x1b120b, 0.97).fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 20);
    g.lineStyle(3, 0xd9a441, 1).strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 20);
    c.add(g);
    const panelHit = s.add.rectangle(cx, cy, w, h, 0x000000, 0).setInteractive();
    c.add(panelHit);
    c.add(makeText(s, cx, cy - 250, 'Como jogar', 34, '#ffd24a'));
    const line = (dy: number, text: string, size = 18, color = '#f7f1df'): void => {
      c.add(makeText(s, cx, cy + dy, text, size, color));
    };
    line(-170, 'Na sua vez: compre do monte ou pegue o lixo,', 20);
    line(-136, 'baixe jogos e termine descartando uma carta.', 20);
    line(-80, 'Clique nas cartas da mão para selecioná-las.', 18, '#c9b89f');
    line(-50, 'Clique no monte para comprar e no lixo para pegá-lo.', 18, '#c9b89f');
    line(-20, '"Baixar" baixa as cartas selecionadas como um jogo novo;', 18, '#c9b89f');
    line(10, 'clicar num jogo da sua dupla acrescenta as selecionadas.', 18, '#c9b89f');
    line(40, '"Descartar" joga no lixo a carta selecionada.', 18, '#c9b89f');
    line(110, 'As regras completas entram aqui em breve.', 16);
    const btn = s.add.container(cx, cy + 250);
    const bg = s.add.graphics();
    bg.fillStyle(0xe39a1c, 1).fillRoundedRect(-70, -22, 140, 44, 12);
    bg.lineStyle(2, 0xffffff, 0.4).strokeRoundedRect(-70, -22, 140, 44, 12);
    btn.add([bg, makeText(s, 0, 0, 'Fechar', 20, '#ffffff').setStroke('#000000', 3)]);
    btn.setSize(140, 44).setInteractive({ useHandCursor: true });
    btn.on('pointerdown', () => this.close());
    c.add(btn);
    this.container = c;
  }
}
