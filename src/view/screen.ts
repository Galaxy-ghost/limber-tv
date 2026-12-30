import { blossom, type Canvas, capsule, dot, mix, turn } from './cut.ts'
import { type Dye, hot, red, white, yolk } from './dye.ts'

const bamboo = '#e0a94a',
  rays = '#ffe9a8'

/** A cotton sheet hung between two poles, the open-air cinema everyone of this age once carried a stool to. */
export function cottonSheet(
  ctx: Canvas,
  x: number,
  y: number,
  width: number,
  height: number,
  ground: number,
  title: boolean,
) {
  const m = width * 0.012,
    sag = height * 0.022
  const left = x - width * 0.045,
    right = x + width * 1.045
  ctx.fillStyle = bamboo
  ctx.beginPath()
  capsule(ctx, left, y - height * 0.09, m, left - m, ground, m * 1.3)
  capsule(ctx, right, y - height * 0.09, m, right + m, ground, m * 1.3)
  ctx.fill()
  ctx.strokeStyle = white
  ctx.lineWidth = m * 0.5
  ctx.beginPath()
  for (const [px, cx] of [
    [left, x],
    [right, x + width],
  ] as const) {
    ctx.moveTo(px, y - height * 0.03)
    ctx.lineTo(cx, y)
    ctx.moveTo(px, y + height * 1.06)
    ctx.lineTo(cx, y + height)
  }
  ctx.stroke()
  // Cloth hangs: the top edge sags between its cords and the bottom one more.
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.quadraticCurveTo(x + width / 2, y + sag, x + width, y)
  ctx.lineTo(x + width, y + height)
  ctx.quadraticCurveTo(x + width / 2, y + height + sag, x, y + height)
  ctx.closePath()
  ctx.fillStyle = white
  ctx.fill()
  if (!title) return
  ctx.save()
  ctx.beginPath()
  ctx.rect(x + 2 * m, y + sag + m, width - 4 * m, height - sag - 2 * m)
  ctx.clip()
  const cx = x + width / 2,
    cy = y + height * 0.52
  ctx.fillStyle = rays
  ctx.beginPath()
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.25) / 16) * turn,
      b = ((i + 0.75) / 16) * turn
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + Math.cos(a) * width, cy + Math.sin(a) * width)
    ctx.lineTo(cx + Math.cos(b) * width, cy + Math.sin(b) * width)
  }
  ctx.fill()
  ctx.restore()
  const flower = blossom(height * 0.31, [red, hot, yolk])
  ctx.drawImage(flower, cx - flower.width / 2, cy - flower.height / 2)
}

/** Backs of heads between us and the film: hair, bun, cap. Where they sit is composed, not random. */
const seats = [
  [0.03, 0.9, 0],
  [0.2, 1, 1],
  [0.36, 0.8, 2],
  [0.55, 1.05, 0],
  [0.71, 0.86, 1],
  [0.88, 1.02, 2],
  [1.04, 0.9, 0],
] as const

export function audience(ctx: Canvas, x: number, width: number, floor: number, size: number, dye: Dye) {
  ctx.fillStyle = dye.deep
  ctx.beginPath()
  for (const [at, tall, hair] of seats) {
    const cx = x + width * at,
      cy = floor - size * 1.5 * tall
    dot(ctx, cx, cy, size * 0.5)
    if (hair === 1) dot(ctx, cx, cy - size * 0.62, size * 0.23)
    if (hair === 2)
      capsule(
        ctx,
        cx - size * 0.34,
        cy - size * 0.3,
        size * 0.28,
        cx + size * 0.34,
        cy - size * 0.3,
        size * 0.28,
      )
    capsule(
      ctx,
      cx - size * 0.42,
      cy + size * 1.02,
      size * 0.4,
      cx + size * 0.42,
      cy + size * 1.02,
      size * 0.4,
    )
    ctx.rect(cx - size * 0.82, cy + size, size * 1.64, size * 2)
  }
  ctx.fill()
}

/** The projector's light, one flat wedge. */
export function beam(ctx: Canvas, x: number, y: number, width: number, height: number, floor: number) {
  ctx.fillStyle = 'rgba(255,255,255,0.09)'
  ctx.beginPath()
  ctx.moveTo(x + width * 0.45, floor)
  ctx.lineTo(x, y + height)
  ctx.lineTo(x, y)
  ctx.lineTo(x + width, y)
  ctx.lineTo(x + width, y + height)
  ctx.closePath()
  ctx.fill()
}

export function stars(ctx: Canvas, left: number, width: number, height: number) {
  ctx.fillStyle = white
  ctx.beginPath()
  for (let i = 0; i < 15; i++) {
    const x = (i * 0.6180339 + 0.07) % 1,
      y = (i * 0.7548776 + 0.02) % 1
    dot(ctx, left + x * (width - left), y * height, mix(2, 5, (i * 0.37) % 1))
  }
  ctx.fill()
}
