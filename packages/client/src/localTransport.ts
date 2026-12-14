import {
  chooseAction,
  createMatch,
  filterEvent,
  isLegal,
  mulberry32,
  reduce,
  viewFor,
  type Action,
  type GameEvent,
  type MatchState,
  type PlayerAction,
  type Rng,
  type Seat,
} from '@buraco/engine';
import { MATCH_CLOSED, type GameTransport, type GameUpdate, type SendResult } from './transport';

export interface LocalTransportOptions {
  seed: number;
  /** The human's seat (default 0). `null` = bots in every seat (dev / e2e); the view is then seat 0's. */
  humanSeat?: Seat | null;
  botDelayMs?: number;
  nextHandDelayMs?: number;
  initialScores?: [number, number];
  target?: number;
  /** Dev checks only: rewrites the freshly created match (e.g. a forced 60-card hand). */
  prepare?: (state: MatchState) => MatchState;
}

/** Engine + bots running in the browser. Seat `humanSeat` is the human; every other seat is a bot. */
export class LocalTransport implements GameTransport {
  private state: MatchState;
  private stopped = false;
  private startEvents: GameEvent[];
  private listeners: Array<(u: GameUpdate) => void> = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly humanSeat: Seat | null;
  private readonly viewSeat: Seat;
  private readonly botDelayMs: number;
  private readonly nextHandDelayMs: number;
  private readonly botRng: Rng;

  constructor(opts: LocalTransportOptions) {
    this.humanSeat = opts.humanSeat === undefined ? 0 : opts.humanSeat;
    this.viewSeat = this.humanSeat ?? 0;
    this.botDelayMs = opts.botDelayMs ?? 700;
    this.nextHandDelayMs = opts.nextHandDelayMs ?? 1800;
    this.botRng = mulberry32((opts.seed ^ 0x9e3779b9) >>> 0);
    const m = createMatch({ seed: opts.seed, initialScores: opts.initialScores, target: opts.target });
    this.state = opts.prepare ? opts.prepare(m.state) : m.state;
    this.startEvents = opts.prepare ? m.events.map((e) => (e.type === 'handStarted' ? { ...e, hands: [this.state.hand.hands[0]!, null, null, null] } : e)) : m.events;
  }

  onUpdate(cb: (u: GameUpdate) => void): void {
    this.listeners.push(cb);
  }

  stop(): void {
    this.stopped = true;
    this.clearTimer();
    this.listeners = [];
  }

  start(): void {
    const events = this.startEvents;
    this.startEvents = [];
    this.schedule();
    this.deliver(events);
  }

  send(action: PlayerAction): Promise<SendResult> {
    if (this.stopped) return Promise.resolve({ ok: false, reason: MATCH_CLOSED });
    if (!this.legalForHuman(action)) {
      console.debug('LocalTransport: ignoring illegal action', action);
      return Promise.resolve({ ok: false, reason: 'ação ilegal' });
    }
    // Applied synchronously: the update is delivered before the promise resolves.
    this.apply(action);
    return Promise.resolve({ ok: true });
  }

  private legalForHuman(action: PlayerAction): boolean {
    // `nextHand` is the transport's own step, never the human's.
    if (this.humanSeat === null || !action || (action as Action).type === 'nextHand') return false;
    if (action.seat !== this.humanSeat) return false;
    try {
      return isLegal(this.state, action);
    } catch {
      return false; // malformed action
    }
  }

  private apply(action: Action): void {
    if (this.stopped) return;
    const r = reduce(this.state, action);
    this.state = r.state;
    // Schedule first: whatever a listener does, the next bot step / nextHand is already queued.
    this.schedule();
    this.deliver(r.events);
  }

  private deliver(events: GameEvent[]): void {
    for (const cb of [...this.listeners]) {
      // Engine events share references with engine state: each listener gets its own copy.
      const update: GameUpdate = {
        view: structuredClone(viewFor(this.state, this.viewSeat)),
        events: events.map((e) => structuredClone(filterEvent(e, this.viewSeat))),
      };
      try {
        cb(update);
      } catch (e) {
        console.error('LocalTransport listener failed', e);
      }
    }
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Works out the next bot (or automatic nextHand) step, if any, and schedules it. */
  private schedule(): void {
    this.clearTimer();
    const s = this.state;
    if (s.phase === 'matchOver') return;
    if (s.phase === 'handOver') {
      this.timer = setTimeout(() => this.apply({ type: 'nextHand' }), this.nextHandDelayMs);
      return;
    }
    if (s.hand.turn === this.humanSeat) return;
    this.timer = setTimeout(() => this.botStep(), this.botDelayMs);
  }

  private botStep(): void {
    this.timer = null;
    if (this.stopped || this.state.phase !== 'inHand') return;
    const seat = this.state.hand.turn;
    const action = chooseAction(this.state.hand, seat, this.botRng);
    if (!isLegal(this.state, action)) {
      console.error('LocalTransport: bot has no legal action; the game is stuck (no further step scheduled)');
      return;
    }
    this.apply(action);
  }
}
