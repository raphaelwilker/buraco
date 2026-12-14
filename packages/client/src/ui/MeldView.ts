import Phaser from 'phaser';
import type { Meld, Team } from '@buraco/engine';
import { MELD, SCALE, cardTextureKey, meldRow, meldRowPosition } from '../layout';
import type { CardSprites } from './TableContext';
import { makeText } from './text';

const BASE_DEPTH = 20;
/** Depth room per meld line (one more than the most cards a meld can have). */
const LINE_DEPTH = MELD.maxCards + 2;
const MAX_LINES = 8;
const TAG: Record<NonNullable<Meld['canastra']>, { text: string; color: string }> = {
  clean: { text: 'limpo', color: '#1f7a3f' },
  dirty: { text: 'sujo', color: '#8a5a12' },
  real: { text: 'real', color: '#7a1f6b' },
};

/** The melds on the table: the viewer's team above the hand (clickable, to add cards), the other team near the top. */
export class MeldView {
  private tags: Phaser.GameObjects.Text[] = [];
  /** Hit boxes of the viewer's team melds (debug/tests). */
  boxes = new Map<number, { x: number; y: number; width: number; height: number }>();

  constructor(private readonly scene: Phaser.Scene) {}

  render(melds: readonly Meld[], myTeam: Team, sprites: CardSprites): void {
    for (const t of this.tags) t.destroy();
    this.tags = [];
    this.boxes.clear();
    for (const side of ['mine', 'theirs'] as const) {
      const team = side === 'mine' ? myTeam : ((1 - myTeam) as Team);
      const list = melds.filter((m) => m.team === team);
      list.forEach((m, index) => {
        const origin = meldRowPosition(side, index, m.cards.length, list.length);
        // Mine: the lower line (nearest the hand) in front; theirs: the lower line in front too (it grows downward).
        const line = meldRow(index);
        const layer = side === 'mine' ? MAX_LINES - line : line;
        const depth = BASE_DEPTH + layer * LINE_DEPTH;
        const role = side === 'mine' ? ({ kind: 'meld', meldId: m.id } as const) : null;
        m.cards.forEach((c, i) => {
          const p = { x: origin.x + MELD.cardWidth / 2 + i * MELD.step, y: origin.y + MELD.cardHeight / 2, angle: 0 };
          sprites.place(c.id, cardTextureKey(c), p, SCALE.meld, depth + Math.min(i, LINE_DEPTH - 1), role);
        });
        const width = MELD.cardWidth + (m.cards.length - 1) * MELD.step;
        if (side === 'mine') this.boxes.set(m.id, { x: origin.x, y: origin.y, width, height: MELD.cardHeight });
        // Tag on the top half of the last card: it stays visible when a front line covers the bottom of this one.
        if (m.canastra) {
          const tag = TAG[m.canastra];
          const t = makeText(this.scene, origin.x + width - MELD.cardWidth / 2, origin.y + 24, tag.text, 11, '#ffffff', {
            backgroundColor: tag.color,
            padding: { x: 4, y: 1 },
          }).setDepth(depth + LINE_DEPTH - 1);
          this.tags.push(t);
        }
      });
    }
  }
}
