import Phaser from 'phaser';
import type { Team } from '@buraco/engine';
import { devExpose, markScene } from '../devHooks';
import { STAGE } from '../layout';
import { TEAM_COLOR } from '../ui/Hud';
import { TableBackground } from '../ui/TableBackground';
import { bigButton } from '../ui/bigButton';
import { LOCAL_SEATS, victoryText } from '../ui/seatNames';
import { makeText } from '../ui/text';

export interface EndData {
  /** Engine team; the viewer is seat 0, so team 0 is "Nós". */
  winner: Team;
  scores: [number, number];
  /** Each hand's points, by engine team, in order. */
  hands: Array<[number, number]>;
  /** The match's seed: "Jogar de novo" deals the same cards again. */
  seed: number;
}

const ROWS_PER_COLUMN = 10;
const MAX_COLUMNS = 3;
const COLUMN_WIDTH = 290;
const ROW_HEIGHT = 24;
const TABLE_TOP = 350;
const AGAIN = { x: STAGE.width / 2, y: 660 } as const;

const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));

export class EndScene extends Phaser.Scene {
  constructor() {
    super('End');
  }

  create(data: EndData): void {
    const won = data.winner === 0;
    const cx = STAGE.width / 2;
    new TableBackground(this);
    this.add.rectangle(cx, STAGE.height / 2, STAGE.width, STAGE.height, 0x000000, 0.6);
    makeText(this, cx, 92, won ? 'VITÓRIA!' : 'DERROTA', 96, won ? '#ffd24a' : '#e8efe6').setStroke(won ? '#3a1608' : '#10161a', 10);
    makeText(this, cx, 168, victoryText(data.winner, LOCAL_SEATS.names), 26, '#f7f1df');
    this.scoreBoxes(data.scores);
    this.handTable(data.hands);
    bigButton(this, AGAIN.x, AGAIN.y, 'Jogar de novo', () => this.scene.start('Table', { mode: 'local', seed: data.seed }), {
      width: 300,
      height: 64,
      fontSize: 30,
    });
    devExpose('__buracoEnd', { winner: data.winner, scores: data.scores, hands: data.hands, seed: data.seed, again: { ...AGAIN } });
    markScene('End');
  }

  /** Final score, "Nós" x "Eles", in the team colours. */
  private scoreBoxes(scores: [number, number]): void {
    const cx = STAGE.width / 2;
    const g = this.add.graphics();
    for (const t of [0, 1] as const) {
      const x = cx + (t === 0 ? -150 : 150);
      g.fillStyle(TEAM_COLOR[t], 1).fillRoundedRect(x - 110, 205, 220, 80, 14);
      g.lineStyle(2, 0xffffff, 0.4).strokeRoundedRect(x - 110, 205, 220, 80, 14);
      makeText(this, x, 227, t === 0 ? 'Nós' : 'Eles', 20, '#ffffff');
      makeText(this, x, 261, String(scores[t]), 36, '#ffffff');
    }
    makeText(this, cx, 245, 'x', 30, '#c9b89f');
  }

  /** Points of every hand, in columns of ROWS_PER_COLUMN; a very long match shows its last hands. */
  private handTable(hands: Array<[number, number]>): void {
    const cx = STAGE.width / 2;
    const max = ROWS_PER_COLUMN * MAX_COLUMNS;
    const skipped = Math.max(0, hands.length - max);
    const shown = hands.slice(skipped);
    const columns = Math.max(1, Math.ceil(shown.length / ROWS_PER_COLUMN));
    const left = cx - (columns * COLUMN_WIDTH) / 2;
    const dim = '#c9b89f';
    for (let c = 0; c < columns; c++) {
      const x = left + c * COLUMN_WIDTH;
      makeText(this, x + 60, TABLE_TOP, 'Mão', 16, dim);
      makeText(this, x + 150, TABLE_TOP, 'Nós', 16, dim);
      makeText(this, x + 230, TABLE_TOP, 'Eles', 16, dim);
    }
    shown.forEach(([us, them], i) => {
      const x = left + Math.floor(i / ROWS_PER_COLUMN) * COLUMN_WIDTH;
      const y = TABLE_TOP + 26 + (i % ROWS_PER_COLUMN) * ROW_HEIGHT;
      makeText(this, x + 60, y, String(skipped + i + 1), 17, '#f7f1df');
      makeText(this, x + 150, y, signed(us), 17, us >= 0 ? '#bfe8b0' : '#ffb4a8');
      makeText(this, x + 230, y, signed(them), 17, them >= 0 ? '#bfe8b0' : '#ffb4a8');
    });
    if (skipped > 0) makeText(this, cx, TABLE_TOP + 26 + ROWS_PER_COLUMN * ROW_HEIGHT + 4, `(mãos 1 a ${skipped} omitidas)`, 14, dim);
  }
}
