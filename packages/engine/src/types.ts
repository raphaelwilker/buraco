// Type-only imports: no runtime cycle with meld.ts / scoring.ts.
import type { Meld } from './meld';
import type { HandScore } from './scoring';

export type Suit = 'clubs' | 'hearts' | 'spades' | 'diamonds';
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';
/** `id` is the position in the unshuffled 104-card deck (0..103); the two copies of a card differ by id. */
export interface Card { id: number; rank: Rank; suit: Suit }
export type Seat = 0 | 1 | 2 | 3;
export type Team = 0 | 1; // seat % 2
export type Rng = () => number;
/** Produces a shuffled copy of the deck; injectable so a server can use cryptographic randomness. */
export type Shuffler = (deck: readonly Card[]) => Card[];


export type PlayerAction =
  | { type: 'draw'; seat: Seat }
  | { type: 'takeDiscard'; seat: Seat; use: { newMeld: number[] } | { extendMeld: number } }
  | { type: 'meld'; seat: Seat; cardIds: number[] }
  | { type: 'extend'; seat: Seat; meldId: number; cardIds: number[] }
  | { type: 'discard'; seat: Seat; cardId: number };
export type Action = PlayerAction | { type: 'nextHand' };

export interface HandResult {
  reason: 'bater' | 'stockOut';
  seat: Seat | null;
  scores: [HandScore, HandScore];
}

export interface HandState {
  dealer: Seat;
  turn: Seat;
  stage: 'draw' | 'play';
  hands: Card[][];
  stock: Card[];
  /** Top = last. */
  discard: Card[];
  /** Morto piles still on the table. */
  mortos: Card[][];
  mortoTaken: [boolean, boolean];
  melds: Meld[];
  nextMeldId: number;
  result: HandResult | null;
}

export type GameEvent =
  | { type: 'handStarted'; dealer: Seat; turn: Seat; hands: (Card[] | null)[]; scores: [number, number] }
  | { type: 'drew'; seat: Seat; card: Card | null }
  | { type: 'discardTaken'; seat: Seat; cards: Card[] }
  | { type: 'melded'; seat: Seat; meld: Meld }
  | { type: 'extended'; seat: Seat; meld: Meld; added: Card[] }
  | { type: 'discarded'; seat: Seat; card: Card }
  | { type: 'mortoTaken'; seat: Seat; cards: Card[] | null }
  | { type: 'handEnded'; result: HandResult; scores: [number, number] }
  | { type: 'matchEnded'; winner: Team };
