import { describe, expect, it } from 'vitest';
import type { HandResult, HandScore } from '@buraco/engine';
import { OVERLAY_DEPTH } from '../src/layout';
import { handSummaryRows, handSummaryTitle } from '../src/ui/handSummary';

const score = (p: Partial<HandScore>): HandScore => ({ cards: 0, canastras: 0, bater: 0, hands: 0, morto: 0, total: 0, ...p });

describe('handSummaryRows', () => {
  const result: HandResult = {
    reason: 'bater',
    seat: 1,
    scores: [score({ cards: 80, hands: -35, morto: -100, total: -55 }), score({ cards: 120, canastras: 200, bater: 100, total: 420 })],
  };
  it('puts the viewer team first (Nós) and ends with the match score', () => {
    const rows = handSummaryRows(result, [300, 900], 1);
    expect(rows.map((r) => r.label)).toEqual(['Cartas nos jogos', 'Buracos', 'Batida', 'Cartas na mão', 'Morto', 'Total da mão', 'Placar']);
    expect(rows[0]!.values).toEqual([120, 80]);
    expect(rows[2]!.values).toEqual([100, 0]);
    expect(rows[4]!.values).toEqual([0, -100]);
    expect(rows[5]!.values).toEqual([420, -55]);
    expect(rows[6]!.values).toEqual([900, 300]);
    expect(handSummaryRows(result, [300, 900], 0)[5]!.values).toEqual([-55, 420]);
  });
  it('titles by how the hand ended', () => {
    expect(handSummaryTitle(result)).toBe('Fim da mão: bateu');
    expect(handSummaryTitle({ ...result, reason: 'stockOut', seat: null })).toBe('Fim da mão: monte acabou');
  });
});

describe('overlay order', () => {
  it('banners (the match-end one included) draw above the end-of-hand panel, which stays up', () => {
    expect(OVERLAY_DEPTH.banner).toBeGreaterThan(OVERLAY_DEPTH.summary);
  });
});
