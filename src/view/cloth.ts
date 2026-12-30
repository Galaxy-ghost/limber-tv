import type { Stop } from '../app/model.ts'
import type { Lang } from '../i18n/types.ts'
import { type Composition, type Stage, spot } from './compose.ts'
import {
  blossom,
  type Canvas,
  corolla,
  dot,
  frond,
  mix,
  type Petals,
  petal,
  petalAngle,
  ramp,
  turn,
} from './cut.ts'
import { type Dye, hot, leaf, pink, red, sky, white, yolk } from './dye.ts'
import { families } from './fit.ts'
import { audience, beam, cottonSheet, stars } from './screen.ts'

/** The still layer: cloth, unprinted petals, day flowers. Painted when something in it changes, then left alone. */
export interface Picture {
  width: number
  height: number
  made: Composition
  stage: Stage
  lang: Lang
  dye: Dye
  /** While a new dye spreads: the cloth under it and how far it has come, 0 to 1. */
  under: Dye | null
  spread: number
  stops: readonly Stop[]
  position: number
  days: number
  progress: { done: number; total: number } | null
  /** Seconds since the finish, or -1 when nothing has been finished. */
  since: number
}

/** x and y share of the screen from the stop's own middle, radius, fronds. The left stays plain cloth. */
type Bed = readonly (readonly [x: number, y: number, r: number, leaves: number])[]
const wideBed: Bed = [
  [0.345, -0.02, 196, 2],
  [0.135, 1.03, 128, 1],
  [0.235, -0.01, 92, 0],
  [0.05, 1.045, 72, 0],
]
const tallBed: Bed = [
  [0.4, 0.02, 180, 1],
  [0.47, 0.485, 104, 1],
  [0.18, -0.005, 90, 0],
  [0.38, 0.512, 56, 0],
]
const palettes: readonly Petals[] = [
  [pink, hot, yolk],
  [white, pink, hot],
  [yolk, white, red],
  [hot, pink, white],
  [sky, white, yolk],
]

function wrapped(offset: number, count: number) {
  return ((((offset + count / 2) % count) + count) % count) - count / 2
}

function sprig(
  ctx: Canvas,
  x: number,
  y: number,
  r: number,
  leaves: number,
  colours: Petals | null,
  dye: Dye,
) {
  for (let i = 0; i < leaves; i++) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(y < 0 ? 2.25 + i * 1.9 : 0.95 - i * 1.9)
    frond(ctx, r * 1.7, colours ? leaf : dye.deep)
    ctx.restore()
  }
  if (colours) {
    const flower = blossom(r, colours)
    ctx.drawImage(flower, x - flower.width / 2, y - flower.height / 2)
    return
  }
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = dye.deep
  ctx.beginPath()
  corolla(ctx, r, 0, 1, 1)
  ctx.fill()
  ctx.restore()
}

/** One flower comes into print for every day danced, first one on every stop, then the next round. */
function beds(ctx: Canvas, p: Picture) {
  const { stops, position, days, stage, width, height } = p
  const bed = p.made.portrait ? tallBed : wideBed
  stops.forEach((_, stop) => {
    const shift = wrapped(stop - position, stops.length)
    if (Math.abs(shift) > 1.5) return
    // On the way out they draw back over the edge, so that none ever slides behind the words.
    const away = Math.max(1 - stage.crowd, ramp(0.02, 0.32, Math.abs(shift))) * height * 0.5
    bed.forEach(([x, y, r, leaves], i) => {
      const grown = days > i * stops.length + stop
      if (!grown && i > 1) return
      const px = width * (0.5 + x + shift * (p.made.portrait ? 1.4 : 1))
      if (px < -r * 1.5 || px > width + r * 2) return
      const py = y * height + (y > 0.3 ? away : -away)
      sprig(ctx, px, py, r, leaves, grown ? (palettes[(i * 2 + stop) % 5] as Petals) : null, p.dye)
    })
  })
}

/** An unprinted flower on the ground under every pair of feet. */
const at = { x: 0, y: 0, scale: 0 }
function ground(ctx: Canvas, p: Picture, colour: string) {
  const { stops, position, stage, made } = p
  if (stage.crowd <= 0) return
  ctx.fillStyle = colour
  stops.forEach((_, stop) => {
    const d = wrapped(stop - position, stops.length)
    if (Math.abs(d) < 0.001 || Math.abs(d) > made.row.seen + 1) return
    spot(made, d, at)
    ctx.save()
    ctx.translate(at.x + (d < 0 ? -1 : 1) * (1 - stage.crowd) * p.width * 0.7, at.y)
    ctx.scale(1, 0.24)
    ctx.beginPath()
    corolla(ctx, at.scale * 0.72, 0, 1, 1)
    dot(ctx, 0, 0, at.scale * 0.24)
    ctx.fill()
    ctx.restore()
  })
}

/** Where a numeral stands in its petal, clear of the coach's hands and feet. */
export function numeral(index: number, r: number, out: { x: number; y: number }) {
  const angle = petalAngle(index)
  const upright = Math.abs(Math.sin(angle)) > 0.7
  out.x = Math.cos(angle) * r * 0.74 * (upright ? 1.58 : 1.02)
  out.y = Math.sin(angle) * r * 0.74 * (upright ? 0.95 : 1)
}

const mark = { x: 0, y: 0 }
function great(ctx: Canvas, p: Picture, colour: string) {
  const { stage, stops, position, made } = p
  const d = stops.length ? wrapped(Math.round(position) - position, stops.length) : 0
  if (d && stage.crowd >= 1) return
  ctx.save()
  ctx.translate(stage.fx, stage.fy)
  ctx.scale(1, stage.flat)
  ctx.fillStyle = colour
  ctx.beginPath()
  corolla(ctx, stage.fr, 0, 1, stage.full)
  dot(ctx, 0, 0, stage.fr * 0.34)
  ctx.fill()
  ctx.restore()
  if (!made.numerals || stage.flat < 1) return
  ctx.fillStyle = white
  ctx.font = `900 74px ${families[p.lang]}`
  ctx.textAlign = 'center'
  for (let i = 0; i < 8; i++) {
    numeral(i, stage.fr, mark)
    ctx.fillText(String(i + 1), stage.fx + mark.x, stage.fy + mark.y + 27)
  }
}

/** Today's flower: petal after petal over the first seconds. */
export const bloomSeconds = 2
function today(ctx: Canvas, p: Picture) {
  const { stage, since } = p
  ctx.save()
  ctx.translate(stage.fx, stage.fy)
  for (const k of [0, 1, 2, 3, 4]) {
    ctx.save()
    ctx.rotate((k - 2) * 0.785 + (p.made.portrait ? 0 : 1.57))
    frond(ctx, stage.fr * mix(0.4, 1.16, ramp(0, 1, since - k * 0.08)), leaf)
    ctx.restore()
  }
  for (const [size, offset, colour] of [
    [1, 0, pink],
    [0.56, 0.5, hot],
  ] as const) {
    ctx.fillStyle = colour
    ctx.beginPath()
    for (let i = 0; i < 8; i++) {
      const open = ramp(0, 0.75, since - i * 0.12 - offset * 0.5)
      if (!open) continue
      const angle = petalAngle(i + offset)
      ctx.rotate(angle)
      petal(ctx, stage.fr * size, open, 1)
      ctx.rotate(-angle)
    }
    ctx.fill()
  }
  ctx.fillStyle = yolk
  ctx.beginPath()
  dot(ctx, 0, 0, stage.fr * 0.17 * ramp(0, 0.5, since))
  ctx.fill()
  ctx.restore()
}

function beads(ctx: Canvas, p: Picture) {
  const { beads: row } = p.made
  if (!row || !p.progress) return
  const { done, total } = p.progress
  const step = Math.min(66, row.width / Math.max(1, total))
  const r = Math.min(27, step * 0.46)
  const flower = blossom(r, [pink, hot, yolk])
  for (let i = 0; i < Math.floor(done); i++)
    ctx.drawImage(flower, row.x + (i + 0.5) * step - flower.width / 2, row.y - flower.height / 2)
  ctx.fillStyle = white
  ctx.beginPath()
  for (let i = Math.floor(done); i < total; i++)
    dot(ctx, row.x + (i + 0.5) * step, row.y, i === done ? 13 : 7)
  ctx.fill()
}

function night(ctx: Canvas, p: Picture) {
  const { screen, portrait } = p.made
  if (!screen) return
  const { x, y, width, height } = screen
  const floor = portrait ? y + height + 260 : p.height
  stars(ctx, portrait ? p.width * 0.5 : x - 90, p.width, portrait ? y : p.height * 0.9)
  if (!portrait) beam(ctx, x, y, width, height, floor)
  cottonSheet(ctx, x, y, width, height, floor + 20, !p.made.loaded)
  if (!portrait) audience(ctx, x, width, floor, 118, p.dye)
}

/** By this share of its spread the new dye lies under every dancer. */
export const covered = 0.18

export function paint(ctx: Canvas, p: Picture) {
  const { width, height, stage, under, spread } = p
  ctx.fillStyle = under ? under.base : p.dye.base
  ctx.fillRect(0, 0, width, height)
  // Shapes change dye once the new cloth has passed under them.
  const deep = under && spread < covered ? under.deep : p.dye.deep
  if (under) {
    const r = 60 + spread * Math.max(width, height) * 1.75
    ctx.save()
    ctx.translate(stage.x, stage.y - stage.scale)
    ctx.fillStyle = p.dye.base
    ctx.beginPath()
    corolla(ctx, r, 0, 1, 1.35)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(0, 0, r * 0.66, 0, turn)
    ctx.fill()
    ctx.restore()
  }
  night(ctx, p)
  ground(ctx, p, deep)
  if (!p.made.screen) great(ctx, p, deep)
  if (stage.crowd > 0) beds(ctx, p)
  if (p.since >= 0) today(ctx, p)
  beads(ctx, p)
}
