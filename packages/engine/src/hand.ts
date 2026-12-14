import { createDeck, teamOf } from './cards';
import { resolveMeld, type Meld } from './meld';
import { scoreHand } from './scoring';
import type { Card, GameEvent, HandResult, HandState, PlayerAction, Seat, Shuffler } from './types';
import { checkTakeDiscard, pickById, resolveTopUse, validateAction } from './validate';

const HAND = 11;
const MORTO = 11;

/** Deals a new hand: 4x11 cards, 2 mortos of 11, stock 38, empty discard. */
export function dealHand(dealer: Seat, shuffler: Shuffler): HandState {
  const deck = shuffler(createDeck());
  const take = (n: number): Card[] => deck.splice(0, n);
  const hands = [take(HAND), take(HAND), take(HAND), take(HAND)];
  const mortos = [take(MORTO), take(MORTO)];
  return {
    dealer,
    turn: ((dealer + 1) % 4) as Seat,
    stage: 'draw',
    hands,
    stock: deck,
    discard: [],
    mortos,
    mortoTaken: [false, false],
    melds: [],
    nextMeldId: 1,
    result: null,
  };
}

/**
 * True if a legal takeDiscard exists for `seat` (top not a 2, usable on a team meld or with
 * 2 hand cards, and respecting the emptying-hand rule). Ignores turn and stage.
 */
export function canTakeDiscard(state: HandState, seat: Seat): boolean {
  const top = state.discard[state.discard.length - 1];
  if (!top || top.rank === '2') return false;
  const team = teamOf(seat);
  for (const m of state.melds)
    if (m.team === team && checkTakeDiscard(state, seat, { extendMeld: m.id }).ok) return true;
  const hand = state.hands[seat]!;
  for (let i = 0; i < hand.length; i++)
    for (let j = i + 1; j < hand.length; j++)
      if (checkTakeDiscard(state, seat, { newMeld: [hand[i]!.id, hand[j]!.id] }).ok) return true;
  return false;
}

const without = (hand: readonly Card[], gone: readonly Card[]): Card[] =>
  hand.filter((c) => !gone.some((g) => g.id === c.id));

/** Applies a valid action, returning a new state; throws Error on an invalid one. Pure. */
export function applyAction(state: HandState, action: PlayerAction): { state: HandState; events: GameEvent[] } {
  const v = validateAction(state, action.seat, action);
  if (!v.ok) throw new Error(v.reason);
  const s: HandState = structuredClone(state);
  const seat = action.seat;
  const events: GameEvent[] = [];

  const addMeld = (resolved: Omit<Meld, 'id' | 'team'>): Meld => {
    const meld: Meld = { id: s.nextMeldId++, team: teamOf(seat), ...resolved };
    s.melds.push(meld);
    return meld;
  };
  const replaceMeld = (id: number, resolved: Omit<Meld, 'id' | 'team'>): Meld => {
    const i = s.melds.findIndex((m) => m.id === id);
    const meld: Meld = { ...s.melds[i]!, ...resolved };
    s.melds[i] = meld;
    return meld;
  };

  switch (action.type) {
    case 'draw': {
      const card = s.stock.pop()!;
      s.hands[seat]!.push(card);
      s.stage = 'play';
      events.push({ type: 'drew', seat, card });
      break;
    }
    case 'takeDiscard': {
      // Validated as a whole above, so nothing below can fail halfway.
      const r = resolveTopUse(s, seat, action.use);
      if ('reason' in r) throw new Error(r.reason);
      const pile = s.discard;
      const top = pile[pile.length - 1]!;
      s.discard = [];
      s.hands[seat] = [...without(s.hands[seat]!, r.handCards), ...pile.slice(0, -1)];
      s.stage = 'play';
      events.push({ type: 'discardTaken', seat, cards: pile });
      if ('newMeld' in action.use) events.push({ type: 'melded', seat, meld: addMeld(r.meld) });
      else
        events.push({ type: 'extended', seat, meld: replaceMeld(action.use.extendMeld, r.meld), added: [top] });
      break;
    }
    case 'meld': {
      const cards = pickById(s.hands[seat]!, action.cardIds)!;
      s.hands[seat] = without(s.hands[seat]!, cards);
      const resolved = resolveMeld(cards)!;
      events.push({ type: 'melded', seat, meld: addMeld(resolved) });
      break;
    }
    case 'extend': {
      const cards = pickById(s.hands[seat]!, action.cardIds)!;
      const target = s.melds.find((m) => m.id === action.meldId)!;
      s.hands[seat] = without(s.hands[seat]!, cards);
      const meld = replaceMeld(target.id, resolveMeld([...target.cards, ...cards])!);
      events.push({ type: 'extended', seat, meld, added: cards });
      break;
    }
    case 'discard': {
      const card = s.hands[seat]!.find((c) => c.id === action.cardId)!;
      s.hands[seat] = without(s.hands[seat]!, [card]);
      s.discard.push(card);
      s.turn = ((seat + 1) % 4) as Seat;
      s.stage = 'draw';
      events.push({ type: 'discarded', seat, card });
      break;
    }
  }

  const team = teamOf(seat);
  const end = (reason: HandResult['reason'], by: Seat | null): void => {
    const scores = scoreHand(s.melds, s.hands, s.mortoTaken, by === null ? null : teamOf(by));
    s.result = { reason, seat: by, scores };
    events.push({ type: 'handEnded', result: s.result, scores: [scores[0].total, scores[1].total] });
  };
  if (s.hands[seat]!.length === 0) {
    // Validation guarantees the team can empty the hand: take the morto, or bater.
    if (!s.mortoTaken[team]) {
      const morto = s.mortos.shift()!;
      s.mortoTaken[team] = true;
      s.hands[seat] = morto;
      events.push({ type: 'mortoTaken', seat, cards: morto });
    } else {
      end('bater', seat);
      return { state: s, events };
    }
  }
  if (action.type === 'discard' && s.stock.length === 0 && !canTakeDiscard(s, s.turn)) end('stockOut', null);
  return { state: s, events };
}
