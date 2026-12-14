import { describe, expect, it } from 'vitest';
import { resolveMeld, type Meld } from '../src/meld';
import { scoreHand, teamHasCanastra } from '../src/scoring';
import type { Team } from '../src/types';
import { parse } from './helpers';

function meld(spec: string, team: Team, id = 1): Meld {
  const r = resolveMeld(parse(spec));
  if (!r) throw new Error(`invalid meld: ${spec}`);
  return { id, team, ...r };
}

describe('scoreHand', () => {
  it('scores a batida team and a team without morto', () => {
    const melds = [meld('AH 2H 3H 4H 5H 6H 7H', 0), meld('8H 9H 10H', 1, 2)];
    const hands = [[], parse('KS 5D'), [], parse('')];
    const [a, b] = scoreHand(melds, hands, [true, false], 0);
    expect(a).toEqual({ cards: 60, canastras: 200, bater: 100, hands: 0, morto: 0, total: 360 });
    expect(b).toEqual({ cards: 30, canastras: 0, bater: 0, hands: -15, morto: -100, total: -85 });
  });

  it('real canastra is 500 total, dirty is 100, nobody batida gives no bonus', () => {
    const real = meld('AH 2H 3H 4H 5H 6H 7H 8H 9H 10H JH QH KH AH\'', 0);
    expect(real.canastra).toBe('real');
    const dirty = meld('3S 4S 2H 6S 7S 8S 9S', 1, 2);
    expect(dirty.canastra).toBe('dirty');
    const [a, b] = scoreHand([real, dirty], [[], [], [], []], [true, true], null);
    expect(a.canastras).toBe(500);
    expect(a.bater).toBe(0);
    expect(b.canastras).toBe(100);
    expect(b.bater).toBe(0);
  });

  it('counts both seats of a team against it', () => {
    const [a, b] = scoreHand([], [parse('KS'), parse('5D'), parse('AH'), parse('2C')], [true, true], null);
    expect(a.hands).toBe(-25);
    expect(b.hands).toBe(-25);
  });
});

describe('teamHasCanastra', () => {
  it('detects any canastra for the team', () => {
    const melds = [meld('AH 2H 3H 4H 5H 6H 7H', 0), meld('8H 9H 10H', 1, 2)];
    expect(teamHasCanastra(melds, 0)).toBe(true);
    expect(teamHasCanastra(melds, 1)).toBe(false);
  });
});
