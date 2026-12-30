/** Paths and small bitmaps cut from flat colour. Angles in radians, sizes in the units of the canvas. */
export type Canvas = CanvasRenderingContext2D

export const turn = Math.PI * 2

export function sheet(width: number, height: number): Canvas {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil(width))
  canvas.height = Math.max(1, Math.ceil(height))
  return canvas.getContext('2d') as Canvas
}

export function mix(a: number, b: number, t: number) {
  return a + (b - a) * t
}

export function clamp(t: number) {
  return Math.max(0, Math.min(1, t))
}

/** 0 to 1 while t runs from a to b, slow at both ends. */
export function ramp(a: number, b: number, t: number) {
  const x = clamp((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}

export function dot(ctx: Canvas, x: number, y: number, r: number) {
  ctx.moveTo(x + r, y)
  ctx.arc(x, y, r, 0, turn)
}

/** A strip with round ends. All paths here run the same way, so several make one piece under a single fill. */
export function capsule(ctx: Canvas, ax: number, ay: number, ar: number, bx: number, by: number, br: number) {
  const dx = bx - ax,
    dy = by - ay
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d <= Math.abs(ar - br)) {
    if (ar > br) dot(ctx, ax, ay, ar)
    else dot(ctx, bx, by, br)
    return
  }
  const angle = Math.atan2(dy, dx),
    side = Math.acos((ar - br) / d)
  ctx.moveTo(ax + Math.cos(angle + side) * ar, ay + Math.sin(angle + side) * ar)
  ctx.arc(ax, ay, ar, angle + side, angle - side + turn)
  ctx.arc(bx, by, br, angle - side, angle + side)
  ctx.closePath()
}

/** A cloth tube: round at the joint, cut straight at the cuff. `mouth` opens the cuff toward the viewer, 0 to 1. */
export function tube(
  ctx: Canvas,
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
  mouth: number,
) {
  const angle = Math.atan2(by - ay, bx - ax)
  const nx = -Math.sin(angle) * br,
    ny = Math.cos(angle) * br
  ctx.moveTo(ax - Math.sin(angle) * ar, ay + Math.cos(angle) * ar)
  ctx.arc(ax, ay, ar, angle + Math.PI / 2, angle + Math.PI * 1.5)
  ctx.lineTo(bx - nx, by - ny)
  ctx.lineTo(bx + nx, by + ny)
  ctx.closePath()
  if (mouth < 0.05) return
  ctx.moveTo(bx + Math.cos(angle) * br * mouth, by + Math.sin(angle) * br * mouth)
  ctx.ellipse(bx, by, br * mouth, br, angle, 0, turn)
}

/**
 * One notched petal along the x axis. `open` 0 is a bud, 1 is full. It grows out of its foot, so a wider
 * petal always covers a narrower one and nothing has to be wiped while it opens.
 */
export function petal(ctx: Canvas, r: number, open: number, wide: number) {
  const k = mix(0.16, 1, open)
  const foot = 0.2 * r
  const w = 0.265 * r * k * wide,
    x50 = foot + 0.3 * r * k,
    x72 = foot + 0.52 * r * k,
    x90 = foot + 0.7 * r * k,
    x98 = foot + 0.785 * r * k,
    x100 = foot + 0.8 * r * k
  ctx.moveTo(foot, 0)
  ctx.quadraticCurveTo(x50, -w * 0.72, x72, -w)
  ctx.quadraticCurveTo(x100, -w * 1.02, x100, -w * 0.42)
  ctx.quadraticCurveTo(x98, -w * 0.12, x90, 0)
  ctx.quadraticCurveTo(x98, w * 0.12, x100, w * 0.42)
  ctx.quadraticCurveTo(x100, w * 1.02, x72, w)
  ctx.quadraticCurveTo(x50, w * 0.72, foot, 0)
  ctx.closePath()
}

/** The first petal stands just right of twelve o'clock, like the first hour on a clock. */
export function petalAngle(index: number) {
  return ((index + 0.5) / 8) * turn - turn / 4
}

/** Eight petals round the origin as one path. */
export function corolla(ctx: Canvas, r: number, offset: number, open: number, wide: number) {
  for (let i = 0; i < 8; i++) {
    const angle = petalAngle(i + offset)
    ctx.rotate(angle)
    petal(ctx, r, open, wide)
    ctx.rotate(-angle)
  }
}

export type Petals = readonly [outer: string, inner: string, heart: string]

export function flower(ctx: Canvas, r: number, colours: Petals) {
  ctx.fillStyle = colours[0]
  ctx.beginPath()
  corolla(ctx, r, 0, 1, 1)
  ctx.fill()
  ctx.fillStyle = colours[1]
  ctx.beginPath()
  corolla(ctx, r * 0.56, 0.5, 1, 0.92)
  ctx.fill()
  ctx.fillStyle = colours[2]
  ctx.beginPath()
  dot(ctx, 0, 0, r * 0.15)
  ctx.fill()
}

/** A seaweed frond after Matisse, growing up from the origin. */
export function frond(ctx: Canvas, length: number, colour: string) {
  ctx.fillStyle = colour
  ctx.beginPath()
  capsule(ctx, 0, 0, length * 0.03, 0, -length * 0.9, length * 0.05)
  for (let i = 0; i < 4; i++) {
    const y = -length * (0.2 + i * 0.2),
      reach = length * (0.3 - i * 0.045)
    for (const side of [-1, 1])
      capsule(ctx, 0, y, length * 0.035, side * reach, y - reach * 0.75, length * 0.075)
  }
  capsule(ctx, 0, -length * 0.8, length * 0.05, 0, -length, length * 0.07)
  ctx.fill()
}

const blossoms: Record<string, HTMLCanvasElement> = {}

/** A printed flower as a bitmap, its centre in the middle. */
export function blossom(r: number, colours: Petals): HTMLCanvasElement {
  const size = Math.ceil(r)
  const key = `${size} ${colours.join()}`
  const known = blossoms[key]
  if (known) return known
  const ctx = sheet(size * 2 + 2, size * 2 + 2)
  ctx.translate(size + 1, size + 1)
  flower(ctx, size, colours)
  blossoms[key] = ctx.canvas
  return ctx.canvas
}
