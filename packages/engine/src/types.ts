export type Suit = 'clubs' | 'hearts' | 'spades' | 'diamonds';
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';
/** `id` is the position in the unshuffled 104-card deck (0..103); the two copies of a card differ by id. */
export interface Card { id: number; rank: Rank; suit: Suit }
export type Seat = 0 | 1 | 2 | 3;
export type Team = 0 | 1; // seat % 2
export type Rng = () => number;
/** Produces a shuffled copy of the deck; injectable so a server can use cryptographic randomness. */
export type Shuffler = (deck: readonly Card[]) => Card[];
