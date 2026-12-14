import { describe, expect, it } from 'vitest';
import { createDeck, cardPoints, teamOf, partnerOf, sameId } from '../src/cards';
import { seededShuffler } from '../src/shuffler';
import { parse, ids } from './helpers';
import type { Rank } from '../src/types';

describe('deck', () => {
  it('has 104 cards with unique ids 0..103', () => {
    const d = createDeck();
    expect(d).toHaveLength(104);
    expect(ids(d)).toEqual(Array.from({ length: 104 }, (_, i) => i));
  });
  it('each rank+suit appears exactly twice', () => {
    const count = new Map<string, number>();
    for (const c of createDeck()) count.set(c.rank + c.suit, (count.get(c.rank + c.suit) ?? 0) + 1);
    expect(count.size).toBe(52);
    for (const n of count.values()) expect(n).toBe(2);
  });
  it('parse gives distinct ids for the two copies', () => {
    const [a, b] = parse("7H 7H'");
    expect(a!.id).not.toBe(b!.id);
    expect([a!.rank, a!.suit]).toEqual([b!.rank, b!.suit]);
    expect(a!.suit).toBe('hearts');
  });
  it('card points', () => {
    const pts: Record<string, number> = { A: 15, '2': 20, '3': 5, '4': 5, '5': 5, '6': 5, '7': 5, '8': 10, '9': 10, '10': 10, J: 10, Q: 10, K: 10 };
    for (const [r, p] of Object.entries(pts)) expect(cardPoints({ id: 0, rank: r as Rank, suit: 'clubs' })).toBe(p);
  });
  it('seats and teams', () => {
    expect(teamOf(3)).toBe(1);
    expect(partnerOf(1)).toBe(3);
    expect(partnerOf(2)).toBe(0);
    expect(sameId({ id: 1, rank: 'A', suit: 'clubs' }, { id: 1, rank: 'A', suit: 'clubs' })).toBe(true);
  });
  it('seeded shuffle is a permutation and deterministic', () => {
    const d = createDeck();
    const s = seededShuffler(1)(d);
    expect([...ids(s)].sort((a, b) => a - b)).toEqual(ids(d));
    expect(ids(s)).toEqual(ids(seededShuffler(1)(createDeck())));
    expect(ids(s)).not.toEqual(ids(d));
  });
});
