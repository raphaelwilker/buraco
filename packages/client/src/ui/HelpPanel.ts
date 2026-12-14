import Phaser from 'phaser';
import { STAGE } from '../layout';
import { makeText } from './text';

const DEPTH = 600;

/** The rules (design spec, "Regras"), short and in pt-BR: [title, body] per section, in two columns. */
const HELP_COLUMNS: Array<Array<[string, string]>> = [
  [
    ['A mesa', '2 baralhos, 104 cartas, sem coringas de baralho. Você e o Bot 3 jogam contra o Bot 2 e o Bot 4. Cada um recebe 11 cartas; há 2 mortos de 11 e o resto é o monte. O lixo começa vazio.'],
    ['Na sua vez', 'Compre do monte ou pegue o lixo, baixe jogos se quiser e termine descartando uma carta.'],
    [
      'Como clicar',
      'Clique nas cartas da mão para selecioná-las. Monte: compra. Lixo: com 2 ou mais selecionadas, forma jogo novo com o topo; sem seleção, o topo vai para um jogo da dupla. "Baixar" baixa a seleção como jogo novo; clicar num jogo da dupla acrescenta a seleção. "Descartar" joga no lixo a carta selecionada.',
    ],
    [
      'Jogos',
      'Trinca: 3 ou mais cartas do mesmo valor. Sequência: 3 ou mais cartas seguidas do mesmo naipe (A-2-3 ou Q-K-A; K-A-2 não vale). O 2 é coringa, no máximo 1 por jogo; o 2 do naipe na sua posição na sequência é carta normal. Exceção: uma trinca só de 2 é permitida e conta como jogo limpo. Os jogos são da dupla.',
    ],
  ],
  [
    ['Buraco', 'Jogo com 7 ou mais cartas. Limpo (sem coringa) vale 200, sujo 100, e o real (sequência limpa do A ao A, 14 cartas) vale 500.'],
    ['Lixo fechado', 'Só pega o lixo quem usa a carta do topo na mesma jogada: jogo novo com 2 ou mais cartas da mão, ou acréscimo a um jogo da dupla. Leva o lixo inteiro. Topo 2 não se pega.'],
    ['Morto', 'Quem fica sem cartas pega o morto da dupla e continua jogando. Dupla que não pegou o morto perde 100 no fim da mão. Depois que a dupla pegou o morto, enquanto não tiver buraco, uma jogada não pode deixar menos de 2 cartas na mão e a última carta não pode ser descartada.'],
    ['Bater', 'Só bate a dupla que já pegou o morto e tem ao menos 1 buraco, descartando a última carta ou baixando tudo. Bater vale +100. Se o monte acabar e quem joga não puder comprar nem pegar o lixo, a mão termina sem batida.'],
    ['Pontos', 'Ás 15, 2 vale 20, 3 a 7 valem 5, 8 a K valem 10. Cartas nos jogos somam; as que sobram na mão descontam. Vence a dupla que chegar a 3000 pontos com mais pontos que a outra; empatou, joga-se mais uma mão.'],
  ],
];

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
    const w = 1080;
    const h = 680;
    const cx = STAGE.width / 2;
    const cy = STAGE.height / 2;
    const g = s.add.graphics();
    g.fillStyle(0x000000, 0.45).fillRoundedRect(cx - w / 2 + 4, cy - h / 2 + 8, w, h, 20);
    g.fillStyle(0x1b120b, 0.97).fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 20);
    g.lineStyle(3, 0xd9a441, 1).strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 20);
    c.add(g);
    const panelHit = s.add.rectangle(cx, cy, w, h, 0x000000, 0).setInteractive();
    c.add(panelHit);
    c.add(makeText(s, cx, cy - h / 2 + 34, 'Como jogar', 30, '#ffd24a'));
    const colWidth = w / 2 - 50;
    HELP_COLUMNS.forEach((sections, i) => {
      const x = cx - w / 2 + 34 + i * (w / 2 - 10);
      let y = cy - h / 2 + 66;
      for (const [title, body] of sections) {
        c.add(makeText(s, x, y, title, 18, '#ffd24a').setOrigin(0, 0));
        y += 23;
        const t = makeText(s, x, y, body, 16, '#f7f1df', { fontStyle: 'normal', wordWrap: { width: colWidth }, lineSpacing: 0 }).setOrigin(0, 0);
        c.add(t);
        y += t.height + 8;
      }
    });
    const btn = s.add.container(cx, cy + h / 2 - 36);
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
