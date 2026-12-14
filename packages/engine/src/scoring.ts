import { cardPoints, teamOf } from './cards';
import type { Meld } from './meld';
import type { Card, Seat, Team } from './types';

export interface HandScore {
  cards: number;
  canastras: number;
  bater: number;
  /** Negative: points left in hands. */
  hands: number;
  /** Negative: -100 when the morto was never taken. */
  morto: number;
  total: number;
}

const CANASTRA_POINTS = { clean: 200, dirty: 100, real: 500 } as const;

export const teamHasCanastra = (melds: readonly Meld[], team: Team): boolean =>
  melds.some((m) => m.team === team && m.canastra !== null);

export function scoreHand(
  melds: readonly Meld[],
  hands: readonly (readonly Card[])[],
  mortoTaken: readonly [boolean, boolean],
  bateTeam: Team | null,
): [HandScore, HandScore] {
  const one = (team: Team): HandScore => {
    let cards = 0;
    let canastras = 0;
    for (const m of melds) {
      if (m.team !== team) continue;
      for (const c of m.cards) cards += cardPoints(c);
      if (m.canastra) canastras += CANASTRA_POINTS[m.canastra];
    }
    let left = 0;
    hands.forEach((h, seat) => {
      if (teamOf(seat as Seat) === team) for (const c of h) left += cardPoints(c);
    });
    const bater = bateTeam === team ? 100 : 0;
    const handsScore = 0 - left;
    const morto = mortoTaken[team] ? 0 : -100;
    return { cards, canastras, bater, hands: handsScore, morto, total: cards + canastras + bater + handsScore + morto };
  };
  return [one(0), one(1)];
}
