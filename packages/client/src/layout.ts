import type { Rank, Seat, Suit } from '@buraco/engine';

export const STAGE = { width: 1280, height: 720 } as const;
export const CARD_BACK_KEY = 'card-back';
/** Logical card size in stage pixels at scale 1 (the textures are baked at TEXTURE_SCALE times this). */
export const CARD_SIZE = { width: 96, height: 136 } as const;
/** Card textures are baked at 2x and displayed scaled down (smoother downscaling). */
export const TEXTURE_SCALE = 2;
/** Transparent margin (logical px) around the card inside each texture, so the texture itself anti-aliases the outer edge. */
export const CARD_PAD = 1;
export const SHADOW_KEY = 'pile-shadow';
/** Extra room (logical px) around the card in the soft pile-shadow texture. */
export const SHADOW_MARGIN = 12;

/** Meld cards: small, overlapped in a row. Sizes are display px. */
export const MELD = { cardWidth: 44, cardHeight: 62, step: 14, slotGap: 24, rowGap: 8, perLine: 4, maxCards: 14 } as const;

/** Display scales (they include the 1/TEXTURE_SCALE factor). */
export const SCALE = {
  hand: 1 / TEXTURE_SCALE,
  side: 0.85 / TEXTURE_SCALE,
  table: 0.9 / TEXTURE_SCALE,
  morto: 0.7 / TEXTURE_SCALE,
  meld: MELD.cardWidth / (CARD_SIZE.width * TEXTURE_SCALE),
} as const;

export interface Point {
  x: number;
  y: number;
}

export interface Placement extends Point {
  angle: number;
}

/** Display scale of a card in `seat`'s hand: the player's own hand is larger than the opponents'. */
export function handScale(seat: Seat): number {
  return seat === 0 ? SCALE.hand : SCALE.side;
}

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

/** `offset` rotated by `angleDeg` degrees around the origin. */
export function rotate(offset: Point, angleDeg: number): Point {
  const rad = toRadians(angleDeg);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return { x: offset.x * cos - offset.y * sin, y: offset.x * sin + offset.y * cos };
}

/** Texture key by value; sprites are per Card.id (two 7 of hearts share a texture, not a sprite). */
export function cardTextureKey(card: { rank: Rank; suit: Suit }): string {
  return `card-${card.rank}-${card.suit}`;
}

/** Player's hand: x range of the fan centres and baseline. */
export const HAND = { x: 640, y: 636, minX: 40, maxX: 1240, maxSpacing: 70, arc: 10, maxTilt: 20 } as const;

const ANCHORS: Record<Seat, Placement> = {
  0: { x: HAND.x, y: HAND.y, angle: 0 },
  1: { x: 1220, y: 360, angle: -90 },
  2: { x: 640, y: 80, angle: 180 },
  3: { x: 60, y: 360, angle: 90 },
};

export function seatAnchor(seat: Seat): Placement {
  return { ...ANCHORS[seat] };
}

/** Spacing between neighbouring cards of the player's fan: up to 70 px, shrinking so the fan fits in [40, 1240]. */
export function handSpacing(count: number): number {
  if (count <= 1) return HAND.maxSpacing;
  return Math.min(HAND.maxSpacing, (HAND.maxX - HAND.minX) / (count - 1));
}

/** The player's hand: a fan centred on x=640 with adaptive spacing (60 cards still fit). */
export function handCardPositions(count: number): Placement[] {
  const spacing = handSpacing(count);
  const half = Math.max(1, (count - 1) / 2);
  const tilt = Math.min(3, HAND.maxTilt / half);
  const out: Placement[] = [];
  for (let i = 0; i < count; i++) {
    const t = i - (count - 1) / 2;
    const u = t / half;
    out.push({ x: HAND.x + t * spacing, y: HAND.y + u * u * HAND.arc, angle: t * tilt });
  }
  return out;
}

/** An opponent's compact fan (face-down), along the seat's own axis; side seats are vertical. */
export function opponentHandPositions(seat: Seat, count: number): Placement[] {
  if (seat === 0) return handCardPositions(count);
  const a = ANCHORS[seat];
  const room = seat === 2 ? 500 : 340;
  const spacing = count <= 1 ? 22 : Math.min(22, room / (count - 1));
  const rad = toRadians(a.angle);
  const out: Placement[] = [];
  for (let i = 0; i < count; i++) {
    const t = i - (count - 1) / 2;
    out.push({ x: a.x + Math.cos(rad) * t * spacing, y: a.y + Math.sin(rad) * t * spacing, angle: a.angle });
  }
  return out;
}

/** Face-down stock and the discard pile, side by side at the table centre. */
export const stockPos: Point = { x: 590, y: 350 };
export const discardPos: Point = { x: 720, y: 350 };

/** The dead hands (mortos) still on the table, lying rotated to the left of the stock. */
export function mortoPositions(pilesLeft: number): Placement[] {
  const out: Placement[] = [];
  for (let i = 0; i < Math.max(0, Math.min(2, pilesLeft)); i++) out.push({ x: 380 + i * 100, y: 350, angle: 90 });
  return out;
}

const MELD_X0 = 140;
const MELD_SLOT = MELD.step * (MELD.maxCards - 1) + MELD.cardWidth + MELD.slotGap;
const MINE_BOTTOM = 552;
const THEIRS_TOP = 150;

/**
 * Top-left of a meld's row of overlapped cards. Melds fill slots of fixed width (room for a 14-card meld),
 * `MELD.perLine` per line; the player's team grows upward from just above the hand, the opponents downward from the top.
 */
export function meldRowPosition(team: 'mine' | 'theirs', index: number, _cardCount: number): Point {
  const col = index % MELD.perLine;
  const row = Math.floor(index / MELD.perLine);
  const pitch = MELD.cardHeight + MELD.rowGap;
  const x = MELD_X0 + col * MELD_SLOT;
  const y = team === 'mine' ? MINE_BOTTOM - MELD.cardHeight - row * pitch : THEIRS_TOP + row * pitch;
  return { x, y };
}

/** Badge (avatar + name) position for each seat, kept clear of the table centre. */
const BADGES: Record<Seat, Point> = {
  0: { x: 1180, y: 590 },
  1: { x: 1220, y: 130 },
  2: { x: 1000, y: 70 },
  3: { x: 60, y: 130 },
};

export function badgePosition(seat: Seat): Point {
  return { ...BADGES[seat] };
}
