import { describe, expect, it } from 'vitest';
import { chooseAction } from '../src/bot';
import { applyAction, canTakeDiscard, dealHand } from '../src/hand';
import { createMatch, reduce } from '../src/match';
import { mulberry32 } from '../src/rng';
import { seededShuffler } from '../src/shuffler';
import type { HandState, Seat } from '../src/types';
import { validateAction } from '../src/validate';

const HAND_SEEDS = 200;
const MATCHES = 20;
const MAX_ACTIONS = 1500;
const MAX_HANDS = 300;

/** hands + stock + discard + mortos + meld cards hold each of the 104 ids exactly once. */
function assertConservation(s: HandState): void {
  const all = [
    ...s.hands.flat(),
    ...s.stock,
    ...s.discard,
    ...s.mortos.flat(),
    ...s.melds.flatMap((m) => m.cards),
  ].map((c) => c.id);
  expect(all.length).toBe(104);
  expect(new Set(all).size).toBe(104);
  expect(Math.min(...all)).toBe(0);
  expect(Math.max(...all)).toBe(103);
}

/** Independent of the bot: some draw, takeDiscard or discard is legal for the seat on turn. */
function hasLegalAction(s: HandState): boolean {
  const seat = s.turn;
  if (s.stage === 'draw') return validateAction(s, seat, { type: 'draw', seat }).ok || canTakeDiscard(s, seat);
  return s.hands[seat]!.some((c) => validateAction(s, seat, { type: 'discard', seat, cardId: c.id }).ok);
}

/** Checks the invariants on a live hand and returns the bot's (validated) action. */
function checkedAction(s: HandState, rng: () => number) {
  assertConservation(s);
  const seat: Seat = s.turn;
  if (!hasLegalAction(s)) throw new Error(`deadlock: seat ${seat} has no legal action\n${JSON.stringify(s)}`);
  const a = chooseAction(s, seat, rng);
  const v = validateAction(s, seat, a);
  if (!v.ok) throw new Error(`bot chose an illegal action (${v.reason}): ${JSON.stringify(a)}`);
  return a;
}

describe('playout', () => {
  it(`${HAND_SEEDS} full hands with 4 bots keep every invariant`, () => {
    const ends = { bater: 0, stockOut: 0 };
    let maxLen = 0;
    for (let seed = 1; seed <= HAND_SEEDS; seed++) {
      const rng = mulberry32(seed * 31 + 5);
      let s = dealHand(((seed + 3) % 4) as Seat, seededShuffler(seed));
      let n = 0;
      while (!s.result) {
        expect(n, `seed ${seed}: hand too long`).toBeLessThan(MAX_ACTIONS);
        s = applyAction(s, checkedAction(s, rng)).state;
        n++;
      }
      assertConservation(s);
      ends[s.result.reason]++;
      maxLen = Math.max(maxLen, n);
    }
    console.log(`hands: bater=${ends.bater} stockOut=${ends.stockOut} longest=${maxLen} actions`);
    expect(ends.bater + ends.stockOut).toBe(HAND_SEEDS);
  });

  it(`${MATCHES} full matches end within ${MAX_HANDS} hands`, () => {
    const ends = { bater: 0, stockOut: 0 };
    let totalHands = 0;
    for (let seed = 1; seed <= MATCHES; seed++) {
      const rng = mulberry32(seed * 101);
      let m = createMatch({ seed: 1000 + seed }).state;
      let n = 0;
      while (m.phase !== 'matchOver') {
        if (m.phase === 'handOver') {
          expect(m.handNumber, `match ${seed}: too many hands`).toBeLessThan(MAX_HANDS);
          m = reduce(m, { type: 'nextHand' }).state;
          n = 0;
          continue;
        }
        expect(n, `match ${seed} hand ${m.handNumber}: too long`).toBeLessThan(MAX_ACTIONS);
        m = reduce(m, checkedAction(m.hand, rng)).state;
        n++;
        if (m.hand.result) {
          assertConservation(m.hand);
          ends[m.hand.result.reason]++;
        }
      }
      expect(m.winner).not.toBeNull();
      expect(Math.max(...m.scores)).toBeGreaterThanOrEqual(3000);
      totalHands += m.handNumber;
    }
    console.log(`matches: ${totalHands} hands, bater=${ends.bater} stockOut=${ends.stockOut}`);
  });
});
