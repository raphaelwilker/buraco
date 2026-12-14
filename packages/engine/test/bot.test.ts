import { describe, expect, it } from 'vitest';
import { chooseAction } from '../src/bot';
import { applyAction, dealHand } from '../src/hand';
import { resolveMeld } from '../src/meld';
import { mulberry32 } from '../src/rng';
import { seededShuffler } from '../src/shuffler';
import type { HandState, Seat } from '../src/types';
import { validateAction } from '../src/validate';
import { ids, makeHand, parse } from './helpers';

/** Plays bots from a fresh deal for `steps` actions (or until the hand ends). */
function advance(seed: number, steps: number): HandState {
  const rng = mulberry32(seed);
  let s = dealHand(3, seededShuffler(seed));
  for (let i = 0; i < steps && !s.result; i++) s = applyAction(s, chooseAction(s, s.turn, rng)).state;
  return s;
}

describe('chooseAction', () => {
  it('returns a valid action in both stages for 50 seeds', () => {
    let draws = 0;
    let plays = 0;
    for (let seed = 1; seed <= 50; seed++) {
      const rng = mulberry32(seed * 7);
      for (const steps of [0, 1, 2, 7, 20 + (seed % 13), 60 + seed]) {
        const s = advance(seed, steps);
        if (s.result) continue;
        if (s.stage === 'draw') draws++;
        else plays++;
        const a = chooseAction(s, s.turn, rng);
        expect(a.seat).toBe(s.turn);
        expect(validateAction(s, s.turn, a)).toEqual({ ok: true });
      }
    }
    expect(draws).toBeGreaterThan(20);
    expect(plays).toBeGreaterThan(20);
  });

  it('takes a small discard pile when the top is usable', () => {
    const s = makeHand({
      stock: parse('KD'),
      discard: parse('3C 7H'),
      hands: [parse('7S 7D 9C 10S'), [], [], []],
    });
    const a = chooseAction(s, 0, mulberry32(1));
    expect(a.type).toBe('takeDiscard');
    expect(validateAction(s, 0, a).ok).toBe(true);
  });

  it('draws instead of taking a big discard pile', () => {
    const s = makeHand({
      stock: parse('KD'),
      discard: parse('3C 4C 5C 6C 9D 7H'),
      hands: [parse('7S 7D 9C 10S'), [], [], []],
    });
    expect(chooseAction(s, 0, mulberry32(1)).type).toBe('draw');
  });

  it('takes the pile even when big if the stock is empty', () => {
    const s = makeHand({
      stock: [],
      discard: parse('3C 4C 5C 6C 9D 7H'),
      hands: [parse('7S 7D 9C 10S'), [], [], []],
    });
    expect(chooseAction(s, 0, mulberry32(1)).type).toBe('takeDiscard');
  });

  it('melds an obvious set, then extends a team meld', () => {
    const s = makeHand({
      stage: 'play',
      hands: [parse('9C 9D 9S KH 4D'), [], [], []],
    });
    const a = chooseAction(s, 0, mulberry32(1));
    expect(a).toEqual({ type: 'meld', seat: 0, cardIds: ids(parse('9C 9D 9S')) });

    const meld = { id: 1, team: 0 as const, ...resolveMeld(parse('5H 6H 7H'))! };
    const t = makeHand({ stage: 'play', melds: [meld], hands: [parse('8H KC 4D'), [], [], []] });
    expect(chooseAction(t, 0, mulberry32(1))).toEqual({
      type: 'extend', seat: 0, meldId: 1, cardIds: ids(parse('8H')),
    });
  });

  it('does not meld down to one card after the morto without a canastra', () => {
    const s = makeHand({
      stage: 'play',
      mortoTaken: [true, false],
      hands: [parse('9C 9D 9S KH'), [], [], []],
    });
    const a = chooseAction(s, 0, mulberry32(1));
    expect(a.type).toBe('discard');
    expect(validateAction(s, 0, a).ok).toBe(true);
  });

  it('discards the lowest card that does not pair with the hand, and never a 2', () => {
    const s = makeHand({
      stage: 'play',
      hands: [parse('2C KD KS 4H 9C'), [], [], []],
    });
    // 4H: 5 points, unpaired; 9C: 10 points; Ks pair; 2 is wild.
    expect(chooseAction(s, 0, mulberry32(1))).toEqual({ type: 'discard', seat: 0, cardId: parse('4H')[0]!.id });
  });

  it('bates when the team has a canastra and the morto is taken', () => {
    const canastra = { id: 1, team: 0 as const, ...resolveMeld(parse('3H 4H 5H 6H 7H 8H 9H'))! };
    const s = makeHand({
      stage: 'play',
      mortoTaken: [true, false],
      melds: [canastra],
      hands: [parse('KC'), [], [], []],
    });
    const a = chooseAction(s, 0 as Seat, mulberry32(1));
    expect(a).toEqual({ type: 'discard', seat: 0, cardId: parse('KC')[0]!.id });
    expect(applyAction(s, a).state.result?.reason).toBe('bater');
  });
});
