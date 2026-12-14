import { describe, expect, it } from 'vitest';
import { dealHand } from '../src/hand';
import { resolveMeld } from '../src/meld';
import { seededShuffler } from '../src/shuffler';
import type { Card, Shuffler } from '../src/types';
import { IllegalActionError, createMatch, isLegal, reduce, type MatchState } from '../src/match';
import { scoreHand } from '../src/scoring';
import { makeHand, parse } from './helpers';

const KC = parse('KC')[0]!;

/** A match whose hand ends (stockOut) on seat 0's discard; returns the hand totals. */
function nearEnd(initialScores: [number, number], target = 3000, shuffler?: Shuffler) {
  const base = createMatch({ seed: 1, target, initialScores, shuffler }).state;
  const meld = { id: 1, team: 0 as const, ...resolveMeld(parse('5H 6H 7H'))! };
  const hand = makeHand({
    stage: 'play',
    stock: [],
    melds: [meld],
    hands: [parse('5C KC 9S'), parse('4S 9D'), [], []],
  });
  const sc = scoreHand(hand.melds, [parse('5C 9S'), parse('4S 9D'), [], []], hand.mortoTaken, null);
  const state: MatchState = { ...base, hand };
  return { state, t: [sc[0].total, sc[1].total] as [number, number] };
}
const discard = { type: 'discard', seat: 0, cardId: KC.id } as const;

describe('createMatch', () => {
  it('starts hand 1 with dealer 3 and seat 0 to act', () => {
    const { state, events } = createMatch({ seed: 7 });
    expect(state.phase).toBe('inHand');
    expect(state.handNumber).toBe(1);
    expect(state.dealer).toBe(3);
    expect(state.hand.turn).toBe(0);
    expect(state.target).toBe(3000);
    expect(state.winner).toBeNull();
    const ev = events[0]!;
    expect(ev.type).toBe('handStarted');
    if (ev.type !== 'handStarted') throw new Error();
    expect(ev.hands[0]).toEqual(state.hand.hands[0]);
    expect(ev.hands.slice(1)).toEqual([null, null, null]);
    expect(ev.scores).toEqual([0, 0]);
  });
  it('is deterministic per seed', () => {
    expect(createMatch({ seed: 7 }).state.hand).toEqual(createMatch({ seed: 7 }).state.hand);
    expect(createMatch({ seed: 8 }).state.hand).not.toEqual(createMatch({ seed: 7 }).state.hand);
  });
});

describe('reduce', () => {
  it('adds hand totals to match scores and goes to handOver', () => {
    const { state, t } = nearEnd([100, 200]);
    const r = reduce(state, discard);
    expect(r.state.phase).toBe('handOver');
    expect(r.state.scores).toEqual([100 + t[0], 200 + t[1]]);
    const ended = r.events.find((e) => e.type === 'handEnded');
    expect(ended && ended.type === 'handEnded' && ended.scores).toEqual(r.state.scores);
  });
  it('nextHand rotates dealer and starts hand 2', () => {
    const { state } = nearEnd([0, 0]);
    const over = reduce(state, discard).state;
    const r = reduce(over, { type: 'nextHand' });
    expect(r.state.phase).toBe('inHand');
    expect(r.state.dealer).toBe(0);
    expect(r.state.hand.turn).toBe(1);
    expect(r.state.handNumber).toBe(2);
    expect(r.state.scores).toEqual(over.scores);
    expect(r.events[0]!.type).toBe('handStarted');
  });
  it('nextHand deals with the injected shuffler', () => {
    const calls: number[] = [];
    const reversed = (deck: readonly Card[]): Card[] => {
      calls.push(deck.length);
      return [...deck].reverse();
    };
    const { state } = nearEnd([0, 0], 3000, reversed);
    const over = reduce(state, discard).state;
    const r = reduce(over, { type: 'nextHand' });
    expect(calls).toEqual([104, 104]); // hand 1 (createMatch) and hand 2
    expect(r.state.hand).toEqual(dealHand(0, reversed));
  });
  it('nextHand without an injected shuffler stays seeded and deterministic', () => {
    const hand2 = () => reduce(reduce(nearEnd([0, 0]).state, discard).state, { type: 'nextHand' }).state.hand;
    expect(hand2()).toEqual(hand2());
    expect(hand2()).toEqual(dealHand(0, seededShuffler(1 + 2)));
  });
  it('ends the match at 3000 with strictly higher score', () => {
    const { state, t } = nearEnd([0, 0]);
    const s = { ...state, scores: [3050 - t[0], 100] as [number, number] };
    const r = reduce(s, discard);
    expect(r.state.phase).toBe('matchOver');
    expect(r.state.winner).toBe(0);
    expect(r.events.at(-1)).toEqual({ type: 'matchEnded', winner: 0 });
    expect(() => reduce(r.state, { type: 'nextHand' })).toThrow(IllegalActionError);
  });
  it('higher score wins when both cross', () => {
    const { state, t } = nearEnd([0, 0]);
    const s = { ...state, scores: [3100 - t[0], 3000 - t[1]] as [number, number] };
    const r = reduce(s, discard);
    expect(r.state.scores).toEqual([3100, 3000]);
    expect(r.state.winner).toBe(0);
  });
  it('a tie at the target continues', () => {
    const { state, t } = nearEnd([0, 0]);
    const s = { ...state, scores: [3000 - t[0], 3000 - t[1]] as [number, number] };
    const r = reduce(s, discard);
    expect(r.state.phase).toBe('handOver');
    expect(r.state.winner).toBeNull();
    expect(r.events.some((e) => e.type === 'matchEnded')).toBe(false);
  });
  it('throws on nextHand outside handOver and on illegal actions', () => {
    const { state } = createMatch({ seed: 3 });
    expect(() => reduce(state, { type: 'nextHand' })).toThrow(IllegalActionError);
    expect(() => reduce(state, { type: 'draw', seat: 1 })).toThrow(IllegalActionError);
    const over = reduce(nearEnd([0, 0]).state, discard).state;
    expect(() => reduce(over, { type: 'draw', seat: 1 })).toThrow(IllegalActionError);
  });
});

describe('isLegal', () => {
  it('checks the seat action and requires inHand', () => {
    const { state } = createMatch({ seed: 3 });
    expect(isLegal(state, { type: 'draw', seat: 0 })).toBe(true);
    expect(isLegal(state, { type: 'draw', seat: 1 })).toBe(false);
    expect(isLegal({ ...state, phase: 'handOver' }, { type: 'draw', seat: 0 })).toBe(false);
  });
});
