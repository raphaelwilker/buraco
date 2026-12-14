import { createDeck } from '../src/cards';
import type { Card, HandState, Rank, Suit } from '../src/types';

const SUIT_CODE: Record<string, Suit> = { C: 'clubs', H: 'hearts', S: 'spades', D: 'diamonds' };

/** Parse e.g. "7H 10S AC 7H'" (a trailing ' means the second copy) into cards with real ids. */
export function parse(spec: string): Card[] {
  const deck = createDeck();
  return spec.trim().split(/\s+/).filter(Boolean).map((tok) => {
    const second = tok.endsWith("'");
    const t = second ? tok.slice(0, -1) : tok;
    const suit = SUIT_CODE[t.slice(-1)];
    const rank = t.slice(0, -1) as Rank;
    const card = suit && deck.find((c) => c.rank === rank && c.suit === suit && (c.id >= 52) === second);
    if (!card) throw new Error(`bad card token: ${tok}`);
    return card;
  });
}

export const ids = (cards: readonly Card[]): number[] => cards.map((c) => c.id);

/** Explicit hand state for tests; unspecified fields get empty/neutral defaults. */
export function makeHand(partial: Partial<HandState>): HandState {
  const melds = partial.melds ?? [];
  return {
    dealer: 3,
    turn: 0,
    stage: 'draw',
    hands: [[], [], [], []],
    stock: [],
    discard: [],
    mortos: [[], []],
    mortoTaken: [false, false],
    melds,
    nextMeldId: melds.reduce((m, x) => Math.max(m, x.id + 1), 1),
    result: null,
    ...partial,
  };
}
