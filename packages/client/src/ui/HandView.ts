import type { Card, Rank, Seat, Suit } from '@buraco/engine';
import { CARD_BACK_KEY, SCALE, SELECT_LIFT, cardTextureKey, handCardPositions, opponentHandPositions } from '../layout';
import { backId, type CardSprites } from './TableContext';

const SUIT_ORDER: Record<Suit, number> = { spades: 0, hearts: 1, clubs: 2, diamonds: 3 };
const RANK_ORDER: Record<Rank, number> = {
  A: 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13,
};

/** Display order of the player's hand: by suit (alternating colours), then rank; the 2s (wild cards) go last. */
export function sortHand(cards: readonly Card[]): Card[] {
  const key = (c: Card): number => (c.rank === '2' ? 1000 : 0) + SUIT_ORDER[c.suit] * 20 + RANK_ORDER[c.rank];
  return [...cards].sort((a, b) => key(a) - key(b) || a.id - b.id);
}

const HAND_DEPTH = 300;
const BACK_DEPTH = 30;

/** One screen seat's hand: the viewer's face-up and selectable (bottom), the others as card backs. */
export class HandView {
  /** The viewer's cards in the order they are drawn (left to right). */
  shown: Card[] = [];

  constructor(readonly screen: Seat) {}

  render(seat: number, cards: Card[] | null, size: number, selected: ReadonlySet<number>, sprites: CardSprites): void {
    if (this.screen === 0 && cards) {
      this.shown = sortHand(cards);
      const places = handCardPositions(this.shown.length);
      this.shown.forEach((c, i) => {
        const p = places[i]!;
        const lift = selected.has(c.id) ? SELECT_LIFT : 0;
        sprites.place(c.id, cardTextureKey(c), { ...p, y: p.y - lift }, SCALE.hand, HAND_DEPTH + i, { kind: 'hand', id: c.id });
      });
      return;
    }
    this.shown = [];
    const places = opponentHandPositions(this.screen, size);
    const scale = this.screen === 0 ? SCALE.hand : SCALE.side;
    places.forEach((p, i) => sprites.place(backId(seat, i), CARD_BACK_KEY, p, scale, BACK_DEPTH + i));
  }
}
