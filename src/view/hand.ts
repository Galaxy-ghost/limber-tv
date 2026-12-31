import type { Joints, Point } from '../core/body.ts'
import type { Hand } from '../core/types.ts'
import { type Canvas, capsule, clamp, turn } from './cut.ts'
import { sky, white, yolk } from './dye.ts'
import { skin } from './head.ts'

/**
 * A hand is a few strips laid out in its own space and seen through the projected joints, so that a bent
 * wrist, a turned palm and a hand coming at the viewer all follow from the skeleton. The unit is the length
 * from wrist to fingertip: f toward the fingers, t toward the thumb, n out of the palm.
 */
type Spot = readonly [f: number, t: number, n: number]
interface Finger {
  /** Joints from knuckle to tip. */
  bones: readonly Spot[]
  r: number
  /** Folded over the palm, where it needs its own bare line. */
  folded: boolean
}

function straight(...bones: Spot[]): Finger {
  return { bones, r: 0.104, folded: false }
}

function folded(...bones: Spot[]): Finger {
  return { bones, r: 0.108, folded: true }
}

const knuckles = [0.23, 0.08, -0.08, -0.22] as const
type Four = readonly [Finger, Finger, Finger, Finger]

function each(finger: (t: number, index: number) => Finger): Four {
  return knuckles.map(finger) as unknown as Four
}

const long: Four = each((t, i) => {
  const reach = [0.95, 1.02, 0.96, 0.82][i] ?? 1
  return straight([0.48, t, 0], [reach * 0.78, t * 1.22, 0.03], [reach, t * 1.42, 0.13])
})
const curled: Four = each((t) => folded([0.46, t, 0.04], [0.58, t, 0.2], [0.34, t * 0.92, 0.32]))
const hollow: Four = each((t) => folded([0.46, t, 0.02], [0.72, t, 0.22], [0.52, t * 0.9, 0.5]))
const [, middle, ring, little] = curled

/** The last finger is always the thumb. */
const shapes: Readonly<Record<Hand, readonly Finger[]>> = {
  open: [...long, straight([0.14, 0.17, 0], [0.34, 0.4, 0.02], [0.5, 0.5, 0.02])],
  fist: [...curled, folded([0.14, 0.24, 0.12], [0.36, 0.26, 0.36], [0.42, 0.02, 0.42])],
  hook: [
    ...each((t) => straight([0.46, t * 0.9, 0], [0.74, t * 0.55, 0.06], [1.04, t * 0.12, 0.2])),
    straight([0.16, 0.16, 0.05], [0.5, 0.22, 0.14], [0.9, 0.05, 0.24]),
  ],
  claw: [
    ...each((t) => straight([0.46, t * 1.1, 0], [0.8, t * 1.9, -0.06], [0.84, t * 2.15, 0.24])),
    straight([0.12, 0.18, 0], [0.32, 0.52, 0], [0.5, 0.62, 0.2]),
  ],
  archer: [
    straight([0.48, 0.24, 0], [1.04, 0.3, 0]),
    middle,
    ring,
    little,
    straight([0.12, 0.2, 0], [0.24, 0.5, 0], [0.3, 0.74, 0]),
  ],
  antler: [
    straight([0.48, 0.24, 0], [1.02, 0.42, 0]),
    middle,
    ring,
    straight([0.46, -0.24, 0], [0.94, -0.46, 0]),
    straight([0.12, 0.2, 0], [0.24, 0.5, 0], [0.32, 0.72, 0]),
  ],
  wing: [
    straight([0.48, 0.23, 0], [1.02, 0.4, -0.08]),
    folded([0.48, 0.08, 0.02], [0.92, 0.07, 0.36]),
    folded([0.48, -0.08, 0.02], [0.88, -0.09, 0.36]),
    straight([0.46, -0.22, 0], [0.92, -0.42, -0.08]),
    straight([0.14, 0.17, 0], [0.36, 0.26, 0.06], [0.52, 0.27, 0.08]),
  ],
  paw: [...hollow, folded([0.14, 0.24, 0.08], [0.3, 0.34, 0.28], [0.46, 0.26, 0.48])],
}

/** Hands are drawn a little large: they carry the instruction. */
export const large = 1.24
const palmSkin = '#ffe4d3',
  blush = '#ff9a86',
  crease = '#c9714f',
  gloveShade = '#a9b4ec'

const at = { x: 0, y: 0 }
/** The projected axes, in pixels per unit, and the pixels of one unit of thickness. */
const frame = { x: 0, y: 0, fx: 0, fy: 0, tx: 0, ty: 0, nx: 0, ny: 0, facing: 0, unit: 0 }

/** Units from the wrist to the thumb's end and to the palm's mark in the engine: 0.075 and 0.1 of 0.17 m. */
const thumbShare = 0.075 / 0.17,
  palmShare = 0.1 / 0.17

function seen([f, t, n]: Spot) {
  at.x = frame.x + f * frame.fx + t * frame.tx + n * frame.nx
  at.y = frame.y + f * frame.fy + t * frame.ty + n * frame.ny
}

function strip(ctx: Canvas, a: Spot, ar: number, b: Spot, br: number, grow: number) {
  seen(a)
  const { x, y } = at
  seen(b)
  capsule(ctx, x, y, ar * frame.unit + grow, at.x, at.y, br * frame.unit + grow)
}

function finger(ctx: Canvas, { bones, r }: Finger, grow: number) {
  for (let i = 1; i < bones.length; i++)
    strip(
      ctx,
      bones[i - 1] as Spot,
      r * 1.06,
      bones[i] as Spot,
      r * (i === bones.length - 1 ? 0.82 : 1),
      grow,
    )
}

const heel: readonly (readonly [Spot, Spot])[] = [
  [
    [0.1, 0.06, 0],
    [0.42, 0.17, 0],
  ],
  [
    [0.1, -0.06, 0],
    [0.4, -0.15, 0],
  ],
]

function fill(ctx: Canvas, colour: string) {
  ctx.fillStyle = colour
  ctx.fill()
}

function line(ctx: Canvas, a: Spot, b: Spot) {
  seen(a)
  ctx.moveTo(at.x, at.y)
  seen(b)
  ctx.lineTo(at.x, at.y)
}

/** Where the hand is and how it lies, for whatever it holds. Axes in pixels for one hand's length. */
export const held = { x: 0, y: 0, fx: 0, fy: 0, tx: 0, ty: 0, metre: 0 }

function look(wrist: Point, tip: Point, thumb: Point, palm: Point) {
  const m = wrist.r / 0.053
  frame.x = wrist.x
  frame.y = wrist.y
  const fx = tip.x - wrist.x,
    fy = tip.y - wrist.y
  frame.tx = ((thumb.x - wrist.x) / thumbShare - fx) * large
  frame.ty = ((thumb.y - wrist.y) / thumbShare - fy) * large
  frame.nx = ((palm.x - wrist.x) / palmShare) * large
  frame.ny = ((palm.y - wrist.y) / palmShare) * large
  frame.fx = fx * large
  frame.fy = fy * large
  frame.facing = (palm.z - wrist.z) / 0.1
  frame.unit = 0.17 * m * large
  held.x = wrist.x + frame.fx * 0.36
  held.y = wrist.y + frame.fy * 0.36
  held.fx = frame.fx
  held.fy = frame.fy
  held.tx = frame.tx
  held.ty = frame.ty
  held.metre = m
}

export function hand(
  ctx: Canvas,
  limb: Joints['L'],
  glove: string | null,
  water: string,
  gap: number,
  weighted: boolean,
) {
  look(limb.hand, limb.tip, limb.thumb, limb.palm)
  // An open hand has put the weight down.
  if (!weighted || limb.grip !== 'fist') return fingersOf(ctx, limb.grip, glove, water, gap)

  // The bar runs across the knuckles. Seen end-on, its two plates become one round disk.
  const { x, y, tx, ty, metre } = held
  const span = Math.sqrt(tx * tx + ty * ty) / frame.unit
  const end = 0.14 * metre * span
  const radius = 0.063 * metre
  const half = radius * (1 - 0.44 * span)
  const angle = Math.atan2(ty, tx)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.beginPath()
  capsule(ctx, -end, 0, 0.021 * metre + gap, end, 0, 0.021 * metre + gap)
  for (const dx of [-end, end]) capsule(ctx, dx, half - radius, half + gap, dx, radius - half, half + gap)
  fill(ctx, water)
  ctx.fillStyle = white
  ctx.fillRect(-end, -0.021 * metre, end * 2, 0.042 * metre)
  ctx.restore()
  fingersOf(ctx, 'fist', glove, water, 0)

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  for (const dx of [-end, end]) {
    ctx.beginPath()
    capsule(ctx, dx, half - radius, half, dx, radius - half, half)
    fill(ctx, sky)
    ctx.beginPath()
    capsule(ctx, dx, half - radius, half * 0.66, dx, radius - half, half * 0.66)
    fill(ctx, '#164494')
    ctx.beginPath()
    ctx.arc(dx, 0, half * 0.38, 0, turn)
    fill(ctx, yolk)
  }
  ctx.restore()
}

function fingersOf(ctx: Canvas, grip: Hand, glove: string | null, water: string, gap: number) {
  const { facing, unit } = frame
  const fingers = shapes[grip]
  const palmUp = facing > 0
  const colour = glove || (palmUp ? palmSkin : skin)

  for (const grow of [gap, 0]) {
    ctx.beginPath()
    for (const [a, b] of heel) strip(ctx, a, 0.17, b, 0.17, grow)
    for (const one of fingers) finger(ctx, one, grow)
    fill(ctx, grow ? water : colour)
  }

  // Too small to carry more than its outline and its colour.
  if (unit < 12) return
  const shown = clamp((Math.abs(facing) - 0.12) * 3)
  const thin = Math.max(1, Math.min(gap * 0.5, unit * 0.055))
  if (palmUp && shown) {
    const closed = grip === 'fist' || grip === 'paw'
    if (!closed) {
      // The blush of an open palm. No back of a hand has it.
      ctx.save()
      ctx.transform(frame.fx, frame.fy, frame.tx, frame.ty, frame.x, frame.y)
      ctx.beginPath()
      ctx.ellipse(0.27, 0, 0.15 * shown, 0.17 * shown, 0, 0, turn)
      ctx.restore()
      fill(ctx, glove ? gloveShade : blush)
    }
    if (grip === 'paw') {
      ctx.beginPath()
      strip(ctx, [0.3, 0.16, 0.3], 0.09, [0.3, -0.16, 0.3], 0.09, 0)
      fill(ctx, glove ? gloveShade : crease)
    }
    for (const one of fingers) {
      if (!one.folded) continue
      ctx.beginPath()
      finger(ctx, one, thin)
      fill(ctx, glove ? gloveShade : crease)
      ctx.beginPath()
      finger(ctx, one, 0)
      fill(ctx, colour)
    }
    return
  }
  if (!shown) return
  // The back: the lines between the knuckles, or the three darts of a glove.
  ctx.strokeStyle = glove ? gloveShade : crease
  ctx.lineWidth = unit * 0.05
  ctx.lineCap = 'round'
  ctx.beginPath()
  const long = grip === 'fist' || grip === 'paw' ? 0.6 : 0.58
  for (const t of [0.155, 0, -0.15]) line(ctx, [0.36, t * 0.9, 0], [long, t * 1.1, 0])
  ctx.stroke()
}
