import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/hand';
import { scoreHand } from '../src/scoring';
import { validateAction } from '../src/validate';
import { ids, makeHand, parse } from './helpers';

const KC = parse('KC')[0]!;

describe('hand end by empty stock', () => {
  it('ends with stockOut when the next seat can neither draw nor take the discard', () => {
    const s = makeHand({ stage: 'play', stock: [], hands: [parse('5C KC 9S'), parse('4S 9D'), [], []] });
    const { state, events } = applyAction(s, { type: 'discard', seat: 0, cardId: KC.id });
    expect(state.result).not.toBeNull();
    expect(state.result!.reason).toBe('stockOut');
    expect(state.result!.seat).toBeNull();
    expect(state.result!.scores[0].bater).toBe(0);
    expect(state.result!.scores[1].bater).toBe(0);
    expect(state.result!.scores).toEqual(scoreHand(state.melds, state.hands, state.mortoTaken, null));
    expect(events).toEqual([
      { type: 'discarded', seat: 0, card: KC },
      {
        type: 'handEnded',
        result: state.result,
        scores: [state.result!.scores[0].total, state.result!.scores[1].total],
      },
    ]);
  });

  it('a discard that takes the morto still ends the hand when the stock is empty and the next seat cannot use the lixo', () => {
    const C4 = parse('4C')[0]!;
    const mortoA = parse('AS 3S 4S 5S 6S 7S 8S 9S 10S JS QS');
    const mortoB = parse("AS' 3S' 4S' 5S' 6S' 7S' 8S' 9S' 10S' JS' QS'");
    const s = makeHand({ stage: 'play', stock: [], mortos: [mortoA, mortoB], hands: [[C4], parse('9D 5S'), [], []] });
    const { state, events } = applyAction(s, { type: 'discard', seat: 0, cardId: C4.id });
    expect(events.map((e) => e.type)).toEqual(['discarded', 'mortoTaken', 'handEnded']);
    expect(state.mortoTaken).toEqual([true, false]);
    expect(ids(state.hands[0]!)).toEqual(ids(mortoA));
    expect(state.result!.reason).toBe('stockOut');
    expect(state.result!.seat).toBeNull();
    expect(state.result!.scores[0].morto).toBe(0);
    expect(state.result!.scores[1].morto).toBe(-100);
    expect(state.result!.scores[0].bater).toBe(0);
  });

  it('continues when the next seat can use the discard top', () => {
    const s = makeHand({ stage: 'play', stock: [], hands: [parse('5C KC 9S'), parse('QC JC 4S'), [], []] });
    const { state } = applyAction(s, { type: 'discard', seat: 0, cardId: KC.id });
    expect(state.result).toBeNull();
    expect(state.turn).toBe(1);
    expect(validateAction(state, 1, { type: 'draw', seat: 1 }).ok).toBe(false);
    expect(
      validateAction(state, 1, { type: 'takeDiscard', seat: 1, use: { newMeld: ids(parse('QC JC')) } }).ok,
    ).toBe(true);
  });

  it('drawing the last stock card is a normal turn', () => {
    const s = makeHand({ stock: parse('3D'), hands: [parse('5C 9S'), [], [], []] });
    const { state } = applyAction(s, { type: 'draw', seat: 0 });
    expect(state.stock).toHaveLength(0);
    expect(state.turn).toBe(0);
    expect(state.stage).toBe('play');
    expect(state.result).toBeNull();
  });
});
