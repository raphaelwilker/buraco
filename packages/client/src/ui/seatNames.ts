import type { Seat, Team } from '@buraco/engine';

/** Names and bot flags of the four seats, in screen order (index 0 = whoever looks at the screen). */
export interface SeatDisplay {
  names: string[];
  bots: boolean[];
}

/** One seat's name and avatar kind (what its badge shows). */
export function identityAt(display: SeatDisplay, seat: Seat): { name: string; isBot: boolean } {
  return { name: display.names[seat] ?? '', isBot: display.bots[seat] ?? true };
}

/** The local match: you (seat 0), your partner on top (seat 2) and two opponents at the sides. */
export const LOCAL_SEATS: SeatDisplay = { names: ['Juca', 'Bot 2', 'Bot 3', 'Bot 4'], bots: [false, true, true, true] };

/** Every seat played by a bot (`?bots=all`). */
export const ALL_BOT_SEATS: SeatDisplay = { names: ['Bot 1', 'Bot 2', 'Bot 3', 'Bot 4'], bots: [true, true, true, true] };

/** End screen headline; `winner` is the engine team (seat 0, the viewer, is on team 0). `names` is kept for named lines later. */
export function victoryText(winner: Team, _names: readonly string[]): string {
  return winner === 0 ? 'Vocês venceram!' : 'Os adversários venceram!';
}
