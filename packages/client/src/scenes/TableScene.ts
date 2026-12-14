import Phaser from 'phaser';
import type { PlayerAction, PlayerView, Seat, Team } from '@buraco/engine';
import { markScene } from '../devHooks';
import { matchesView } from '../displayState';
import { EventQueue } from '../eventQueue';
import { buttonStates, discardAction, drawAction, extendAction, meldAction, takeDiscardAction } from '../inputMapping';
import { BUTTONS, badgePosition, discardPos, stockPos } from '../layout';
import { LocalTransport } from '../localTransport';
import { isAllBots, isFastMode, matchTarget, newMatchSeed } from '../session';
import type { GameTransport, SendResult } from '../transport';
import type { EndData } from './EndScene';
import { debugSetup } from '../debugStates';
import { ActionButtons } from '../ui/ActionButtons';
import { playEvent, zeroDurations } from '../ui/animations';
import { HandView } from '../ui/HandView';
import { Hud } from '../ui/Hud';
import { MeldView } from '../ui/MeldView';
import { SeatBadge } from '../ui/SeatBadge';
import { ALL_BOT_SEATS, LOCAL_SEATS, identityAt, type SeatDisplay } from '../ui/seatNames';
import { applySoundSetting } from '../ui/sfx';
import { TableBackground } from '../ui/TableBackground';
import { ROLE_KEY, TableContext, screenSeat, type ClickRole } from '../ui/TableContext';

const SEATS: Seat[] = [0, 1, 2, 3];

export type TableSceneData = { mode: 'local'; seed?: number };

export class TableScene extends Phaser.Scene {
  private transport!: GameTransport;
  private ctx!: TableContext;
  private buttons!: ActionButtons;
  private queue = new EventQueue();
  private latest: PlayerView | null = null;
  /** The human's seat; null when bots play every seat (`?bots=all`). */
  private humanSeat: Seat | null = 0;
  /** Set when an action was sent; cleared by the next update, so a double click sends once. */
  private awaitingUpdate = false;
  /** Bumped on every send, so a late failure of an older action cannot unlock a newer one. */
  private sendSeq = 0;
  private seats: SeatDisplay = LOCAL_SEATS;
  private sentLog: PlayerAction[] = [];
  private ending = false;
  private seed = 0;
  /** Each finished hand's points, by engine team. */
  private handTotals: Array<[number, number]> = [];

  constructor() {
    super('Table');
  }

  create(data?: Partial<TableSceneData>): void {
    const fast = isFastMode();
    if (fast) zeroDurations();
    this.queue = new EventQueue();
    this.latest = null;
    this.awaitingUpdate = false;
    this.ending = false;
    this.sentLog = [];
    this.handTotals = [];
    this.seed = data?.seed ?? newMatchSeed();
    this.humanSeat = isAllBots() ? null : 0;
    const viewer: Seat = this.humanSeat ?? 0;
    this.seats = this.humanSeat === null ? ALL_BOT_SEATS : LOCAL_SEATS;

    new TableBackground(this);
    const hands = new Map<Seat, HandView>();
    const badges = new Map<Seat, SeatBadge>();
    for (const screen of SEATS) {
      const p = badgePosition(screen);
      const seat = ((screen + viewer) % 4) as Seat;
      badges.set(screen, new SeatBadge(this, seat, p.x, p.y, identityAt(this.seats, seat)));
      hands.set(screen, new HandView(screen));
    }
    const hud = new Hud(this, (viewer % 2) as Team);
    this.ctx = new TableContext(this, viewer, hands, new MeldView(this), hud, badges);
    this.buttons = new ActionButtons(this);
    this.buttons.onMeld = () => this.act((v, sel) => meldAction(v, sel));
    this.buttons.onDiscard = () => this.act((v, sel) => discardAction(v, sel));
    this.input.on('gameobjectdown', (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject) => this.onObjectDown(obj));
    this.queue.onIdle(() => this.settle());
    applySoundSetting(this);

    this.transport = new LocalTransport({
      seed: this.seed,
      humanSeat: this.humanSeat,
      target: matchTarget(),
      // Dev checks only (`?debug=bighand`); the DEV guard drops this from production builds.
      prepare: import.meta.env.DEV ? debugSetup(new URLSearchParams(window.location.search).get('debug')) : undefined,
      ...(fast ? { botDelayMs: 0, nextHandDelayMs: 0 } : {}),
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.teardown());
    this.transport.onUpdate((u) => {
      if (this.ending) return;
      this.latest = u.view;
      this.awaitingUpdate = false;
      this.ctx.selected.clear(); // the selection never outlives an update
      for (const e of u.events) if (e.type === 'handEnded') this.handTotals.push([e.result.scores[0].total, e.result.scores[1].total]);
      // Events animate one by one; input stays off until the queue is idle, when the view is reconciled.
      for (const e of u.events) this.queue.enqueue(() => playEvent(this, e, this.ctx));
      if (u.view.phase === 'matchOver') this.transport.stop();
      if (!this.queue.busy) this.settle();
      else this.refreshInput();
    });
    this.exposeDebug();
    markScene('Table');
    this.transport.start();
  }

  /** Queue is idle: make sure the screen agrees with the latest view, then re-evaluate input. */
  private settle(): void {
    const view = this.latest;
    if (!view) return;
    if (!matchesView(this.ctx.display, view)) this.ctx.rebuild(view);
    else this.ctx.render();
    this.refreshInput();
    if (view.phase === 'matchOver' && view.winner !== null) this.goToEnd(view.winner, view.scores);
  }

  /** The match is over and every animation has played: show the final table briefly, then the end scene. */
  private goToEnd(winner: Team, scores: [number, number]): void {
    if (this.ending) return;
    this.ending = true;
    this.transport.stop();
    const data: EndData = { winner, scores: [...scores], hands: this.handTotals.map((h) => [...h]), seed: this.seed };
    const go = (): void => {
      this.scene.start('End', data);
    };
    if (isFastMode()) go();
    else this.time.delayedCall(1400, go);
  }

  private teardown(): void {
    this.ending = true;
    this.transport.stop();
    this.time.removeAllEvents();
    this.tweens.killAll();
  }

  /** The human may act: their turn, nothing animating, no action in flight. */
  private inputEnabled(): boolean {
    const v = this.latest;
    return (
      v !== null &&
      this.humanSeat !== null &&
      !this.ending &&
      !this.queue.busy &&
      !this.awaitingUpdate &&
      v.phase === 'inHand' &&
      v.turn === v.seat
    );
  }

  private get selection(): number[] {
    return [...this.ctx.selected];
  }

  private refreshInput(): void {
    const view = this.latest;
    const on = this.inputEnabled();
    const s = on && view ? buttonStates(view, this.selection) : { draw: false, takeDiscard: false, meld: false, discard: false };
    this.buttons.setEnabled(s.meld, s.discard);
    this.ctx.setTargets(s.draw, s.takeDiscard);
    this.ctx.hud.setStatus(this.statusText(on));
  }

  private statusText(on: boolean): string {
    const v = this.latest;
    if (!v) return '';
    if (v.phase === 'matchOver') return v.winner === v.seat % 2 ? 'Fim da partida: vocês venceram!' : 'Fim da partida: os adversários venceram.';
    if (v.phase === 'handOver') {
      const r = v.lastResult;
      if (!r) return 'Fim da mão';
      const me = v.seat % 2;
      const sign = (n: number): string => (n > 0 ? `+${n}` : String(n));
      return `Fim da mão${r.reason === 'bater' ? ' (bateu)' : ' (monte acabou)'}: Nós ${sign(r.scores[me]!.total)}, Eles ${sign(r.scores[1 - me]!.total)}`;
    }
    if (v.turn === null) return '';
    if (v.turn !== v.seat || this.humanSeat === null) return `Vez de ${this.seats.names[screenSeat(v.turn, v.seat)]}`;
    if (!on) return 'Sua vez';
    return v.stage === 'draw' ? 'Sua vez: compre do monte ou pegue o lixo' : 'Baixe jogos ou descarte uma carta';
  }

  private onObjectDown(obj: Phaser.GameObjects.GameObject): void {
    const role = obj.getData(ROLE_KEY) as ClickRole | null | undefined;
    if (!role || !this.inputEnabled()) return;
    switch (role.kind) {
      case 'hand':
        this.toggle(role.id);
        return;
      case 'stock':
        this.act((v) => drawAction(v));
        return;
      case 'discard':
        this.act((v, sel) => takeDiscardAction(v, sel));
        return;
      case 'meld':
        this.act((v, sel) => extendAction(v, sel, role.meldId));
        return;
    }
  }

  private toggle(id: number): void {
    const sel = this.ctx.selected;
    if (sel.has(id)) sel.delete(id);
    else sel.add(id);
    this.ctx.render();
    this.refreshInput();
  }

  /** Builds the action from the latest view and the selection, and sends it if it is legal. */
  private act(pick: (v: PlayerView, selected: number[]) => PlayerAction | null): void {
    if (!this.inputEnabled() || !this.latest) return;
    const action = pick(this.latest, this.selection);
    if (action) this.send(action);
  }

  private send(action: PlayerAction): void {
    const seq = ++this.sendSeq;
    this.awaitingUpdate = true;
    this.sentLog.push(action);
    this.refreshInput();
    let result: Promise<SendResult>;
    try {
      result = this.transport.send(action);
    } catch (err) {
      this.unlockAfterFailedSend(seq);
      console.error('send failed', err);
      return;
    }
    // On success the update that follows unlocks input; a refusal must unlock it here.
    result.then(
      (r) => {
        if (r.ok) return;
        console.warn('action refused:', r.reason);
        this.unlockAfterFailedSend(seq);
      },
      (err: unknown) => {
        console.error('send failed', err);
        this.unlockAfterFailedSend(seq);
      },
    );
  }

  private unlockAfterFailedSend(seq: number): void {
    if (this.ending || seq !== this.sendSeq || !this.awaitingUpdate) return;
    this.awaitingUpdate = false;
    this.refreshInput();
  }

  /** Read-only hooks (plus clicks by id) for browser checks; dev builds only. */
  private exposeDebug(): void {
    if (!import.meta.env.DEV) return;
    const point = (id: number): { x: number; y: number } | null => {
      const im = this.ctx.sprites.get(id);
      return im ? { x: im.x, y: im.y } : null;
    };
    (window as unknown as Record<string, unknown>).__buraco = {
      view: () => this.latest,
      display: () => this.ctx.display,
      busy: () => this.queue.busy,
      inputEnabled: () => this.inputEnabled(),
      sent: () => this.sentLog,
      selected: () => this.selection,
      handOrder: () => this.ctx.hands.get(0)!.shown.map((c) => c.id),
      cardPoint: point,
      // Screen rectangle of a card sprite (includes the texture's transparent pad).
      cardBounds: (id: number) => {
        const im = this.ctx.sprites.get(id);
        if (!im) return null;
        const b = im.getBounds();
        return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
      },
      stockPoint: () => ({ ...stockPos }),
      discardPoint: () => ({ ...discardPos }),
      buttonPoints: () => ({ meld: { ...BUTTONS.meld }, discard: { ...BUTTONS.discard } }),
      buttons: () => this.buttons.states(),
      meldBoxes: () => Object.fromEntries(this.ctx.melds.boxes),
      hudScores: () => this.ctx.hud.scoreTexts(),
      status: () => this.ctx.hud.statusText(),
      help: () => this.ctx.hud.help.visible,
      spriteIds: () => this.ctx.sprites.ids(),
      // What a selection would allow (lets a check search for legal moves before clicking them).
      states: (sel: number[]) => (this.latest ? buttonStates(this.latest, sel) : null),
      canExtend: (sel: number[], meldId: number) => !!this.latest && extendAction(this.latest, sel, meldId) !== null,
      // Slows every tween and timer (e.g. 0.05) so a check can capture frames in the middle of a flight.
      slow: (f: number) => {
        this.tweens.timeScale = f;
        this.time.timeScale = f;
      },
      summaryShown: () => this.ctx.summary !== null && this.ctx.summary.active,
      summaryDepth: () => (this.ctx.summary?.active ? this.ctx.summary.depth : null),
      // Texts drawn above the table (banners, overlays): what a check needs to see which is on top.
      overlayTexts: () =>
        this.children.list
          .filter((o): o is Phaser.GameObjects.Text => o instanceof Phaser.GameObjects.Text && o.depth >= 500 && o.visible)
          .map((t) => ({ text: t.text, depth: t.depth, alpha: t.alpha })),
    };
  }
}
