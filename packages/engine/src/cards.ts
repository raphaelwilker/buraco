import type { Card, Rank, Seat, Suit, Team } from './types';

export const RANKS: readonly Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUITS: readonly Suit[] = ['clubs', 'hearts', 'spades', 'diamonds'];

/** Fixed-order (unshuffled) 104-card deck; id = copy*52 + suitIndex*13 + rankIndex. */
export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (let copy = 0; copy < 2; copy++)
    SUITS.forEach((suit, s) => RANKS.forEach((rank, r) => deck.push({ id: copy * 52 + s * 13 + r, rank, suit })));
  return deck;
}

export const teamOf = (seat: Seat): Team => (seat % 2) as Team;
export const partnerOf = (seat: Seat): Seat => ((seat + 2) % 4) as Seat;

export function cardPoints(card: Card): number {
  if (card.rank === 'A') return 15;
  if (card.rank === '2') return 20;
  if (['3', '4', '5', '6', '7'].includes(card.rank)) return 5;
  return 10;
}

export const sameId = (a: Card, b: Card): boolean => a.id === b.id;
