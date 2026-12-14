import { describe, expect, it } from 'vitest';
import { ALL_BOT_SEATS, LOCAL_SEATS, victoryText } from '../src/ui/seatNames';

describe('victoryText', () => {
  it("seat 0's team winning reads as the viewer's team", () => {
    expect(victoryText(0, LOCAL_SEATS.names)).toBe('Vocês venceram!');
    expect(victoryText(0, ALL_BOT_SEATS.names)).toBe('Vocês venceram!');
  });

  it('the other team winning reads as the opponents', () => {
    expect(victoryText(1, LOCAL_SEATS.names)).toBe('Os adversários venceram!');
    expect(victoryText(1, ALL_BOT_SEATS.names)).toBe('Os adversários venceram!');
  });
});
