import { canTakeDiscard } from './hand';
import type { MatchState } from './match';
import type { Meld } from './meld';
import type { Card, GameEvent, HandResult, HandState, PlayerAction, Seat, Team } from './types';
import { validateAction } from './validate';

/** Everything a seat may know. Never contains other hands, the stock or morto cards. */
export interface PlayerView {
  seat: Seat;
  phase: MatchState['phase'];
  scores: [number, number];
  turn: Seat | null;
  stage: 'draw' | 'play';
  hand: Card[];
  handSizes: number[];
  stockCount: number;
  discard: Card[];
  melds: Meld[];
  /** Morto piles still on the table. */
  mortoPiles: number;
  mortoTaken: [boolean, boolean];
  canTakeDiscard: boolean;
  lastResult: HandResult | null;
  winner: Team | null;
}

export function viewFor(state: MatchState, seat: Seat): PlayerView {
  const h = state.hand;
  return structuredClone({
    seat,
    phase: state.phase,
    scores: state.scores,
    turn: state.phase === 'inHand' ? h.turn : null,
    stage: h.stage,
    hand: h.hands[seat]!,
    handSizes: h.hands.map((x) => x.length),
    stockCount: h.stock.length,
    discard: h.discard,
    melds: h.melds,
    mortoPiles: h.mortos.length,
    mortoTaken: h.mortoTaken,
    canTakeDiscard: canTakeDiscard(h, seat),
    lastResult: h.result,
    winner: state.winner,
  });
}

/** Copy of `event` as `seat` may see it. Never mutates the input (engine events share state references). */
export function filterEvent(event: GameEvent, seat: Seat): GameEvent {
  switch (event.type) {
    case 'drew':
      return event.seat === seat ? event : { ...event, card: null };
    case 'mortoTaken':
      return event.seat === seat ? event : { ...event, cards: null };
    case 'handStarted':
      return { ...event, hands: event.hands.map((h, i) => (i === seat ? h : null)) };
    default:
      return event;
  }
}

/** Placeholder cards with negative ids: can never collide with a real card (0..103). */
const fillers = (n: number, from: number): Card[] =>
  Array.from({ length: n }, (_, i) => ({ id: -(from + i) - 1, rank: 'A' as const, suit: 'clubs' as const }));

/** Validates `action` against only what the view knows (hidden zones are filled with placeholders). */
export function isLegalForView(view: PlayerView, action: PlayerAction): boolean {
  if (view.phase !== 'inHand' || view.turn === null) return false;
  const hands: Card[][] = [[], [], [], []];
  hands[view.seat] = view.hand;
  const state: HandState = {
    dealer: view.seat, // unused by validation
    turn: view.turn,
    stage: view.stage,
    hands,
    stock: fillers(view.stockCount, 0),
    discard: view.discard,
    mortos: Array.from({ length: view.mortoPiles }, (_, i) => fillers(11, view.stockCount + i * 11)),
    mortoTaken: view.mortoTaken,
    melds: view.melds,
    nextMeldId: view.melds.reduce((m, x) => Math.max(m, x.id + 1), 1),
    result: null,
  };
  return validateAction(state, view.seat, action).ok;
}
