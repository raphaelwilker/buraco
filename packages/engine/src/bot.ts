import { cardPoints, teamOf } from './cards';
import { resolveMeld } from './meld';
import type { Card, HandState, PlayerAction, Rank, Seat } from './types';
import { validateAction } from './validate';

/** Max discard-pile size the bot is willing to take. */
const MAX_PILE = 4;

const POS: Record<Rank, number> = {
  A: 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13,
};
const isWild = (c: Card): boolean => c.rank === '2';

/** First candidate that validateAction accepts, or null. */
function firstLegal(state: HandState, seat: Seat, candidates: Iterable<PlayerAction>): PlayerAction | null {
  for (const a of candidates) if (validateAction(state, seat, a).ok) return a;
  return null;
}

/** Natural (wild-free) meld candidates in the hand: sets of 3+ and runs of 3+ consecutive cards. */
function naturalMelds(hand: readonly Card[]): number[][] {
  const out: number[][] = [];
  const naturals = hand.filter((c) => !isWild(c));
  // Sets: one card per id, same rank.
  const byRank = new Map<Rank, Card[]>();
  for (const c of naturals) byRank.set(c.rank, [...(byRank.get(c.rank) ?? []), c]);
  for (const cards of byRank.values())
    if (cards.length >= 3) {
      out.push(cards.map((c) => c.id));
      if (cards.length > 3) out.push(cards.slice(0, 3).map((c) => c.id));
    }
  // Runs: per suit, one card per position (ace also at 14), maximal consecutive segments.
  const suits = new Set(naturals.map((c) => c.suit));
  for (const suit of suits) {
    const at = new Map<number, Card>();
    for (const c of naturals) if (c.suit === suit && !at.has(POS[c.rank])) at.set(POS[c.rank], c);
    const ace = at.get(1);
    if (ace) at.set(14, ace);
    let seg: Card[] = [];
    const flush = (): void => {
      // An ace may appear at both ends of the same segment only if 1..14 (14 cards); skip repeats.
      const uniq = seg.filter((c, i) => seg.findIndex((x) => x.id === c.id) === i);
      if (uniq.length >= 3) {
        out.push(uniq.map((c) => c.id));
        for (let i = 0; i + 3 <= uniq.length; i++) out.push(uniq.slice(i, i + 3).map((c) => c.id));
      }
      seg = [];
    };
    for (let p = 1; p <= 14; p++) {
      const c = at.get(p);
      if (c) seg.push(c);
      else flush();
    }
    flush();
  }
  return out;
}

/** Two naturals plus one wild that resolve to a meld. */
function wildMelds(hand: readonly Card[]): number[][] {
  const wild = hand.find(isWild);
  if (!wild) return [];
  const naturals = hand.filter((c) => !isWild(c));
  const out: number[][] = [];
  for (let i = 0; i < naturals.length; i++)
    for (let j = i + 1; j < naturals.length; j++) {
      const trio = [naturals[i]!, naturals[j]!, wild];
      if (resolveMeld(trio)) out.push(trio.map((c) => c.id));
    }
  return out;
}

function* drawStage(state: HandState, seat: Seat): Generator<PlayerAction> {
  const hand = state.hands[seat]!;
  const team = teamOf(seat);
  const top = state.discard[state.discard.length - 1];
  const wantPile = top && (state.discard.length <= MAX_PILE || state.stock.length === 0);
  if (wantPile) {
    for (const m of state.melds)
      if (m.team === team) yield { type: 'takeDiscard', seat, use: { extendMeld: m.id } };
    const naturals = hand.filter((c) => !isWild(c));
    for (let i = 0; i < naturals.length; i++)
      for (let j = i + 1; j < naturals.length; j++)
        yield { type: 'takeDiscard', seat, use: { newMeld: [naturals[i]!.id, naturals[j]!.id] } };
  }
  yield { type: 'draw', seat };
  // Stock is empty: any legal use of the discard pile, wilds included.
  for (const m of state.melds)
    if (m.team === team) yield { type: 'takeDiscard', seat, use: { extendMeld: m.id } };
  for (let i = 0; i < hand.length; i++)
    for (let j = i + 1; j < hand.length; j++)
      yield { type: 'takeDiscard', seat, use: { newMeld: [hand[i]!.id, hand[j]!.id] } };
}

function* playMelds(state: HandState, seat: Seat): Generator<PlayerAction> {
  const hand = state.hands[seat]!;
  const team = teamOf(seat);
  const own = state.melds.filter((m) => m.team === team);
  // Extend with naturals first.
  for (const m of own)
    for (const c of hand) if (!isWild(c)) yield { type: 'extend', seat, meldId: m.id, cardIds: [c.id] };
  for (const ids of naturalMelds(hand)) yield { type: 'meld', seat, cardIds: ids };
  // A wild only when it completes a canastra, or to open a meld from a big hand.
  for (const m of own)
    if (m.cards.length === 6 && m.wildId === null)
      for (const c of hand) if (isWild(c)) yield { type: 'extend', seat, meldId: m.id, cardIds: [c.id] };
  if (hand.length >= 8) for (const ids of wildMelds(hand)) yield { type: 'meld', seat, cardIds: ids };
}

/** Lower = better to throw away. */
function keepValue(card: Card, hand: readonly Card[]): number {
  if (isWild(card)) return 1000;
  let v = cardPoints(card);
  for (const o of hand) {
    if (o.id === card.id || isWild(o)) continue;
    if (o.rank === card.rank) v += 50;
    else if (o.suit === card.suit && Math.abs(POS[o.rank] - POS[card.rank]) <= 2) v += 30;
  }
  return v;
}

function* discards(state: HandState, seat: Seat, rng: () => number): Generator<PlayerAction> {
  const hand = state.hands[seat]!;
  const ranked = hand
    .map((c) => ({ c, v: keepValue(c, hand), t: rng() }))
    .sort((a, b) => a.v - b.v || a.t - b.t);
  for (const { c } of ranked) yield { type: 'discard', seat, cardId: c.id };
}

/**
 * Heuristic bot. When it is `seat`'s turn, always returns an action validateAction accepts
 * (if any exists). Reads only the seat's own hand plus public data (melds, discard, stock size).
 */
export function chooseAction(state: HandState, seat: Seat, rng: () => number): PlayerAction {
  const pick =
    state.stage === 'draw'
      ? firstLegal(state, seat, drawStage(state, seat))
      : (firstLegal(state, seat, playMelds(state, seat)) ?? firstLegal(state, seat, discards(state, seat, rng)));
  // No legal action at all would be a rules deadlock; return a draw so the caller sees it refused.
  return pick ?? { type: 'draw', seat };
}
