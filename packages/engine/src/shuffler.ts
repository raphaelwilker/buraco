import type { Card, Shuffler } from './types';
import { mulberry32, shuffle } from './rng';

/** Deterministic shuffler (tests, local play). */
export const seededShuffler = (seed: number): Shuffler => {
  return (deck) => shuffle(deck, mulberry32(seed));
};
