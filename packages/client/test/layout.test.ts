import { describe, expect, it } from 'vitest';
import { MELD, handCardPositions, meldRowPosition, mortoPositions, opponentHandPositions } from '../src/layout';

const xs = (n: number): number[] => handCardPositions(n).map((p) => p.x);
const spacing = (n: number): number => {
  const v = xs(n);
  return Math.min(...v.slice(1).map((x, i) => x - v[i]!));
};

describe('handCardPositions', () => {
  for (const n of [1, 11, 30, 60]) {
    it(`${n} cards: inside [40,1240], strictly increasing, centred`, () => {
      const v = xs(n);
      expect(v).toHaveLength(n);
      for (const x of v) {
        expect(x).toBeGreaterThanOrEqual(40);
        expect(x).toBeLessThanOrEqual(1240);
      }
      for (let i = 1; i < n; i++) expect(v[i]!).toBeGreaterThan(v[i - 1]!);
      expect(v.reduce((a, b) => a + b, 0) / n).toBeCloseTo(640, 5);
    });
  }
  it('spacing is wide for 11 cards and still >= 12 for 60', () => {
    expect(spacing(11)).toBeGreaterThanOrEqual(40);
    expect(spacing(60)).toBeGreaterThanOrEqual(12);
    expect(spacing(14)).toBeLessThanOrEqual(70);
  });
  it('empty hand is empty', () => expect(handCardPositions(0)).toEqual([]));
});

describe('opponentHandPositions', () => {
  it('stays on stage for 1..60 cards', () => {
    for (const seat of [1, 2, 3] as const)
      for (const n of [1, 11, 60])
        for (const p of opponentHandPositions(seat, n)) {
          expect(p.x).toBeGreaterThanOrEqual(0);
          expect(p.x).toBeLessThanOrEqual(1280);
          expect(p.y).toBeGreaterThanOrEqual(0);
          expect(p.y).toBeLessThanOrEqual(720);
        }
  });
});

describe('meldRowPosition', () => {
  const handTop = Math.min(...handCardPositions(60).map((p) => p.y));
  for (const cards of [3, 7, 14]) {
    it(`meld of ${cards} cards stays on stage, 8 melds per team, clear of the hand`, () => {
      const width = MELD.cardWidth + (cards - 1) * MELD.step;
      for (const team of ['mine', 'theirs'] as const)
        for (let i = 0; i < 8; i++) {
          const { x, y } = meldRowPosition(team, i, cards);
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x + width).toBeLessThanOrEqual(1280);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y + MELD.cardHeight).toBeLessThanOrEqual(720);
          expect(y + MELD.cardHeight).toBeLessThan(handTop - 20);
        }
    });
  }
  it('rows of the same team do not overlap', () => {
    const a = meldRowPosition('mine', 0, 14);
    const b = meldRowPosition('mine', 4, 14);
    expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(MELD.cardHeight);
    const c = meldRowPosition('mine', 1, 14);
    expect(c.x - a.x).toBeGreaterThanOrEqual(MELD.cardWidth + 13 * MELD.step);
  });
});

describe('mortoPositions', () => {
  it('one placement per pile left', () => {
    expect(mortoPositions(2)).toHaveLength(2);
    expect(mortoPositions(1)).toHaveLength(1);
    expect(mortoPositions(0)).toHaveLength(0);
  });
});
