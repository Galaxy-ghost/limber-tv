import type { StopId } from '../app/model.ts'
import type { Joints, Point } from '../core/body.ts'
import { seatHeight } from '../core/seat.ts'
import type { Side } from '../core/types.ts'
import { blossom, type Canvas, capsule, clamp, dot, mix, ramp, sheet, tube, turn } from './cut.ts'
import { hot, sky, white, yolk } from './dye.ts'
import { type Head, head, outline, place, skin } from './head.ts'
import { type Outfit, outfits } from './wardrobe.ts'

/** Radii the engine gives its joints, in metres. Dividing by them yields pixels per metre at that depth. */
const shoulderR = 0.067,
  elbowR = 0.047,
  handR = 0.053,
  hipR = 0.087,
  kneeR = 0.068,
  ankleR = 0.043,
  headR = 0.113
const forearm = 0.32,
  shin = 0.4375
const fanReach = 0.37,
  kerchiefReach = 0.17
/** Metres of one unit of head.ts. */
const headUnit = 0.00168

interface Print {
  pattern: CanvasPattern
  /** Pixels per metre in the tile. */
  scale: number
}

/** Everything about one dancer that can be drawn ahead of time. */
export interface Dress {
  outfit: Outfit
  scale: number
  head: Head
  sleeve: Print
  trousers: Print
  fan: HTMLCanvasElement | null
}

/** Printed cotton: blossoms wider than the limb, running off its edges like real yardage. */
function printed(cloth: string, [petals, heart]: readonly [string, string], repeat: number, scale: number) {
  const size = Math.max(8, Math.round(repeat * scale))
  const ctx = sheet(size, size)
  ctx.fillStyle = cloth
  ctx.fillRect(0, 0, size, size)
  const r = size * 0.33
  for (const [cx, cy, spin] of [
    [0.25, 0.25, 0],
    [0.75, 0.75, 0.5],
  ] as const) {
    for (const x of [cx - 1, cx, cx + 1]) {
      for (const y of [cy - 1, cy, cy + 1]) {
        ctx.fillStyle = petals
        ctx.beginPath()
        for (let k = 0; k < 6; k++) {
          const angle = (k / 6) * turn + spin
          dot(ctx, x * size + Math.cos(angle) * r * 0.62, y * size + Math.sin(angle) * r * 0.62, r * 0.36)
        }
        ctx.fill()
        ctx.fillStyle = heart
        ctx.beginPath()
        dot(ctx, x * size, y * size, r * 0.27)
        ctx.fill()
      }
    }
  }
  return { pattern: ctx.createPattern(ctx.canvas, 'repeat') as CanvasPattern, scale: size / repeat }
}

const fanSpread = 1.18

/** A folding fan of eight ribs opening to the right of its pivot. */
function foldingFan(scale: number) {
  const r = fanReach * scale
  const ctx = sheet(r * 1.1, r * 2.1)
  ctx.translate(r * 0.05, r * 1.05)
  function leaf(from: number, to: number) {
    ctx.beginPath()
    for (let i = 0; i <= 16; i++) {
      const angle = mix(-fanSpread, fanSpread, i / 16)
      const reach = to * (i % 2 ? 0.955 : 1)
      ctx.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach)
    }
    for (let i = 16; i >= 0; i--) {
      const angle = mix(-fanSpread, fanSpread, i / 16)
      ctx.lineTo(Math.cos(angle) * from, Math.sin(angle) * from)
    }
    ctx.closePath()
    ctx.fill()
  }
  ctx.fillStyle = white
  leaf(0, r)
  ctx.fillStyle = hot
  leaf(r * 0.34, r * 0.86)
  ctx.strokeStyle = white
  ctx.lineWidth = r * 0.018
  ctx.beginPath()
  for (let i = 1; i < 16; i += 2) {
    const angle = mix(-fanSpread, fanSpread, i / 16)
    ctx.moveTo(Math.cos(angle) * r * 0.3, Math.sin(angle) * r * 0.3)
    ctx.lineTo(Math.cos(angle) * r * 0.86, Math.sin(angle) * r * 0.86)
  }
  ctx.stroke()
  for (const angle of [-0.62, 0.05, 0.72]) {
    const flower = blossom(r * 0.17, [white, yolk, hot])
    ctx.drawImage(
      flower,
      Math.cos(angle) * r * 0.62 - flower.width / 2,
      Math.sin(angle) * r * 0.62 - flower.height / 2,
    )
  }
  return ctx.canvas
}

const dresses: Record<string, Dress> = {}

/** Bitmaps are kept in steps of size, so a dancer who walks nearer does not repaint them each frame. */
export function dress(who: StopId | 'talk', wanted: number): Dress {
  const scale = 2 ** (Math.ceil(Math.log2(wanted) * 2) / 2)
  const key = `${who}${Math.round(scale)}`
  const known = dresses[key]
  if (known) return known
  const outfit = outfits[who]
  const made = {
    outfit,
    scale,
    head: head(outfit, headUnit * scale),
    sleeve: printed(outfit.sleeve, outfit.sleevePrint, 0.17, scale),
    trousers: printed(outfit.trousers, outfit.trouserPrint, 0.2, scale),
    fan: outfit.fan ? foldingFan(scale) : null,
  }
  dresses[key] = made
  return made
}

/** Fills the current path with cloth that follows the limb from a to b. */
function weave(ctx: Canvas, print: Print, a: Point, b: Point, metre: number, length: number) {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const k = metre / print.scale
  const along = Math.max(0.5, Math.min(1, Math.sqrt(dx * dx + dy * dy) / (length * metre)))
  ctx.save()
  ctx.translate(a.x, a.y)
  ctx.rotate(Math.atan2(dy, dx))
  ctx.scale(k * along, k)
  ctx.fillStyle = print.pattern
  ctx.fill()
  ctx.restore()
}

function fill(ctx: Canvas, colour: string) {
  ctx.fillStyle = colour
  ctx.fill()
}

function shoe(ctx: Canvas, body: Joints, side: Side, colour: string, water: string, gap: number) {
  const { heel, toe } = body[side]
  const m = heel.r / 0.047
  // Seen from the front a straight foot is a dot, so the toes are drawn a little further out.
  const out = (side === 'L' ? -0.31 : 0.31) * (body.R.hip.x - body.L.hip.x)
  ctx.beginPath()
  capsule(ctx, heel.x, heel.y - 0.012 * m, 0.057 * m + gap, toe.x + out, toe.y, 0.05 * m + gap)
  fill(ctx, water)
  ctx.beginPath()
  capsule(ctx, heel.x, heel.y - 0.012 * m, 0.057 * m, toe.x + out, toe.y, 0.05 * m)
  fill(ctx, colour)
}

function leg(ctx: Canvas, body: Joints, side: Side, wear: Dress, water: string, gap: number) {
  const { hip, knee, ankle } = body[side]
  const { outfit } = wear
  const mh = hip.r / hipR,
    mk = knee.r / kneeR,
    ma = ankle.r / ankleR
  const mouth = clamp(Math.abs(ankle.z - knee.z) / shin)
  const cx = mix(knee.x, ankle.x, 0.9),
    cy = mix(knee.y, ankle.y, 0.9)
  ctx.beginPath()
  capsule(ctx, knee.x, knee.y, 0.045 * mk + gap, ankle.x, ankle.y, 0.04 * ma + gap)
  fill(ctx, water)
  ctx.beginPath()
  capsule(ctx, knee.x, knee.y, 0.045 * mk, ankle.x, ankle.y, 0.04 * ma)
  fill(ctx, skin)
  shoe(ctx, body, side, outfit.shoe, water, gap)

  const h = 0.078 * mh,
    k = 0.083 * mk,
    c = outfit.ankle * ma
  ctx.beginPath()
  capsule(ctx, hip.x, hip.y, h + gap, knee.x, knee.y, k + gap)
  tube(ctx, knee.x, knee.y, k + gap, cx, cy, c + gap, mouth)
  // The bare line runs below the cuff too.
  capsule(ctx, cx, cy, c * 0.5 + gap, cx, cy, c * 0.5 + gap)
  fill(ctx, water)
  if (side === 'L') {
    ctx.beginPath()
    capsule(ctx, hip.x, hip.y, h, knee.x, knee.y, k)
    tube(ctx, knee.x, knee.y, k, cx, cy, c, mouth)
    fill(ctx, outfit.trousers)
  } else {
    ctx.beginPath()
    capsule(ctx, hip.x, hip.y, h, knee.x, knee.y, k)
    weave(ctx, wear.trousers, hip, knee, mh, shin)
    ctx.beginPath()
    tube(ctx, knee.x, knee.y, k, cx, cy, c, mouth)
    weave(ctx, wear.trousers, knee, ankle, mk, shin)
  }
  if (!outfit.stripe) return
  const out = side === 'L' ? -1 : 1
  ctx.strokeStyle = outfit.stripe
  ctx.lineWidth = 0.034 * mk
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(hip.x + out * h * 0.7, hip.y)
  ctx.lineTo(knee.x + out * k * 0.68, knee.y)
  ctx.lineTo(cx + out * c * 0.66, cy)
  ctx.stroke()
}

/** Where the last hand points and how big it is, for whatever it holds. */
const held = { x: 0, y: 0, angle: 0, size: 0 }

function hand(ctx: Canvas, body: Joints, side: Side, colour: string, water: string, gap: number) {
  const { elbow, hand: wrist, shoulder, grip } = body[side]
  const m = wrist.r / handR
  const inward = side === 'L' ? 1 : -1
  const reach = forearm * m
  const near = clamp((wrist.z - elbow.z) / forearm)
  // A forearm that points at the viewer has no direction on the screen: the hand then stands up.
  let x = (wrist.x - elbow.x) / reach,
    y = (wrist.y - elbow.y) / reach - near * 0.8
  // Hands above the head turn in and hold up the sky.
  const above = ramp(1.4, 2.6, (body.head.y - wrist.y) / body.head.r)
  const over = above * (1 - ramp(1.6, 3.2, Math.abs(wrist.x - body.head.x) / body.head.r))
  if (grip === 'open') x += inward * over * 1.7
  if (grip === 'hook') {
    const bent = Math.abs(x) > 0.35 ? Math.sign(x) : -inward
    const old = x
    x = -y * bent + x * 0.25
    y = old * bent + 0.25
  }
  const angle = Math.atan2(y, x)
  // The thumb is on the side of the head while the palm shows, and folds in front as the arm drops.
  const thumb = inward * (grip === 'open' ? mix(1, -0.55, ramp(0.25, 0.85, Math.sin(angle))) : 1)
  const u = 0.092 * m * (1 + 0.42 * clamp((wrist.z - shoulder.z) / 0.64))

  ctx.save()
  ctx.translate(wrist.x, wrist.y)
  ctx.rotate(angle)
  for (const grow of [gap, 0]) {
    ctx.beginPath()
    if (grip === 'open') {
      dot(ctx, u * 0.35, 0, u * 0.56 + grow)
      capsule(ctx, u * 0.4, -u * 0.34, u * 0.22 + grow, u * 1.38, -u * 0.56, u * 0.15 + grow)
      capsule(ctx, u * 0.4, -u * 0.12, u * 0.22 + grow, u * 1.62, -u * 0.19, u * 0.165 + grow)
      capsule(ctx, u * 0.4, u * 0.12, u * 0.22 + grow, u * 1.62, u * 0.19, u * 0.165 + grow)
      capsule(ctx, u * 0.4, u * 0.34, u * 0.22 + grow, u * 1.38, u * 0.56, u * 0.15 + grow)
      capsule(ctx, u * 0.15, u * 0.3 * thumb, u * 0.2 + grow, u * 0.72, u * 0.98 * thumb, u * 0.17 + grow)
    } else if (grip === 'fist') {
      dot(ctx, u * 0.36, 0, u * 0.66 + grow)
      for (let i = 0; i < 4; i++) dot(ctx, u * 0.86, u * (i - 1.5) * 0.34, u * 0.23 + grow)
      capsule(ctx, u * 0.1, u * 0.5 * thumb, u * 0.22 + grow, u * 0.62, u * 0.66 * thumb, u * 0.2 + grow)
    } else {
      capsule(ctx, 0, 0, u * 0.44 + grow, u * 0.8, 0, u * 0.36 + grow)
      capsule(ctx, u * 0.8, 0, u * 0.36 + grow, u * 1.6, 0, u * 0.1 + grow)
    }
    fill(ctx, grow ? water : colour)
  }
  if (grip === 'fist') {
    ctx.strokeStyle = water
    ctx.lineWidth = gap * 0.55
    ctx.lineCap = 'round'
    ctx.beginPath()
    for (let i = 0; i < 3; i++) {
      ctx.moveTo(u * 0.52, u * (i - 1) * 0.34)
      ctx.lineTo(u * 1.02, u * (i - 1) * 0.34)
    }
    ctx.stroke()
  }
  ctx.restore()
  held.x = wrist.x + Math.cos(angle) * u * 0.4
  held.y = wrist.y + Math.sin(angle) * u * 0.4
  held.angle = angle
  held.size = u
}

function props(
  ctx: Canvas,
  face: Point,
  side: Side,
  wear: Dress,
  metre: number,
  water: string,
  gap: number,
  now: number,
) {
  const { outfit, fan } = wear
  const { x, y, size } = held
  if (side === 'R' && fan) {
    const r = fanReach * metre
    // Held before the chest the fan opens down and out, so that it never covers the face.
    const close = ramp(0, 0.12, (y - face.y) / metre) * (1 - ramp(0.2, 0.55, Math.abs(x - face.x) / metre))
    const angle = Math.atan2(Math.sin(held.angle) + close * 2.2, Math.cos(held.angle) + close * 1.4)
    const k = metre / wear.scale
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.beginPath()
    ctx.moveTo(-gap, 0)
    ctx.arc(0, 0, r + gap, -fanSpread - 0.03, fanSpread + 0.03)
    ctx.closePath()
    fill(ctx, water)
    ctx.scale(k, k)
    ctx.drawImage(fan, -fanReach * wear.scale * 0.05, -fan.height / 2)
    ctx.restore()
  } else if (side === 'L' && outfit.kerchief) {
    const flower = blossom(kerchiefReach * wear.scale, [sky, white, yolk])
    const k = metre / wear.scale
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(now * 0.0022)
    ctx.beginPath()
    dot(ctx, 0, 0, kerchiefReach * metre * 0.96)
    fill(ctx, water)
    ctx.scale(k, k)
    ctx.drawImage(flower, -flower.width / 2, -flower.height / 2)
    ctx.restore()
  } else return
  // Fingers over the handle.
  ctx.beginPath()
  dot(ctx, x, y, size * 0.5)
  fill(ctx, outfit.glove || skin)
}

function arm(ctx: Canvas, body: Joints, side: Side, wear: Dress, water: string, gap: number, now: number) {
  const { shoulder, elbow, hand: wrist } = body[side]
  const { outfit } = wear
  const ms = shoulder.r / shoulderR,
    me = elbow.r / elbowR,
    mh = wrist.r / handR
  const depth = (wrist.z - elbow.z) / forearm
  const away = depth < -0.35
  const s = 0.08 * ms,
    e = 0.068 * me,
    c = outfit.cuff * mh,
    f = 0.036 * mh
  const cx = mix(elbow.x, wrist.x, 0.74),
    cy = mix(elbow.y, wrist.y, 0.74)
  const mouth = clamp(Math.abs(depth))
  const colour = outfit.glove || skin
  if (away) hand(ctx, body, side, colour, water, gap)

  ctx.beginPath()
  capsule(ctx, shoulder.x, shoulder.y, s + gap, elbow.x, elbow.y, e + gap)
  tube(ctx, elbow.x, elbow.y, e + gap, cx, cy, c + gap, mouth)
  dot(ctx, cx, cy, c * 0.55 + gap)
  fill(ctx, water)
  ctx.beginPath()
  capsule(ctx, shoulder.x, shoulder.y, s, elbow.x, elbow.y, e)
  if (side === 'L') fill(ctx, outfit.sleeve)
  else weave(ctx, wear.sleeve, shoulder, elbow, ms, forearm)
  // A forearm folded over the upper arm needs its own bare line to be seen.
  const fold = ramp(0.35, 0.65, depth) * gap
  if (fold > 0.5) {
    ctx.beginPath()
    tube(ctx, elbow.x, elbow.y, e, cx, cy, c + fold, mouth)
    fill(ctx, water)
  }
  ctx.beginPath()
  tube(ctx, elbow.x, elbow.y, e, cx, cy, c, mouth)
  if (side === 'L') fill(ctx, outfit.sleeve)
  else weave(ctx, wear.sleeve, elbow, wrist, me, forearm)

  if (!away) {
    if (depth > 0.15) {
      ctx.beginPath()
      ctx.ellipse(cx, cy, c * 0.8 * mouth, c * 0.8, Math.atan2(cy - elbow.y, cx - elbow.x), 0, turn)
      fill(ctx, water)
    }
    ctx.beginPath()
    capsule(ctx, cx, cy, f, wrist.x, wrist.y, f)
    fill(ctx, skin)
    hand(ctx, body, side, colour, water, gap)
  }
  props(ctx, body.head, side, wear, mh, water, gap, now)
}

function jacket(ctx: Canvas, body: Joints, outfit: Outfit) {
  const { pelvis, chest, L, R } = body
  const m = body.floor.r
  const ux = (chest.x - pelvis.x) / 0.496,
    uy = (chest.y - pelvis.y) / 0.496
  const ax = (R.hip.x - L.hip.x) / 0.2,
    ay = (R.hip.y - L.hip.y) / 0.2
  const hem = outfit.hem - 0.05,
    flare = outfit.flare - 0.05
  const hx = pelvis.x - ux * hem,
    hy = pelvis.y - uy * hem
  const wx = pelvis.x + ux * 0.22,
    wy = pelvis.y + uy * 0.22
  ctx.beginPath()
  ctx.moveTo(mix(L.shoulder.x, chest.x, 0.1), L.shoulder.y)
  ctx.lineTo(body.neck.x - 0.03 * m, body.neck.y + 0.01 * m)
  ctx.lineTo(body.neck.x + 0.03 * m, body.neck.y + 0.01 * m)
  ctx.lineTo(mix(R.shoulder.x, chest.x, 0.1), R.shoulder.y)
  ctx.lineTo(wx + ax * 0.095, wy + ay * 0.095)
  ctx.lineTo(hx + ax * flare, hy + ay * flare)
  ctx.lineTo(hx - ax * flare, hy - ay * flare)
  ctx.lineTo(wx - ax * 0.095, wy - ay * 0.095)
  ctx.closePath()
}

function ribbon(
  ctx: Canvas,
  x: number,
  y: number,
  dx: number,
  rise: number,
  wide: number,
  wave: number,
  now: number,
) {
  const steps = 7
  for (let i = 0; i <= steps; i++) {
    const u = i / steps
    const drift = Math.sin(now * 0.0022 - u * 4.6) * wave * u
    ctx.lineTo(x + dx * u, y + rise * u + drift - wide * (0.55 + u * 0.6))
  }
  for (let i = steps; i >= 0; i--) {
    const u = i / steps
    const drift = Math.sin(now * 0.0022 - u * 4.6) * wave * u
    ctx.lineTo(x + dx * (i === steps ? 0.95 : u), y + rise * u + drift + wide * (0.55 + u * 0.6))
  }
  ctx.closePath()
}

function piece(ctx: Canvas, colour: string, water: string, gap: number, round: number) {
  ctx.lineJoin = 'round'
  ctx.strokeStyle = water
  ctx.lineWidth = 2 * (gap + round)
  ctx.stroke()
  fill(ctx, colour)
  if (!round) return
  ctx.strokeStyle = colour
  ctx.lineWidth = 2 * round
  ctx.stroke()
}

function trunk(ctx: Canvas, body: Joints, outfit: Outfit, water: string, gap: number) {
  const m = body.floor.r
  const { neck, pelvis, chest, L, R } = body
  jacket(ctx, body, outfit)
  piece(ctx, outfit.top, water, gap, 0.052 * m)
  // The middle of the chest slides toward the side the dancer faces.
  const face = ((L.shoulder.z - R.shoulder.z) / 0.376) * 0.12 * m
  if (outfit.sash) {
    const x = mix(pelvis.x, chest.x, 0.3) + face * 0.5,
      y = mix(pelvis.y, chest.y, 0.3)
    ctx.beginPath()
    capsule(ctx, x - 0.118 * m, y, 0.034 * m, x + 0.118 * m, y, 0.034 * m)
    fill(ctx, outfit.sash)
  }
  if (outfit.knots) {
    ctx.beginPath()
    for (const t of [0.2, 0.48, 0.76]) {
      const x = mix(neck.x, pelvis.x, t) + face,
        y = mix(neck.y, pelvis.y, t)
      capsule(ctx, x - 0.045 * m, y, 0.011 * m, x + 0.045 * m, y, 0.011 * m)
      dot(ctx, x, y, 0.02 * m)
    }
    fill(ctx, outfit.knots)
  }
  if (outfit.badge) {
    const flower = blossom(0.062 * m, outfit.badge)
    ctx.drawImage(
      flower,
      mix(chest.x, R.shoulder.x, 0.42) + face - flower.width / 2,
      mix(chest.y, pelvis.y, 0.16) - flower.height / 2,
    )
  }
  ctx.beginPath()
  capsule(ctx, neck.x + face * 0.3, neck.y + 0.03 * m, 0.052 * m, body.head.x, body.head.y, 0.048 * m)
  fill(ctx, skin)
  if (outfit.collar) {
    ctx.beginPath()
    capsule(
      ctx,
      neck.x - 0.045 * m + face * 0.3,
      neck.y + 0.015 * m,
      0.03 * m,
      neck.x + 0.045 * m + face * 0.3,
      neck.y + 0.015 * m,
      0.03 * m,
    )
    fill(ctx, outfit.collar)
  }
  if (outfit.scarf) {
    ctx.beginPath()
    capsule(
      ctx,
      neck.x - 0.07 * m,
      neck.y + 0.01 * m,
      0.045 * m,
      neck.x + 0.07 * m,
      neck.y + 0.01 * m,
      0.045 * m,
    )
    fill(ctx, outfit.scarf)
  }
}

function crown(ctx: Canvas, body: Joints, wear: Dress, water: string, gap: number) {
  const { neck, head: skull, nose } = body
  const k = (skull.r / headR) * headUnit
  const angle = Math.atan2(skull.x - neck.x, neck.y - skull.y)
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const nx = (nose.x - skull.x) / k,
    ny = (nose.y - skull.y) / k
  const lookX = Math.max(-44, Math.min(44, nx * c + ny * s)),
    lookY = Math.max(-26, Math.min(26, ny * c - nx * s))
  ctx.save()
  ctx.translate(skull.x, skull.y)
  ctx.rotate(angle)
  ctx.scale(k, k)
  ctx.beginPath()
  outline(ctx, wear.outfit, gap / k)
  fill(ctx, water)
  place(ctx, wear.head.back, 0, 0, 1)
  place(ctx, wear.head.features, lookX * 0.8, lookY * 0.8, 1 - Math.abs(lookX) * 0.006)
  place(ctx, wear.head.front, lookX * 0.16, lookY * 0.1, 1)
  ctx.restore()
}

const floorPoint = { x: 0, y: 0, m: 0 }

/** A point beside the coach's home spot, in metres, seen by the same camera as `project`. */
function seen(floor: Point, x: number, y: number, z: number, yaw: number) {
  const c = Math.cos((yaw * Math.PI) / 180),
    s = Math.sin((yaw * Math.PI) / 180)
  const m = (floor.r * 4.6) / (4.6 - (z * c - x * s))
  floorPoint.x = floor.x + (x * c + z * s) * m
  floorPoint.y = floor.y - 0.95 * floor.r - (y - 0.95) * m
  floorPoint.m = m
  return floorPoint
}

const corners = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const

/** A square wooden stool with splayed legs. It turns with the coach. */
function stool(ctx: Canvas, body: Joints, colour: string, water: string, gap: number, yaw: number) {
  const { floor } = body
  const top = seatHeight - 0.03
  function frame(grow: number) {
    ctx.beginPath()
    for (const [sx, sz] of corners) {
      const { x, y, m } = seen(floor, sx * 0.24, top, sz * 0.15, yaw)
      const foot = seen(floor, sx * 0.31, 0.02, sz * 0.2, yaw)
      capsule(ctx, x, y, 0.026 * m + grow, foot.x, foot.y, 0.02 * foot.m + grow)
    }
    const { x, y, m } = seen(floor, -0.27, 0.14, 0, yaw)
    const end = seen(floor, 0.27, 0.14, 0, yaw)
    capsule(ctx, x, y, 0.015 * m + grow, end.x, end.y, 0.015 * end.m + grow)
    fill(ctx, grow ? water : colour)
  }
  frame(gap)
  frame(0)
  ctx.beginPath()
  for (const [sx, sz] of corners) {
    const { x, y } = seen(floor, sx * 0.3, top, sz * 0.18, yaw)
    ctx.lineTo(x, y)
  }
  ctx.closePath()
  piece(ctx, colour, water, gap, 0.03 * floor.r)
}

export interface Bounds {
  left: number
  top: number
  right: number
  bottom: number
}

const extremities = ['shoulder', 'elbow', 'hand', 'knee', 'ankle', 'toe'] as const

/** A box round everything `dancer` can paint for this body. */
export function reachOf(body: Joints, outfit: Outfit, out: Bounds) {
  const m = body.floor.r
  out.left = body.head.x
  out.right = body.head.x
  out.top = body.head.y - 0.34 * m
  out.bottom = body.floor.y
  for (const side of ['L', 'R'] as const) {
    for (const joint of extremities) {
      const p = body[side][joint]
      out.left = Math.min(out.left, p.x)
      out.right = Math.max(out.right, p.x)
      out.top = Math.min(out.top, p.y)
      out.bottom = Math.max(out.bottom, p.y)
    }
  }
  const margin = (outfit.fan ? 0.52 : 0.34) * m
  out.left -= outfit.scarf ? 0.72 * m : margin
  out.right += outfit.scarf ? 0.72 * m : margin
  out.top -= margin
  out.bottom += 0.12 * m
}

/**
 * Hands held out toward the viewer would cover the face. Above the eyes they part to either side of it, below
 * them they sink under the chin, together, so that a clap still meets. Hands that touch the head stay there.
 */
export function clearFace(body: Joints) {
  const { head: skull } = body
  const m = skull.r / headR
  for (const side of ['L', 'R'] as const) {
    const { hand: wrist, elbow } = body[side]
    const own = side === 'L' ? -1 : 1
    const out = ((wrist.x - skull.x) * own) / m,
      below = (wrist.y - skull.y) / m
    const front = ramp(0.12, 0.32, wrist.z - skull.z)
    const low = ramp(-0.04, 0.08, below)
    const part = Math.max(0, 0.29 - out) * ramp(-0.16, -0.02, out) * (1 - ramp(0.2, 0.42, -below))
    const sink = Math.max(0, 0.25 - below) * (1 - ramp(0.34, 0.56, Math.abs(out)))
    wrist.x += own * part * (1 - low) * front * m
    wrist.y += sink * low * front * m
    elbow.x += own * part * (1 - low) * front * m * 0.5
    elbow.y += sink * low * front * m * 0.6
  }
}

function behindTrunk(body: Joints, side: Side) {
  const limit = body.chest.z - 0.06
  return body[side].hand.z < limit && body[side].elbow.z < limit
}

/** An arm raised beside the head passes behind it, unless the hand is clearly nearer than the face. */
function besideHead(body: Joints, side: Side) {
  const { hand: wrist } = body[side]
  return wrist.y < body.neck.y && wrist.z - body.head.z < 0.2
}

/**
 * Skins a projected body with cut cloth, back to front. `water` is the bare cloth left between the pieces
 * and `gap` its width in pixels. `yaw` is the
 * camera's, for what the body does not carry with it: the stool. `now` in milliseconds moves only ribbons and the kerchief.
 */
export function dancer(
  ctx: Canvas,
  body: Joints,
  wear: Dress,
  seated: boolean,
  yaw: number,
  water: string,
  gap: number,
  now: number,
) {
  const { outfit } = wear
  const m = body.floor.r
  const { neck, pelvis, chest, L, R } = body
  if (outfit.scarf) {
    ctx.beginPath()
    ribbon(ctx, neck.x, neck.y, 0.62 * m, -0.2 * m, 0.036 * m, 0.06 * m, now)
    piece(ctx, outfit.scarf, water, gap, 0)
  }
  if (outfit.sash) {
    const x = mix(pelvis.x, chest.x, 0.3),
      y = mix(pelvis.y, chest.y, 0.3)
    ctx.beginPath()
    ribbon(ctx, x, y, 0.46 * m, 0.16 * m, 0.032 * m, 0.05 * m, now)
    ribbon(ctx, x, y, -0.46 * m, 0.16 * m, 0.032 * m, 0.05 * m, now + 500)
    piece(ctx, outfit.sash, water, gap, 0)
  }
  if (seated) stool(ctx, body, outfit.stool, water, gap, yaw)

  const near = L.hand.z > R.hand.z ? 'L' : 'R',
    far = near === 'L' ? 'R' : 'L'
  const nearLeg = L.ankle.z + L.knee.z > R.ankle.z + R.knee.z ? 'L' : 'R',
    farLeg = nearLeg === 'L' ? 'R' : 'L'
  const liftedFar = seated || body[farLeg].knee.z - pelvis.z > 0.26,
    liftedNear = seated || body[nearLeg].knee.z - pelvis.z > 0.26

  if (behindTrunk(body, far)) arm(ctx, body, far, wear, water, gap, now)
  if (behindTrunk(body, near)) arm(ctx, body, near, wear, water, gap, now)
  if (!liftedFar) leg(ctx, body, farLeg, wear, water, gap)
  if (!liftedNear) leg(ctx, body, nearLeg, wear, water, gap)
  trunk(ctx, body, outfit, water, gap)
  if (liftedFar) leg(ctx, body, farLeg, wear, water, gap)
  if (liftedNear) leg(ctx, body, nearLeg, wear, water, gap)
  if (!behindTrunk(body, far) && besideHead(body, far)) arm(ctx, body, far, wear, water, gap, now)
  if (!behindTrunk(body, near) && besideHead(body, near)) arm(ctx, body, near, wear, water, gap, now)
  crown(ctx, body, wear, water, gap)
  if (!behindTrunk(body, far) && !besideHead(body, far)) arm(ctx, body, far, wear, water, gap, now)
  if (!behindTrunk(body, near) && !besideHead(body, near)) arm(ctx, body, near, wear, water, gap, now)
}
