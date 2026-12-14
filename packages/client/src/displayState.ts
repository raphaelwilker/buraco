import type { Card, GameEvent, Meld, PlayerView } from '@buraco/engine';

type Phase = PlayerView['phase'];

/**
 * What is on screen right now. It advances event by event (so animations stay in sync) and is only
 * rebuilt from a PlayerView when the event queue is idle and the two disagree. Cards are tracked by
 * `Card.id`: two copies of the same rank+suit exist.
 */
export interface DisplayState {
  scores: [number, number];
  turn: number | null;
  stage: 'draw' | 'play';
  /** Per seat: the cards when visible to this viewer, null when face-down. */
  hands: (Card[] | null)[];
  handSizes: number[];
  stockCount: number;
  /** Top = last. */
  discard: Card[];
  melds: Meld[];
  mortoPiles: number;
  mortoTaken: [boolean, boolean];
  phase: Phase;
}

const HAND = 11;
const STOCK_AT_DEAL = 104 - 4 * HAND - 2 * HAND;

export function emptyDisplay(): DisplayState {
  return {
    scores: [0, 0],
    turn: null,
    stage: 'draw',
    hands: [null, null, null, null],
    handSizes: [0, 0, 0, 0],
    stockCount: 0,
    discard: [],
    melds: [],
    mortoPiles: 0,
    mortoTaken: [false, false],
    phase: 'inHand',
  };
}

const clone = <T>(x: T): T => structuredClone(x);

function mapSeat<T>(arr: T[], seat: number, f: (x: T) => T): T[] {
  return arr.map((x, i) => (i === seat ? f(x) : x));
}

/** Removes exactly the cards with these ids (never by rank+suit) and fixes the size. */
function removeCards(s: DisplayState, seat: number, ids: ReadonlySet<number>): DisplayState {
  const cards = s.hands[seat] ?? null;
  if (cards) {
    const left = cards.filter((c) => !ids.has(c.id));
    return { ...s, hands: mapSeat(s.hands, seat, () => left), handSizes: mapSeat(s.handSizes, seat, () => left.length) };
  }
  return { ...s, handSizes: mapSeat(s.handSizes, seat, (n) => Math.max(0, n - ids.size)) };
}

function addCards(s: DisplayState, seat: number, cards: Card[] | null, count: number): DisplayState {
  const mine = s.hands[seat] ?? null;
  const hands = mine && cards ? mapSeat(s.hands, seat, () => [...mine, ...clone(cards)]) : s.hands;
  return { ...s, hands, handSizes: mapSeat(s.handSizes, seat, (n) => n + count) };
}

/** Pure reducer: the display state after `event` has been (or is being) animated. */
export function applyEvent(s: DisplayState, e: GameEvent): DisplayState {
  switch (e.type) {
    case 'handStarted':
      return {
        scores: [e.scores[0], e.scores[1]],
        turn: e.turn,
        stage: 'draw',
        hands: e.hands.map((h) => (h ? clone(h) : null)),
        handSizes: e.hands.map(() => HAND),
        stockCount: STOCK_AT_DEAL,
        discard: [],
        melds: [],
        mortoPiles: 2,
        mortoTaken: [false, false],
        phase: 'inHand',
      };
    case 'drew':
      return {
        ...addCards(s, e.seat, e.card ? [e.card] : null, 1),
        stockCount: Math.max(0, s.stockCount - 1),
        stage: 'play',
      };
    case 'discardTaken':
      return { ...addCards(s, e.seat, e.cards, e.cards.length), discard: [], stage: 'play' };
    case 'melded': {
      const t = removeCards(s, e.seat, new Set(e.meld.cards.map((c) => c.id)));
      return { ...t, melds: [...s.melds, clone(e.meld)] };
    }
    case 'extended': {
      const t = removeCards(s, e.seat, new Set(e.added.map((c) => c.id)));
      return { ...t, melds: s.melds.map((m) => (m.id === e.meld.id ? clone(e.meld) : m)) };
    }
    case 'discarded': {
      const t = removeCards(s, e.seat, new Set([e.card.id]));
      return { ...t, discard: [...s.discard, clone(e.card)], turn: (e.seat + 1) % 4, stage: 'draw' };
    }
    case 'mortoTaken': {
      const t = addCards(s, e.seat, e.cards, e.cards ? e.cards.length : HAND);
      const mortoTaken: [boolean, boolean] = [...s.mortoTaken];
      mortoTaken[(e.seat % 2) as 0 | 1] = true;
      return { ...t, mortoPiles: Math.max(0, s.mortoPiles - 1), mortoTaken };
    }
    case 'handEnded':
      return { ...s, scores: [e.scores[0], e.scores[1]], turn: null, phase: 'handOver' };
    case 'matchEnded':
      return { ...s, turn: null, phase: 'matchOver' };
    default:
      return s;
  }
}

/** Display state equivalent to a view (used to (re)build the screen from scratch). */
export function fromView(view: PlayerView): DisplayState {
  return {
    scores: [view.scores[0], view.scores[1]],
    turn: view.turn,
    stage: view.stage,
    hands: [0, 1, 2, 3].map((seat) => (seat === view.seat ? clone(view.hand) : null)),
    handSizes: [...view.handSizes],
    stockCount: view.stockCount,
    discard: clone(view.discard),
    melds: clone(view.melds),
    mortoPiles: view.mortoPiles,
    mortoTaken: [view.mortoTaken[0], view.mortoTaken[1]],
    phase: view.phase,
  };
}

const sortedIds = (cards: readonly Card[]): number[] => cards.map((c) => c.id).sort((a, b) => a - b);
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** True when the screen already shows what `view` describes (so no rebuild is needed). */
export function matchesView(s: DisplayState, view: PlayerView): boolean {
  if (s.scores[0] !== view.scores[0] || s.scores[1] !== view.scores[1]) return false;
  if (s.phase !== view.phase || s.turn !== view.turn || s.stage !== view.stage) return false;
  if (s.stockCount !== view.stockCount || s.mortoPiles !== view.mortoPiles) return false;
  if (s.mortoTaken[0] !== view.mortoTaken[0] || s.mortoTaken[1] !== view.mortoTaken[1]) return false;
  if (!same(s.handSizes, view.handSizes)) return false;
  // Hand order is not significant (the UI sorts it): compare as id sets.
  const mine = s.hands[view.seat];
  if (!mine || !same(sortedIds(mine), sortedIds(view.hand))) return false;
  if (!same(s.discard, view.discard)) return false;
  return same(s.melds, view.melds);
}
