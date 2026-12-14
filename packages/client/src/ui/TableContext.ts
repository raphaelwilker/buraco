import Phaser from 'phaser';
import type { Card, PlayerView, Seat, Team } from '@buraco/engine';
import { emptyDisplay, fromView, type DisplayState } from '../displayState';
import {
  CARD_SIZE,
  SCALE,
  TEXTURE_SCALE,
  cardTextureKey,
  discardCountPos,
  discardPos,
  mortoPositions,
  stockCountPos,
  stockPos,
  type Placement,
} from '../layout';
import { DeckPile } from './DeckPile';
import type { HandView } from './HandView';
import type { Hud } from './Hud';
import type { MeldView } from './MeldView';
import type { SeatBadge } from './SeatBadge';
import { makeText } from './text';

/** What a click on a game object means (stored on it as data `role`). */
export type ClickRole = { kind: 'hand'; id: number } | { kind: 'meld'; meldId: number } | { kind: 'stock' } | { kind: 'discard' };

export const ROLE_KEY = 'role';

const DEPTH = { morto: 4, stock: 6, discard: 10, targets: 250, highlight: 249 } as const;
/** How many cards of the lixo are drawn (the rest lie hidden under them). */
const DISCARD_SHOWN = 5;

/**
 * Card sprites keyed by `Card.id` (never by rank+suit: the two copies of a card are two sprites). Cards nobody may see
 * are card backs under synthetic negative ids. Each render marks what it places; `end()` destroys the rest, so a
 * sprite survives while its card stays on screen (wherever it moves), which is what the animations build on.
 */
export class CardSprites {
  private readonly map = new Map<number, Phaser.GameObjects.Image>();
  private readonly used = new Set<number>();

  constructor(private readonly scene: Phaser.Scene) {}

  begin(): void {
    this.used.clear();
  }

  place(id: number, texture: string, p: Placement, scale: number, depth: number, role: ClickRole | null = null): Phaser.GameObjects.Image {
    let im = this.map.get(id);
    if (!im) {
      im = this.scene.add.image(p.x, p.y, texture);
      this.map.set(id, im);
    } else if (im.texture.key !== texture) {
      im.setTexture(texture);
    }
    im.setPosition(p.x, p.y).setAngle(p.angle).setScale(scale).setDepth(depth).setAlpha(1).setVisible(true);
    im.setData(ROLE_KEY, role);
    if (role) {
      im.setInteractive();
      if (im.input) im.input.cursor = 'pointer';
    } else if (im.input) {
      im.disableInteractive();
    }
    this.used.add(id);
    return im;
  }

  end(): void {
    for (const [id, im] of this.map) {
      if (this.used.has(id)) continue;
      im.destroy();
      this.map.delete(id);
    }
  }

  get(id: number): Phaser.GameObjects.Image | undefined {
    return this.map.get(id);
  }

  ids(): number[] {
    return [...this.map.keys()];
  }

  clear(): void {
    for (const im of this.map.values()) im.destroy();
    this.map.clear();
  }
}

/** Screen seat (0 = bottom) of an engine seat, for a table seen from `viewer`. */
export const screenSeat = (seat: number, viewer: Seat): Seat => ((((seat - viewer) % 4) + 4) % 4) as Seat;

/** Synthetic sprite id of the i-th face-down card in `seat`'s hand. */
export const backId = (seat: number, i: number): number => -(1000 + seat * 100 + i);

/** Everything the animations touch: the display state plus the objects that draw it. */
export class TableContext {
  display: DisplayState = emptyDisplay();
  /** Ids of the selected cards of the viewer's hand. */
  selected = new Set<number>();
  /** The end-of-hand score panel, up from handEnded until the next deal. */
  summary: Phaser.GameObjects.Container | null = null;
  readonly sprites: CardSprites;
  private stock: DeckPile | null = null;
  private stockKey = '';
  private mortos: DeckPile[] = [];
  private readonly stockCount: Phaser.GameObjects.Text;
  private readonly discardCount: Phaser.GameObjects.Text;
  private readonly lixo: Phaser.GameObjects.Container;
  private readonly highlight: Phaser.GameObjects.Graphics;

  constructor(
    readonly scene: Phaser.Scene,
    readonly viewer: Seat,
    readonly hands: Map<Seat, HandView>,
    readonly melds: MeldView,
    readonly hud: Hud,
    readonly badges: Map<Seat, SeatBadge>,
  ) {
    this.sprites = new CardSprites(scene);
    const w = CARD_SIZE.width * TEXTURE_SCALE * SCALE.table;
    const h = CARD_SIZE.height * TEXTURE_SCALE * SCALE.table;
    // Empty lixo: an outlined slot with the word "lixo".
    const g = scene.add.graphics();
    g.fillStyle(0x0f4024, 0.55).fillRoundedRect(-w / 2, -h / 2, w, h, 9);
    g.lineStyle(2, 0xd9e8c8, 0.55).strokeRoundedRect(-w / 2, -h / 2, w, h, 9);
    this.lixo = scene.add.container(discardPos.x, discardPos.y, [g, makeText(scene, 0, 0, 'lixo', 20, '#d9e8c8')]).setDepth(DEPTH.discard - 1);
    this.stockCount = makeText(scene, stockCountPos.x, stockCountPos.y, '', 18, '#f7f1df').setStroke('#0b2a17', 4);
    this.discardCount = makeText(scene, discardCountPos.x, discardCountPos.y, '', 18, '#f7f1df').setStroke('#0b2a17', 4);
    this.highlight = scene.add.graphics().setDepth(DEPTH.highlight);
    // Click targets over the piles (they exist even when a pile is empty).
    const target = (x: number, y: number, role: ClickRole): void => {
      const z = scene.add.zone(x, y, w, h).setDepth(DEPTH.targets).setInteractive();
      z.setData(ROLE_KEY, role);
      if (z.input) z.input.cursor = 'pointer';
    };
    target(stockPos.x, stockPos.y, { kind: 'stock' });
    target(discardPos.x, discardPos.y, { kind: 'discard' });
  }

  /** Golden outline around the stock and/or the lixo when clicking them is a legal move. */
  setTargets(stock: boolean, lixo: boolean): void {
    const w = CARD_SIZE.width * TEXTURE_SCALE * SCALE.table + 10;
    const h = CARD_SIZE.height * TEXTURE_SCALE * SCALE.table + 10;
    const g = this.highlight.clear();
    g.lineStyle(4, 0xffd24a, 0.95);
    if (stock) g.strokeRoundedRect(stockPos.x - w / 2 - 3, stockPos.y - h / 2 - 4, w, h, 11);
    if (lixo) g.strokeRoundedRect(discardPos.x - w / 2, discardPos.y - h / 2, w, h, 11);
  }

  /** Redraws everything from `display` (and the selection). */
  render(): void {
    this.sprites.begin();
    this.renderHands();
    this.melds.render(this.display.melds, (this.viewer % 2) as Team, this.sprites);
    this.renderDiscard();
    this.sprites.end();
    this.renderStock();
    this.renderMortos();
    this.renderHud();
  }

  private renderHands(): void {
    for (let seat = 0; seat < 4; seat++) {
      const hv = this.hands.get(screenSeat(seat, this.viewer));
      hv?.render(seat, this.display.hands[seat] ?? null, this.display.handSizes[seat] ?? 0, this.selected, this.sprites);
    }
  }

  private renderDiscard(): void {
    const pile = this.display.discard;
    const from = Math.max(0, pile.length - DISCARD_SHOWN);
    pile.slice(from).forEach((c: Card, k) => {
      const jitter = ((c.id * 37) % 9) - 4; // fixed per card: a slightly messy pile
      const p = { x: discardPos.x + jitter * 0.6, y: discardPos.y - k * 0.8, angle: jitter * 1.2 };
      this.sprites.place(c.id, cardTextureKey(c), p, SCALE.table, DEPTH.discard + k);
    });
    this.lixo.setVisible(pile.length === 0);
    this.discardCount.setText(pile.length > 0 ? `(${pile.length})` : '');
  }

  private renderStock(): void {
    const n = this.display.stockCount;
    const key = n > 0 ? String(Math.ceil(n / 6)) : 'none';
    if (key !== this.stockKey) {
      this.stock?.destroy();
      this.stock = n > 0 ? new DeckPile(this.scene, stockPos.x, stockPos.y, n).setDepth(DEPTH.stock) : null;
      this.stockKey = key;
    }
    this.stockCount.setText(`(${n})`);
  }

  private renderMortos(): void {
    const places = mortoPositions(this.display.mortoPiles);
    if (places.length === this.mortos.length) return;
    for (const m of this.mortos) m.destroy();
    this.mortos = places.map((p) => new DeckPile(this.scene, p.x, p.y, 11, SCALE.morto, p.angle).setDepth(DEPTH.morto));
  }

  /** The morto piles on the table (animated when the hand is dealt). */
  mortoPiles(): readonly DeckPile[] {
    return this.mortos;
  }

  renderHud(): void {
    this.hud.setScores(this.display.scores);
    for (const [screen, badge] of this.badges) {
      const seat = (screen + this.viewer) % 4;
      badge.setTurn(this.display.phase === 'inHand' && this.display.turn === seat);
    }
  }

  /** Throws away what is on screen and redraws everything from `view`. */
  rebuild(view: PlayerView): void {
    this.display = fromView(view);
    this.render();
  }
}
