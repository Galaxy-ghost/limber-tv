import type { Arm, Leg, Pose, Reach, Side } from './types.ts'

const relaxed: Arm = { to: [0.21, -0.96, 0.09], elbow: 12, hand: 'open' }
const grounded: Leg = { to: [0.035, 0], turn: 7, pitch: 0, up: 0 }

export const stand: Pose = {
  shift: [0, 0],
  rise: 0,
  yaw: 0,
  bend: [0, 0],
  twist: 0,
  head: [0, 0, 0],
  arms: { L: relaxed, R: relaxed },
  legs: { L: grounded, R: grounded },
}

type Patch = Partial<Omit<Pose, 'arms' | 'legs'>> & {
  arms?: Partial<Record<Side, Partial<Arm>>>
  legs?: Partial<Record<Side, Partial<Leg>>>
}

export function pose(base: Pose, patch: Patch): Pose {
  return {
    ...base,
    ...patch,
    arms: { L: { ...base.arms.L, ...patch.arms?.L }, R: { ...base.arms.R, ...patch.arms?.R } },
    legs: { L: { ...base.legs.L, ...patch.legs?.L }, R: { ...base.legs.R, ...patch.legs?.R } },
  }
}

export function mirror(p: Pose): Pose {
  return {
    shift: [-p.shift[0], p.shift[1]],
    rise: p.rise,
    yaw: -p.yaw,
    bend: [p.bend[0], -p.bend[1]],
    twist: -p.twist,
    head: [p.head[0], -p.head[1], -p.head[2]],
    arms: { L: p.arms.R, R: p.arms.L },
    legs: { L: p.legs.R, R: p.legs.L },
  }
}

type Writable<T> = { -readonly [K in keyof T]: Writable<T[K]> }
export type PoseBuffer = Writable<Pose>

export function poseBuffer(): PoseBuffer {
  return {
    shift: [0, 0],
    rise: 0,
    yaw: 0,
    bend: [0, 0],
    twist: 0,
    head: [0, 0, 0],
    arms: { L: { ...relaxed, to: [...relaxed.to] }, R: { ...relaxed, to: [...relaxed.to] } },
    legs: { L: { ...grounded, to: [...grounded.to] }, R: { ...grounded, to: [...grounded.to] } },
  }
}

// Tangent weights include the ratio between the segment and its neighbours' beat spans.
export interface Neighbours {
  before: Pose
  after: Pose
  start: number
  end: number
}

const still: Neighbours = { before: stand, after: stand, start: 0, end: 0 }

function slope(a: number, b: number) {
  return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
}

function value(p: number, a: number, b: number, q: number, t: number, u: number, v: number) {
  const delta = b - a
  return a + t * delta + u * slope(a - p, delta) + v * slope(delta, q - b)
}

function length(a: Reach) {
  return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])
}

function arc(out: Writable<Reach>, p: Reach, a: Reach, b: Reach, q: Reach, t: number, u: number, v: number) {
  const la = length(a),
    lb = length(b),
    lp = length(p),
    lq = length(q)
  const radius = value(lp, la, lb, lq, t, u, v)
  const ax = la ? a[0] / la : 0,
    ay = la ? a[1] / la : -1,
    az = la ? a[2] / la : 0
  const bx = lb ? b[0] / lb : 0,
    by = lb ? b[1] / lb : -1,
    bz = lb ? b[2] / lb : 0
  const dot = Math.min(1, Math.max(-1, ax * bx + ay * by + az * bz))
  const angle = Math.acos(dot)
  const sine = Math.sin(angle)
  let x: number, y: number, z: number
  if (dot < -0.96) {
    // Near antipodes the shortest arc can flip through the ribs. Route via the outside.
    const via = Math.sin(Math.PI * t)
    const front = Math.abs(ax) > 0.9
    const d = front ? az : ax
    const scale = via / Math.sqrt(1 - d * d)
    const w = Math.cos(Math.PI * t) - d * scale
    x = w * ax + (front ? 0 : scale) + t * (ax + bx)
    y = w * ay + t * (ay + by)
    z = w * az + (front ? scale : 0) + t * (az + bz)
  } else {
    const l = sine > 1e-6 ? Math.sin((1 - t) * angle) / sine : 1 - t
    const r = sine > 1e-6 ? Math.sin(t * angle) / sine : t
    x = l * ax + r * bx
    y = l * ay + r * by
    z = l * az + r * bz
  }
  // For flow, add Hermite endpoint tangents to the eased arc, then project onto the sphere.
  if (u || v) {
    const i = lp ? u / lp : 0,
      j = lq ? v / lq : 0
    x += (u * bx - i * p[0] + j * q[0] - v * ax) * 0.5
    y += (u * by - i * p[1] + j * q[1] - v * ay) * 0.5
    z += (u * bz - i * p[2] + j * q[2] - v * az) * 0.5
  }
  const s = radius / Math.sqrt(x * x + y * y + z * z)
  out[0] = x * s
  out[1] = y * s
  out[2] = z * s
}

const xy = [0, 1] as const
const xyz = [0, 1, 2] as const
const sides: readonly Side[] = ['L', 'R']

export function blend(a: Pose, b: Pose, t: number, out = poseBuffer(), curve = still): PoseBuffer {
  const p = curve.before,
    q = curve.after
  const u = t * (1 - t) * (1 - t) * curve.start,
    v = -t * t * (1 - t) * curve.end
  const f = curve === still ? t : t * t * (3 - 2 * t)
  out.rise = value(p.rise, a.rise, b.rise, q.rise, f, u, v)
  out.yaw = value(p.yaw, a.yaw, b.yaw, q.yaw, f, u, v)
  out.twist = value(p.twist, a.twist, b.twist, q.twist, f, u, v)
  for (const i of xy) {
    out.shift[i] = value(p.shift[i], a.shift[i], b.shift[i], q.shift[i], f, u, v)
    out.bend[i] = value(p.bend[i], a.bend[i], b.bend[i], q.bend[i], f, u, v)
  }
  for (const i of xyz) out.head[i] = value(p.head[i], a.head[i], b.head[i], q.head[i], f, u, v)
  for (const s of sides) {
    const pa = p.arms[s],
      aa = a.arms[s],
      ba = b.arms[s],
      qa = q.arms[s]
    const arm = out.arms[s]
    arc(arm.to, pa.to, aa.to, ba.to, qa.to, f, u, v)
    arm.elbow = value(pa.elbow, aa.elbow, ba.elbow, qa.elbow, f, u, v)
    arm.shrug = value(pa.shrug ?? 0, aa.shrug ?? 0, ba.shrug ?? 0, qa.shrug ?? 0, f, u, v)
    arm.hand = f < 0.5 ? aa.hand : ba.hand
    const pl = p.legs[s],
      al = a.legs[s],
      bl = b.legs[s],
      ql = q.legs[s]
    const leg = out.legs[s]
    leg.up = value(pl.up, al.up, bl.up, ql.up, f, u, v)
    leg.pitch = value(pl.pitch, al.pitch, bl.pitch, ql.pitch, f, u, v)
    leg.turn = value(pl.turn, al.turn, bl.turn, ql.turn, f, u, v)
    for (const i of xy) leg.to[i] = value(pl.to[i], al.to[i], bl.to[i], ql.to[i], f, u, v)
  }
  return out
}
