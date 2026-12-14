import { describe, expect, it } from 'vitest';
import {
  BADGE_BOX,
  CARD_SIZE,
  MELD,
  SCALE,
  SELECT_LIFT,
  TEXTURE_SCALE,
  badgePosition,
  handCardPositions,
  meldBand,
  meldRowPosition,
  mortoPositions,
  opponentHandPositions,
  pileBand,
  type Placement,
} from '../src/layout';

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Axis-aligned box of a (rotated) card of the player's hand; `lift` raises its top (a selected card). */
function fanCardBox(p: Placement, lift: number): Box {
  const w = (CARD_SIZE.width * TEXTURE_SCALE * SCALE.hand) / 2;
  const h = (CARD_SIZE.height * TEXTURE_SCALE * SCALE.hand) / 2;
  const a = (Math.abs(p.angle) * Math.PI) / 180;
  const hw = w * Math.cos(a) + h * Math.sin(a);
  const hh = w * Math.sin(a) + h * Math.cos(a);
  return { left: p.x - hw, right: p.x + hw, top: p.y - hh - lift, bottom: p.y + hh };
}

const overlaps = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const xs = (n: number): number[] => handCardPositions(n).map((p) => p.x);
const spacing = (n: number): number => {
  const v = xs(n);
  return Math.min(...v.slice(1).map((x, i) => x - v[i]!));
};

describe('handCardPositions', () => {
  for (const n of [1, 11, 30, 60]) {
    it(`${n} cards: centres inside [170,1110], strictly increasing, centred`, () => {
      const v = xs(n);
      expect(v).toHaveLength(n);
      for (const x of v) {
        expect(x).toBeGreaterThanOrEqual(170);
        expect(x).toBeLessThanOrEqual(1110);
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

describe('fan extents', () => {
  for (const n of [11, 60]) {
    it(`${n} cards: every card (tilt included) stays inside the stage`, () => {
      for (const p of handCardPositions(n)) {
        const b = fanCardBox(p, 0);
        expect(b.left).toBeGreaterThanOrEqual(0);
        expect(b.right).toBeLessThanOrEqual(1280);
        expect(b.bottom).toBeLessThanOrEqual(720);
      }
    });
  }
  it('a selected card does not reach the lowest row of my melds', () => {
    const top = Math.min(...handCardPositions(60).map((p) => fanCardBox(p, SELECT_LIFT).top));
    expect(meldRowPosition('mine', 0, 14).y + MELD.cardHeight).toBeLessThan(top);
  });
});

describe('badgePosition(0)', () => {
  const p = badgePosition(0);
  const badge: Box = { left: p.x - BADGE_BOX.left, right: p.x + BADGE_BOX.right, top: p.y - BADGE_BOX.top, bottom: p.y + BADGE_BOX.bottom };
  it('is on stage', () => {
    expect(badge.left).toBeGreaterThanOrEqual(0);
    expect(badge.right).toBeLessThanOrEqual(1280);
    expect(badge.top).toBeGreaterThanOrEqual(0);
    expect(badge.bottom).toBeLessThanOrEqual(720);
  });
  for (const n of [11, 60]) {
    it(`is clear of a ${n}-card fan (selected cards included)`, () => {
      for (const c of handCardPositions(n)) expect(overlaps(badge, fanCardBox(c, SELECT_LIFT))).toBe(false);
    });
  }
});

describe('meldRowPosition with many melds', () => {
  const piles = pileBand();
  for (const total of [9, 12, 16, 20]) {
    it(`${total} melds per team stay in the team band, clear of the piles`, () => {
      for (const team of ['mine', 'theirs'] as const) {
        const band = meldBand(team);
        for (let i = 0; i < total; i++) {
          const { y } = meldRowPosition(team, i, 14, total);
          expect(y).toBeGreaterThanOrEqual(band.top);
          expect(y + MELD.cardHeight).toBeLessThanOrEqual(band.bottom);
          const clear = y + MELD.cardHeight <= piles.top || y >= piles.bottom;
          expect(clear).toBe(true);
        }
      }
    });
  }
  it('lines still advance (a later line is never placed on an earlier one)', () => {
    const a = meldRowPosition('mine', 0, 3, 16);
    const b = meldRowPosition('mine', 4, 3, 16);
    expect(a.y - b.y).toBeGreaterThanOrEqual(15);
    const c = meldRowPosition('theirs', 0, 3, 16);
    const d = meldRowPosition('theirs', 4, 3, 16);
    expect(d.y - c.y).toBeGreaterThanOrEqual(15);
  });
  it('with up to 8 melds the lines do not overlap (the total does not change the layout)', () => {
    for (let i = 0; i < 8; i++) expect(meldRowPosition('mine', i, 3, 8)).toEqual(meldRowPosition('mine', i, 3));
  });
});
