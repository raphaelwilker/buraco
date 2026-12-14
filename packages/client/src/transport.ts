import type { GameEvent, PlayerAction, PlayerView } from '@buraco/engine';

/** What the client receives after every step: the seat's view plus the events (already filtered) that led to it. */
export interface GameUpdate {
  view: PlayerView;
  events: GameEvent[];
}

/** Refusal of an action sent after the transport stopped. */
export const MATCH_CLOSED = 'partida encerrada';

/** Outcome of an action: accepted, or refused with a reason (illegal, server error, timeout...). */
export type SendResult = { ok: true } | { ok: false; reason: string };

export interface GameTransport {
  start(): void;
  /** Never rejects: failures resolve `{ ok: false, reason }`. */
  send(action: PlayerAction): Promise<SendResult>;
  /** Stops timers and drops listeners; nothing is delivered afterwards. */
  stop(): void;
  onUpdate(cb: (u: GameUpdate) => void): void;
}
