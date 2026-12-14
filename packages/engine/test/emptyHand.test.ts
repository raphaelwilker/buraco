import { describe, expect, it } from 'vitest';
import { applyAction, canTakeDiscard } from '../src/hand';
import { resolveMeld, type Meld } from '../src/meld';
import type { HandState, PlayerAction, Team } from '../src/types';
import { canEmptyHand, validateAction } from '../src/validate';
import { ids, makeHand, parse } from './helpers';

function meld(spec: string, team: Team, id = 1): Meld {
  const r = resolveMeld(parse(spec));
  if (!r) throw new Error(`invalid meld: ${spec}`);
  return { id, team, ...r };
}

const MORTO_A = parse("AS 3S 4S 5S 6S 7S 8S 9S 10S JS QS");
const MORTO_B = parse("AS' 3S' 4S' 5S' 6S' 7S' 8S' 9S' 10S' JS' QS'");
const STOCK = parse('KD QD JD');
const CANASTRA = 'AH 2H 3H 4H 5H 6H 7H';

function hand(partial: Partial<HandState>): HandState {
  return makeHand({ stage: 'play', stock: STOCK, mortos: [MORTO_A, MORTO_B], ...partial });
}

const ok = (s: HandState, a: PlayerAction) => validateAction(s, a.seat, a).ok;

describe('canEmptyHand', () => {
  it('is true without the morto taken or with a canastra', () => {
    const s = hand({ mortoTaken: [true, false] });
    expect(canEmptyHand(s, 1, [])).toBe(true);
    expect(canEmptyHand(s, 0, [])).toBe(false);
    expect(canEmptyHand(s, 0, [meld(CANASTRA, 0)])).toBe(true);
    expect(canEmptyHand(s, 0, [meld(CANASTRA, 1)])).toBe(false);
  });
});

describe('emptying the hand', () => {
  it('(a) discarding the last card takes the morto and passes the turn', () => {
    const s = hand({ hands: [parse('4C'), parse('9D'), [], []] });
    const { state, events } = applyAction(s, { type: 'discard', seat: 0, cardId: parse('4C')[0]!.id });
    expect(state.mortoTaken).toEqual([true, false]);
    expect(state.mortos).toHaveLength(1);
    expect(ids(state.mortos[0]!)).toEqual(ids(MORTO_B));
    expect(state.turn).toBe(1);
    expect(state.stage).toBe('draw');
    expect(state.hands[0]).toHaveLength(11);
    expect(ids(state.hands[0]!)).toEqual(ids(MORTO_A));
    expect(state.result).toBeNull();
    expect(events).toEqual([
      { type: 'discarded', seat: 0, card: parse('4C')[0] },
      { type: 'mortoTaken', seat: 0, cards: MORTO_A },
    ]);
  });

  it('(b) refuses discarding the last card with the morto taken and no canastra', () => {
    const s = hand({ hands: [parse('4C'), [], [], []], mortoTaken: [true, false] });
    const r = validateAction(s, 0, { type: 'discard', seat: 0, cardId: parse('4C')[0]!.id });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBeTruthy();
  });

  it('(c) discarding the last card with the morto taken and a canastra is bater', () => {
    const s = hand({
      hands: [parse('4C'), parse('9D'), [], []],
      mortoTaken: [true, false],
      melds: [meld(CANASTRA, 0, 1)],
    });
    const { state, events } = applyAction(s, { type: 'discard', seat: 0, cardId: parse('4C')[0]!.id });
    expect(state.result).not.toBeNull();
    expect(state.result!.reason).toBe('bater');
    expect(state.result!.seat).toBe(0);
    expect(state.result!.scores[0].bater).toBe(100);
    expect(state.result!.scores[1].bater).toBe(0);
    const ended = events[events.length - 1]!;
    expect(ended).toEqual({
      type: 'handEnded',
      result: state.result,
      scores: [state.result!.scores[0].total, state.result!.scores[1].total],
    });
    expect(validateAction(state, 1, { type: 'draw', seat: 1 }).ok).toBe(false);
  });

  it('(d) melding the whole hand with the morto free takes it and keeps playing', () => {
    const s = hand({ hands: [parse('5H 6H 7H'), [], [], []] });
    const { state, events } = applyAction(s, { type: 'meld', seat: 0, cardIds: ids(parse('5H 6H 7H')) });
    expect(state.mortoTaken[0]).toBe(true);
    expect(state.turn).toBe(0);
    expect(state.stage).toBe('play');
    expect(state.hands[0]).toHaveLength(11);
    expect(state.result).toBeNull();
    expect(events.map((e) => e.type)).toEqual(['melded', 'mortoTaken']);
  });

  it('(e) melding the whole hand with the morto taken and a canastra bates without discarding', () => {
    const s = hand({
      hands: [parse('5H 6H 7H'), [], [], []],
      mortoTaken: [true, false],
      melds: [meld('AC 2C 3C 4C 5C 6C 7C', 0, 1)],
    });
    const { state, events } = applyAction(s, { type: 'meld', seat: 0, cardIds: ids(parse('5H 6H 7H')) });
    expect(state.result?.reason).toBe('bater');
    expect(state.result?.seat).toBe(0);
    expect(state.result?.scores[0].bater).toBe(100);
    expect(events.map((e) => e.type)).toEqual(['melded', 'handEnded']);
  });

  it('(f) refuses melds that leave 0 or 1 card with the morto taken and no canastra', () => {
    const s = hand({ hands: [parse('5H 6H 7H'), [], [], []], mortoTaken: [true, false] });
    expect(ok(s, { type: 'meld', seat: 0, cardIds: ids(parse('5H 6H 7H')) })).toBe(false);
    expect(ok(s, { type: 'meld', seat: 0, cardIds: ids(parse('5H 6H')) })).toBe(false);
    const t = hand({ hands: [parse('5H 6H 7H 9S'), [], [], []], mortoTaken: [true, false] });
    expect(ok(t, { type: 'meld', seat: 0, cardIds: ids(parse('5H 6H 7H')) })).toBe(false);
  });

  it('(g) takeDiscard that empties the hand: refused with morto taken, accepted with morto free', () => {
    const base = { hands: [parse('4H 5H'), [], [], []], discard: parse('6H'), stage: 'draw' as const };
    const action: PlayerAction = { type: 'takeDiscard', seat: 0, use: { newMeld: ids(parse('4H 5H')) } };
    const taken = hand({ ...base, mortoTaken: [true, false] });
    expect(ok(taken, action)).toBe(false);
    const free = hand(base);
    expect(ok(free, action)).toBe(true);
    const { state, events } = applyAction(free, action);
    expect(state.mortoTaken[0]).toBe(true);
    expect(state.stage).toBe('play');
    expect(state.turn).toBe(0);
    expect(ids(state.hands[0]!)).toEqual(ids(MORTO_A));
    expect(events.map((e) => e.type)).toEqual(['discardTaken', 'melded', 'mortoTaken']);
  });

  it('a 2-card hand takes a 1-card lixo and melds all 3 only when it can empty the hand', () => {
    const base = { hands: [parse('8D 9D'), [], [], []], discard: parse('10D'), stage: 'draw' as const };
    const action: PlayerAction = { type: 'takeDiscard', seat: 0, use: { newMeld: ids(parse('8D 9D')) } };
    const taken = hand({ ...base, mortoTaken: [true, false] });
    expect(ok(taken, action)).toBe(false);
    expect(canTakeDiscard(taken, 0)).toBe(false);
    const free = hand(base);
    expect(canTakeDiscard(free, 0)).toBe(true);
    const { state } = applyAction(free, action);
    expect(state.mortoTaken[0]).toBe(true);
    expect(state.stage).toBe('play');
    expect(state.hands[0]).toHaveLength(11);
    expect(state.melds).toHaveLength(1);
  });

  it('takeDiscard emptying the hand with morto taken and a canastra bates', () => {
    const s = hand({
      hands: [parse('8D 9D'), [], [], []],
      discard: parse('10D'),
      stage: 'draw',
      mortoTaken: [true, false],
      melds: [meld(CANASTRA, 0, 1)],
    });
    const { state } = applyAction(s, { type: 'takeDiscard', seat: 0, use: { newMeld: ids(parse('8D 9D')) } });
    expect(state.result?.reason).toBe('bater');
  });

  it('a meld that itself completes the canastra allows emptying the hand', () => {
    const s = hand({
      hands: [parse('6H 7H'), [], [], []],
      mortoTaken: [true, false],
      melds: [meld('AH 2H 3H 4H 5H', 0, 1)],
    });
    const { state } = applyAction(s, { type: 'extend', seat: 0, meldId: 1, cardIds: ids(parse('6H 7H')) });
    expect(state.result?.reason).toBe('bater');
  });

  it('(h) refuses an extend that empties the hand with morto taken and no canastra', () => {
    const s = hand({
      hands: [parse('9H'), [], [], []],
      mortoTaken: [true, false],
      melds: [meld('6H 7H 8H', 0, 1)],
    });
    expect(ok(s, { type: 'extend', seat: 0, meldId: 1, cardIds: ids(parse('9H')) })).toBe(false);
  });

  it('discarding from 2 cards to 1 is always allowed', () => {
    const s = hand({ hands: [parse('4C 9S'), [], [], []], mortoTaken: [true, false] });
    expect(ok(s, { type: 'discard', seat: 0, cardId: parse('4C')[0]!.id })).toBe(true);
  });
});

describe('canTakeDiscard respects the emptying rule', () => {
  it('false when the only use would empty the hand with morto taken and no canastra', () => {
    const s = hand({ hands: [parse('8H 7H'), [], [], []], discard: parse('9H'), stage: 'draw', mortoTaken: [true, false] });
    expect(canTakeDiscard(s, 0)).toBe(false);
    const t = hand({ hands: [parse('8H 7H'), [], [], []], discard: parse('9H'), stage: 'draw' });
    expect(canTakeDiscard(t, 0)).toBe(true);
  });
});

describe('validateAction', () => {
  it('refuses unknown action types with a reason', () => {
    const s = hand({ hands: [parse('4C'), [], [], []] });
    const r = validateAction(s, 0, { type: 'bogus', seat: 0 } as unknown as PlayerAction);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBeTruthy();
  });
});
