import { describe, expect, it } from 'vitest';
import { applyAction, dealHand } from '../src/hand';
import { resolveMeld, type Meld } from '../src/meld';
import { seededShuffler } from '../src/shuffler';
import type { Team } from '../src/types';
import { validateAction } from '../src/validate';
import { ids, makeHand, parse } from './helpers';

function meld(spec: string, team: Team, id = 1): Meld {
  const r = resolveMeld(parse(spec));
  if (!r) throw new Error(`invalid meld: ${spec}`);
  return { id, team, ...r };
}

describe('dealHand', () => {
  it('deals 4x11, 2 mortos of 11, stock 38, empty discard, seat after dealer starts', () => {
    const s = dealHand(3, seededShuffler(1));
    expect(s.hands.map((h) => h.length)).toEqual([11, 11, 11, 11]);
    expect(s.mortos.map((m) => m.length)).toEqual([11, 11]);
    expect(s.stock).toHaveLength(38);
    expect(s.discard).toEqual([]);
    expect(s.turn).toBe(0);
    expect(s.dealer).toBe(3);
    expect(s.stage).toBe('draw');
    expect(s.melds).toEqual([]);
    expect(s.mortoTaken).toEqual([false, false]);
    expect(s.result).toBeNull();
    const all = [...s.hands.flat(), ...s.mortos.flat(), ...s.stock].map((c) => c.id);
    expect(new Set(all).size).toBe(104);
  });
});

describe('draw', () => {
  const base = () => makeHand({ hands: [parse('4S'), parse('5S'), [], []], stock: parse('KH QH') });

  it('refuses out of turn or out of stage', () => {
    const r1 = validateAction(base(), 1, { type: 'draw', seat: 1 });
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.reason).toBeTruthy();
    const r2 = validateAction({ ...base(), stage: 'play' }, 0, { type: 'draw', seat: 0 });
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.reason).toBeTruthy();
    expect(() => applyAction(base(), { type: 'draw', seat: 1 })).toThrow(Error);
  });

  it('refuses with an empty stock', () => {
    expect(validateAction({ ...base(), stock: [] }, 0, { type: 'draw', seat: 0 }).ok).toBe(false);
  });

  it('moves the stock top to the hand and enters play', () => {
    const before = base();
    const snapshot = structuredClone(before);
    const { state, events } = applyAction(before, { type: 'draw', seat: 0 });
    expect(ids(state.hands[0]!)).toEqual(ids(parse('4S QH')));
    expect(ids(state.stock)).toEqual(ids(parse('KH')));
    expect(state.stage).toBe('play');
    expect(events).toEqual([{ type: 'drew', seat: 0, card: parse('QH')[0] }]);
    expect(before).toEqual(snapshot); // pure
  });
});

describe('discard', () => {
  it('removes only the chosen copy of a duplicated card and passes the turn', () => {
    const hand = parse("7H 7H' 4S");
    const s = makeHand({ stage: 'play', stock: parse('KD'), hands: [hand, [], [], []] });
    const { state, events } = applyAction(s, { type: 'discard', seat: 0, cardId: hand[0]!.id });
    expect(ids(state.hands[0]!)).toEqual(ids(parse("7H' 4S")));
    expect(ids(state.discard)).toEqual([hand[0]!.id]);
    expect(state.turn).toBe(1);
    expect(state.stage).toBe('draw');
    expect(events).toEqual([{ type: 'discarded', seat: 0, card: hand[0] }]);
  });

  it('refuses in the draw stage and a card not in hand', () => {
    const s = makeHand({ hands: [parse('7H 4S'), [], [], []] });
    expect(validateAction(s, 0, { type: 'discard', seat: 0, cardId: parse('7H')[0]!.id }).ok).toBe(false);
    const p = { ...s, stage: 'play' as const };
    expect(validateAction(p, 0, { type: 'discard', seat: 0, cardId: parse("7H'")[0]!.id }).ok).toBe(false);
  });
});

describe('meld', () => {
  const hand = parse('7H 8H 9H 4S');
  const s = () => makeHand({ stage: 'play', hands: [hand, [], [], []] });

  it('creates a meld for the team and removes the cards', () => {
    const { state, events } = applyAction(s(), { type: 'meld', seat: 0, cardIds: ids(parse('9H 7H 8H')) });
    expect(ids(state.hands[0]!)).toEqual(ids(parse('4S')));
    expect(state.melds).toHaveLength(1);
    const m = state.melds[0]!;
    expect(m).toMatchObject({ id: 1, team: 0, kind: 'run' });
    expect(ids(m.cards)).toEqual(ids(parse('7H 8H 9H')));
    expect(state.nextMeldId).toBe(2);
    expect(events).toEqual([{ type: 'melded', seat: 0, meld: m }]);
  });

  it.each([
    ['a card not in hand', ids(parse("7H' 8H 9H"))],
    ['repeated ids', ids(parse('7H 7H 8H 9H'))],
    ['an invalid meld', ids(parse('7H 8H 4S'))],
    ['fewer than 3 cards', ids(parse('7H 8H'))],
  ])('refuses %s and leaves the state unchanged', (_label, cardIds) => {
    const before = s();
    const snapshot = structuredClone(before);
    const r = validateAction(before, 0, { type: 'meld', seat: 0, cardIds });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBeTruthy();
    expect(() => applyAction(before, { type: 'meld', seat: 0, cardIds })).toThrow(Error);
    expect(before).toEqual(snapshot);
  });
});

describe('extend', () => {
  const s = () =>
    makeHand({
      stage: 'play',
      hands: [parse('10H 4S'), [], [], []],
      melds: [meld('7H 8H 9H', 0, 1), meld('7S 8S 9S', 1, 2)],
    });

  it("refuses an opponent's meld", () => {
    const r = validateAction(s(), 0, { type: 'extend', seat: 0, meldId: 2, cardIds: ids(parse('10H')) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBeTruthy();
  });

  it("accepts the partner's meld", () => {
    const st = { ...s(), turn: 2 as const, hands: [[], [], parse('10H 4S'), []] };
    const { state, events } = applyAction(st, { type: 'extend', seat: 2, meldId: 1, cardIds: ids(parse('10H')) });
    expect(ids(state.hands[2]!)).toEqual(ids(parse('4S')));
    const m = state.melds.find((x) => x.id === 1)!;
    expect(ids(m.cards)).toEqual(ids(parse('7H 8H 9H 10H')));
    expect(events).toEqual([{ type: 'extended', seat: 2, meld: m, added: parse('10H') }]);
  });

  it('refuses an invalid extension', () => {
    const before = s();
    const snapshot = structuredClone(before);
    const action = { type: 'extend', seat: 0, meldId: 1, cardIds: ids(parse('4S')) } as const;
    expect(validateAction(before, 0, action).ok).toBe(false);
    expect(() => applyAction(before, action)).toThrow(Error);
    expect(before).toEqual(snapshot);
  });
});

describe('emptying the hand without morto or canastra', () => {
  it('refuses melding the whole hand and discarding the last card', () => {
    const s = makeHand({ stage: 'play', mortoTaken: [true, true], hands: [parse('7H 8H 9H'), parse('4S'), [], []] });
    expect(validateAction(s, 0, { type: 'meld', seat: 0, cardIds: ids(parse('7H 8H 9H')) }).ok).toBe(false);
    const t = makeHand({ stage: 'play', turn: 1, mortoTaken: [true, true], hands: [[], parse('4S'), [], []] });
    expect(validateAction(t, 1, { type: 'discard', seat: 1, cardId: parse('4S')[0]!.id }).ok).toBe(false);
  });
});
