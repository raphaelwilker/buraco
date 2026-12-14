import { dealHand, applyAction } from './hand';
import { seededShuffler } from './shuffler';
import type { Action, GameEvent, HandState, PlayerAction, Seat, Shuffler, Team } from './types';
import { validateAction } from './validate';

export interface MatchState {
  seed: number;
  target: number;
  handNumber: number;
  scores: [number, number];
  dealer: Seat;
  phase: 'inHand' | 'handOver' | 'matchOver';
  hand: HandState;
  winner: Team | null;
  /**
   * Deals every hand when injected (`createMatch({ shuffler })`); absent = `seededShuffler(seed + handNumber)`.
   * A function, so a state that holds one cannot be structuredCloned or serialised.
   */
  shuffler?: Shuffler;
}

export class IllegalActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IllegalActionError';
  }
}

const startedEvent = (hand: HandState, scores: [number, number]): GameEvent => ({
  type: 'handStarted',
  dealer: hand.dealer,
  turn: hand.turn,
  hands: hand.hands.map((h, i) => (i === 0 ? structuredClone(h) : null)),
  scores,
});

export function createMatch(opts: {
  seed: number;
  target?: number;
  initialScores?: [number, number];
  shuffler?: Shuffler;
}): { state: MatchState; events: GameEvent[] } {
  const scores: [number, number] = opts.initialScores ? [...opts.initialScores] : [0, 0];
  const hand = dealHand(3, opts.shuffler ?? seededShuffler(opts.seed + 1));
  const state: MatchState = {
    seed: opts.seed,
    target: opts.target ?? 3000,
    handNumber: 1,
    scores,
    dealer: 3,
    phase: 'inHand',
    hand,
    winner: null,
    ...(opts.shuffler ? { shuffler: opts.shuffler } : {}),
  };
  return { state, events: [startedEvent(hand, [...scores])] };
}

export function reduce(state: MatchState, action: Action): { state: MatchState; events: GameEvent[] } {
  if (action.type === 'nextHand') {
    if (state.phase !== 'handOver') throw new IllegalActionError('nextHand only after a hand ends');
    const dealer = ((state.dealer + 1) % 4) as Seat;
    const handNumber = state.handNumber + 1;
    const hand = dealHand(dealer, state.shuffler ?? seededShuffler(state.seed + handNumber));
    const next: MatchState = { ...state, handNumber, dealer, phase: 'inHand', hand };
    return { state: next, events: [startedEvent(hand, [...state.scores])] };
  }
  if (state.phase !== 'inHand') throw new IllegalActionError('hand is not in progress');
  const v = validateAction(state.hand, action.seat, action);
  if (!v.ok) throw new IllegalActionError(v.reason);
  const r = applyAction(state.hand, action);
  const next: MatchState = { ...state, hand: r.state };
  const events: GameEvent[] = [];
  for (const e of r.events) {
    if (e.type !== 'handEnded') {
      events.push(e);
      continue;
    }
    const scores: [number, number] = [
      state.scores[0] + e.result.scores[0].total,
      state.scores[1] + e.result.scores[1].total,
    ];
    next.scores = scores;
    next.phase = 'handOver';
    events.push({ ...e, scores: [...scores] });
    const [a, b] = scores;
    if ((a >= state.target || b >= state.target) && a !== b) {
      next.phase = 'matchOver';
      next.winner = a > b ? 0 : 1;
      events.push({ type: 'matchEnded', winner: next.winner });
    }
  }
  return { state: next, events };
}

export function isLegal(state: MatchState, action: PlayerAction): boolean {
  return state.phase === 'inHand' && validateAction(state.hand, action.seat, action).ok;
}
