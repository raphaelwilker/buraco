import { describe, expect, it } from 'vitest';
import { applyAction, canTakeDiscard } from '../src/hand';
import { resolveMeld, type Meld } from '../src/meld';
import type { PlayerAction, Team } from '../src/types';
import { validateAction } from '../src/validate';
import { ids, makeHand, parse } from './helpers';

function meld(spec: string, team: Team, id = 1): Meld {
  const r = resolveMeld(parse(spec));
  if (!r) throw new Error(`invalid meld: ${spec}`);
  return { id, team, ...r };
}

describe('takeDiscard', () => {
  it('takes the pile and melds the top with 2 hand cards in one step', () => {
    const s = makeHand({ hands: [parse('7H 8H 4S'), [], [], []], discard: parse('KD 9H') });
    const before = structuredClone(s);
    const { state, events } = applyAction(s, {
      type: 'takeDiscard',
      seat: 0,
      use: { newMeld: ids(parse('7H 8H')) },
    });
    expect(s).toEqual(before); // pure
    expect(state.melds).toHaveLength(1);
    expect(state.melds[0]!.kind).toBe('run');
    expect(ids(state.melds[0]!.cards)).toEqual(ids(parse('7H 8H 9H')));
    expect(ids(state.hands[0]!)).toEqual(ids(parse('4S KD')));
    expect(state.discard).toEqual([]);
    expect(state.stage).toBe('play');
    expect(events).toEqual([
      { type: 'discardTaken', seat: 0, cards: parse('KD 9H') },
      { type: 'melded', seat: 0, meld: state.melds[0] },
    ]);
  });

  it("extends a team meld with the top", () => {
    const s = makeHand({
      hands: [parse('4S'), [], [], []],
      discard: parse('9H'),
      melds: [meld('6H 7H 8H', 0, 5)],
    });
    expect(canTakeDiscard(s, 0)).toBe(true);
    const { state, events } = applyAction(s, { type: 'takeDiscard', seat: 0, use: { extendMeld: 5 } });
    expect(ids(state.melds[0]!.cards)).toEqual(ids(parse('6H 7H 8H 9H')));
    expect(ids(state.hands[0]!)).toEqual(ids(parse('4S')));
    expect(state.discard).toEqual([]);
    expect(state.stage).toBe('play');
    expect(events).toEqual([
      { type: 'discardTaken', seat: 0, cards: parse('9H') },
      { type: 'extended', seat: 0, meld: state.melds[0], added: parse('9H') },
    ]);
  });

  it('refuses a top 2', () => {
    const s = makeHand({ hands: [parse('2H 3H 4S'), [], [], []], discard: parse('2D') });
    expect(canTakeDiscard(s, 0)).toBe(false);
    const r = validateAction(s, 0, { type: 'takeDiscard', seat: 0, use: { newMeld: ids(parse('2H 3H')) } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBeTruthy();
  });

  it('is atomic: an invalid use changes nothing', () => {
    const s = makeHand({ hands: [parse('7H 4S 5C'), [], [], []], discard: parse('KD 9H') });
    const before = structuredClone(s);
    const action: PlayerAction = { type: 'takeDiscard', seat: 0, use: { newMeld: ids(parse('7H 4S')) } };
    expect(validateAction(s, 0, action).ok).toBe(false);
    expect(() => applyAction(s, action)).toThrow(Error);
    expect(s).toEqual(before);
  });

  it('refuses in the play stage', () => {
    const s = makeHand({ stage: 'play', hands: [parse('7H 8H 4S'), [], [], []], discard: parse('9H') });
    expect(
      validateAction(s, 0, { type: 'takeDiscard', seat: 0, use: { newMeld: ids(parse('7H 8H')) } }).ok,
    ).toBe(false);
  });

  it('refuses an empty discard pile', () => {
    const s = makeHand({ hands: [parse('7H 8H 4S'), [], [], []] });
    expect(canTakeDiscard(s, 0)).toBe(false);
    expect(
      validateAction(s, 0, { type: 'takeDiscard', seat: 0, use: { newMeld: ids(parse('7H 8H')) } }).ok,
    ).toBe(false);
  });
});

describe('canTakeDiscard', () => {
  it('is true when 2 hand cards form a meld with the top', () => {
    expect(canTakeDiscard(makeHand({ hands: [parse('8H 7H'), [], [], []], discard: parse('9H') }), 0)).toBe(true);
  });

  it('is false when no pair forms a meld with the top', () => {
    expect(canTakeDiscard(makeHand({ hands: [parse('8H 4S'), [], [], []], discard: parse('9H') }), 0)).toBe(false);
  });

  it("is false when only an opponent's meld would take the top", () => {
    const s = makeHand({ hands: [parse('4S'), [], [], []], discard: parse('9H'), melds: [meld('6H 7H 8H', 1)] });
    expect(canTakeDiscard(s, 0)).toBe(false);
  });
});
