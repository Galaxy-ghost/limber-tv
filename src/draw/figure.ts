import type { Joints, Point } from '../core/body.ts'
import { seatHeight } from '../core/seat.ts'
import type { Prop } from '../core/types.ts'
import { hand } from '../view/hand.ts'

export interface Skin {
  left: string
  right: string
  shirt: string
  face: string
  shoe: string
  limbWidth: number
  torsoWidth: number
  seated: boolean
  prop: Prop
}

export const neutral: Skin = {
  left: '#006f77',
  right: '#be4a27',
  shirt: '#304767',
  face: '#e6ad7b',
  shoe: '#192e43',
  limbWidth: 1,
  torsoWidth: 1,
  seated: false,
  prop: 'none',
}

type Canvas = CanvasRenderingContext2D

function disk(ctx: Canvas, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, 2 * Math.PI)
  ctx.fill()
}

function capsule(ctx: Canvas, a: Point, b: Point, ar: number, br: number, color: string) {
  const x = b.x - a.x,
    y = b.y - a.y
  const d = Math.sqrt(x * x + y * y)
  if (d <= Math.abs(ar - br)) {
    const center = ar > br ? a : b
    disk(ctx, center.x, center.y, Math.max(ar, br), color)
    return
  }
  const angle = Math.atan2(y, x),
    normal = Math.acos((ar - br) / d)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(a.x, a.y, ar, angle + normal, angle - normal)
  ctx.arc(b.x, b.y, br, angle - normal, angle + normal)
  ctx.closePath()
  ctx.fill()
}

function stool(ctx: Canvas, p: Point) {
  const unit = p.r,
    y = p.y - seatHeight * unit
  ctx.fillStyle = '#83664f'
  for (const sign of [-1, 1])
    ctx.fillRect(p.x + (sign * 0.21 - 0.022) * unit, y, 0.044 * unit, seatHeight * unit)
  ctx.fillStyle = '#b28759'
  ctx.fillRect(p.x - 0.25 * unit, y, 0.5 * unit, 0.052 * unit)
}

function accessory(ctx: Canvas, p: Point, prop: Prop) {
  const r = p.r
  ctx.fillStyle = '#edac28'
  ctx.beginPath()
  ctx.moveTo(p.x, p.y)
  if (prop === 'fan') {
    ctx.arc(p.x, p.y, 4 * r, -2.7, -0.44)
  } else {
    ctx.lineTo(p.x + 1.55 * r, p.y + 2 * r)
    ctx.lineTo(p.x, p.y + 3.7 * r)
    ctx.lineTo(p.x - 1.55 * r, p.y + 2 * r)
  }
  ctx.closePath()
  ctx.fill()
}

function inset(a: Point, b: Point, t: number) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, r: a.r }
}

interface Part {
  a: Point
  b: Point
  color: string
  width: number
  depth: number
}

export function figure(ctx: Canvas, body: Joints, skin: Skin) {
  const parts: Part[] = []
  function add(a: Point, b: Point, color: string, width: number, bias: number) {
    parts.push({ a, b, color, width, depth: (a.z + b.z) * 0.5 + bias })
  }

  ctx.save()
  if (skin.seated) stool(ctx, body.floor)
  add(inset(body.pelvis, body.waist, 0.3), body.waist, skin.shirt, skin.torsoWidth, 0)
  add(body.waist, inset(body.chest, body.waist, 0.38), skin.shirt, skin.torsoWidth, 0)
  add(body.L.shoulder, body.R.shoulder, skin.shirt, 1.14, -0.01)
  add(body.neck, body.head, skin.face, 0.75, -0.01)
  add(body.head, body.head, skin.face, 1, skin.prop === 'dumbbell' ? Infinity : 0.04)
  for (const side of ['L', 'R'] as const) {
    const l = body[side],
      color = side === 'L' ? skin.left : skin.right
    add(l.hip, l.knee, color, skin.limbWidth, -0.015)
    add(l.knee, l.ankle, color, skin.limbWidth, 0)
    add(l.heel, l.toe, skin.shoe, 1, 0.01)
    add(l.shoulder, l.elbow, color, skin.limbWidth, 0.015)
    add(l.elbow, l.hand, color, skin.limbWidth * 0.85, 0.025)
    const near = Math.max(0.035, (l.elbow.z - l.hand.z) * 0.5 + 0.03)
    if (skin.prop === 'dumbbell') {
      add(l.hand, l.hand, skin.face, 1, near)
      continue
    }
    const closed = l.grip === 'fist' || l.grip === 'paw'
    // Light palm, dark back: a turned hand has to be readable on a contact sheet.
    const flesh = l.palm.z > l.hand.z ? '#f6cfa6' : '#c98a55'
    add(l.hand, closed ? l.hand : inset(l.hand, l.tip, 0.85), flesh, closed ? 1.2 : 0.8, near)
    add(l.hand, l.thumb, closed ? flesh : '#a65f35', 0.45, near + (l.thumb.z > l.hand.z ? 0.002 : -0.002))
  }
  parts.sort((a, b) => a.depth - b.depth)
  for (const { a, b, width, color } of parts) {
    if (skin.prop === 'dumbbell' && (a === body.L.hand || a === body.R.hand)) {
      hand(ctx, a === body.L.hand ? body.L : body.R, null, skin.shoe, 0.6, true)
      continue
    }
    if (a === body.R.hand && skin.prop !== 'none') accessory(ctx, a, skin.prop)
    if (a === body.L.hand && skin.prop === 'kerchief') accessory(ctx, a, skin.prop)
    capsule(ctx, a, b, a.r * width, b.r * width, color)
    if (a === body.head && body.nose.z >= a.z) {
      const nose = body.nose
      disk(ctx, nose.x, nose.y, nose.r, '#b5714c')
      for (const sign of [-1, 1]) {
        const x = nose.x + sign * a.r * 0.36
        if (Math.abs(x - a.x) < a.r * 0.9) disk(ctx, x, nose.y - 0.24 * a.r, 0.087 * a.r, skin.shoe)
      }
    }
  }
  ctx.restore()
}
