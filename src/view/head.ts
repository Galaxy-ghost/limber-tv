import { type Canvas, capsule, dot, flower, sheet } from './cut.ts'
import { ink } from './dye.ts'
import type { Hair, Outfit } from './wardrobe.ts'

/**
 * A head is drawn once in its own units, a face about 140 wide with its middle at the origin, and kept as
 * three bitmaps, so that hair, face and features can slide over each other when the head turns.
 */
export const skin = '#ffc49c'
const lip = '#b3123a',
  cheek = '#ffa08c',
  earShade = '#ef9c78'

/** The part of a head each bitmap covers. Tight, because every transparent pixel is blended on every frame. */
export interface Patch {
  image: HTMLCanvasElement
  x: number
  y: number
  width: number
  height: number
}

type Strip = readonly [ax: number, ay: number, ar: number, bx: number, by: number, br: number]

function round(x: number, y: number, r: number): Strip {
  return [x, y, r, x, y, r]
}

const curls: Strip[] = []
for (let i = 0; i < 9; i++) {
  const angle = -0.35 + (i / 8) * (Math.PI + 0.7)
  curls.push(round(Math.cos(angle) * 68, -18 - Math.sin(angle) * 64, 35))
}

const behind: Readonly<Record<Hair, readonly Strip[]>> = {
  perm: curls,
  short: [round(0, -30, 80)],
  bun: [round(0, -26, 80), round(0, -122, 38)],
  bob: [round(0, -26, 82), [-48, -20, 34, -62, 44, 28], [48, -20, 34, 62, 44, 28]],
  tails: [round(0, -26, 80), [-84, 10, 24, -100, 104, 17], [84, 10, 24, 100, 104, 17]],
}
const infront: Readonly<Record<Hair, readonly Strip[]>> = {
  perm: [
    [-40, -66, 26, -10, -76, 26],
    [10, -76, 26, 42, -64, 26],
  ],
  short: [
    [-50, -66, 18, 20, -78, 18],
    [20, -78, 18, 54, -60, 18],
  ],
  bun: [],
  bob: [
    [-50, -54, 26, 0, -72, 30],
    [0, -72, 30, 50, -54, 26],
  ],
  tails: [],
}
const cap: readonly Strip[] = [
  [-50, -72, 32, 50, -76, 34],
  [-6, -78, 42, 30, -84, 40],
]
const face: Strip = [0, -22, 70, 0, 34, 50]

function strips(ctx: Canvas, list: readonly Strip[], grow: number) {
  for (const [ax, ay, ar, bx, by, br] of list) capsule(ctx, ax, ay, ar + grow, bx, by, br + grow)
}

export interface Head {
  hair: Patch
  face: Patch
  features: Patch
  front: Patch
}

function patch(
  scale: number,
  x: number,
  y: number,
  width: number,
  height: number,
  draw: (ctx: Canvas) => void,
) {
  const ctx = sheet(width * scale, height * scale)
  ctx.scale(scale, scale)
  ctx.translate(-x, -y)
  draw(ctx)
  return { image: ctx.canvas, x, y, width, height }
}

function drawHair(ctx: Canvas, outfit: Outfit) {
  ctx.fillStyle = outfit.hairColour
  ctx.beginPath()
  strips(ctx, behind[outfit.hair], 0)
  ctx.fill()
}

function drawFace(ctx: Canvas) {
  ctx.fillStyle = skin
  ctx.beginPath()
  strips(ctx, [face], 0)
  ctx.fill()
}

function drawFeatures(ctx: Canvas) {
  ctx.fillStyle = cheek
  ctx.beginPath()
  dot(ctx, -42, 24, 13)
  dot(ctx, 42, 24, 13)
  ctx.fill()
  // Brow and nose are one cut, as Matisse drew them.
  ctx.strokeStyle = ink
  ctx.lineWidth = 8
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(-46, -24)
  ctx.quadraticCurveTo(-28, -38, -9, -24)
  ctx.quadraticCurveTo(-4, -4, -13, 20)
  ctx.lineTo(5, 22)
  ctx.moveTo(14, -26)
  ctx.quadraticCurveTo(30, -38, 46, -24)
  ctx.stroke()
  ctx.fillStyle = ink
  ctx.beginPath()
  for (const x of [-29, 30]) {
    ctx.moveTo(x - 17, -2)
    ctx.quadraticCurveTo(x, -20, x + 17, -2)
    ctx.quadraticCurveTo(x, -9, x - 17, -2)
  }
  ctx.fill()
  ctx.fillStyle = lip
  ctx.beginPath()
  ctx.moveTo(-24, 38)
  ctx.quadraticCurveTo(-8, 34, 0, 39)
  ctx.quadraticCurveTo(8, 34, 24, 38)
  ctx.quadraticCurveTo(2, 70, -24, 38)
  ctx.fill()
}

function drawFront(ctx: Canvas, outfit: Outfit) {
  ctx.fillStyle = outfit.hairColour
  ctx.beginPath()
  strips(ctx, infront[outfit.hair], 0)
  if (!infront[outfit.hair].length) {
    ctx.moveTo(-74, -22)
    ctx.quadraticCurveTo(-34, -34, 0, -82)
    ctx.quadraticCurveTo(34, -34, 74, -22)
    ctx.bezierCurveTo(82, -62, 48, -102, 0, -102)
    ctx.bezierCurveTo(-48, -102, -82, -62, -74, -22)
  }
  ctx.fill()
  if (outfit.cap) {
    ctx.fillStyle = outfit.cap
    ctx.beginPath()
    strips(ctx, cap, 0)
    ctx.fill()
    ctx.fillStyle = '#dcd8ec'
    ctx.beginPath()
    capsule(ctx, -62, -48, 9, 62, -48, 9)
    ctx.fill()
  }
  if (!outfit.bloom) return
  ctx.translate(62, -76)
  flower(ctx, 50, outfit.bloom)
}

export function head(outfit: Outfit, scale: number): Head {
  return {
    hair: patch(scale, -124, -164, 248, 290, (ctx) => drawHair(ctx, outfit)),
    face: patch(scale, -74, -94, 148, 180, drawFace),
    features: patch(scale, -58, -44, 116, 104, drawFeatures),
    front: patch(scale, -92, -132, 210, 124, (ctx) => drawFront(ctx, outfit)),
  }
}

/** The bare cloth left round the head. */
export function outline(ctx: Canvas, outfit: Outfit, grow: number) {
  strips(ctx, behind[outfit.hair], grow)
  if (outfit.cap) strips(ctx, cap, grow)
  if (outfit.bloom) dot(ctx, 62, -76, 50 + grow)
  const [ax, ay, ar, bx, by, br] = face
  capsule(ctx, ax, ay, ar + grow, bx, by, br + grow)
}

function place(ctx: Canvas, part: Patch, x: number, y: number, squeeze: number) {
  ctx.drawImage(part.image, x + part.x * squeeze, y + part.y, part.width * squeeze, part.height)
}

function ear(ctx: Canvas, x: number, y: number) {
  ctx.fillStyle = skin
  ctx.beginPath()
  dot(ctx, x, y, 15)
  ctx.fill()
  ctx.fillStyle = earShade
  ctx.beginPath()
  dot(ctx, x, y, 6)
  ctx.fill()
}

/** Units from the middle of the head to the tip of the nose and to an ear. */
const noseReach = 66,
  earReach = 70

/**
 * The head seen from the front. `x` and `y` say where the nose has gone, in units. What lies in front of the
 * middle goes with it, what lies behind goes the other way, and the ear on the open side comes round to us.
 */
export function drawHead(ctx: Canvas, parts: Head, x: number, y: number) {
  const sine = Math.max(-1, Math.min(1, x / noseReach))
  const across = earReach * Math.sqrt(1 - sine * sine)
  const level = -y * 0.4
  const open = x < 0 ? 1 : -1
  place(ctx, parts.hair, -x * 0.2, -y * 0.2, 1)
  ear(ctx, -open * across, level)
  place(ctx, parts.face, x * 0.1, y * 0.1, 1)
  ear(ctx, open * across, level)
  place(ctx, parts.features, x * 0.74, y * 0.8, 1 - Math.abs(x) * 0.0065)
  place(ctx, parts.front, x * 0.24, y * 0.3, 1 - Math.abs(x) * 0.001)
}
