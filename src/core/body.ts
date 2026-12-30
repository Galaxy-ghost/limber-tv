import type { Hand, Pose, Side } from './types.ts'

export interface Point {
  x: number
  y: number
  z: number
  r: number
}

function point(r: number): Point {
  return { x: 0, y: 0, z: 0, r }
}

function limb() {
  return {
    shoulder: point(0.067),
    elbow: point(0.047),
    hand: point(0.053),
    hip: point(0.087),
    knee: point(0.068),
    ankle: point(0.043),
    heel: point(0.047),
    toe: point(0.045),
    grip: 'open' as Hand,
  }
}

export function joints() {
  return {
    floor: point(1),
    pelvis: point(0.159),
    chest: point(0.172),
    neck: point(0.062),
    head: point(0.113),
    nose: point(0.021),
    L: limb(),
    R: limb(),
  }
}

export type Joints = ReturnType<typeof joints>
export interface Camera {
  /** Pixel origin on the floor, pixels per metre, and orbit in degrees. */
  x: number
  y: number
  scale: number
  yaw: number
}

export const hipHeight = 0.937
export const armLength = 0.64
export const legLength = 0.875
const degrees = Math.PI / 180
const world = joints(),
  screen = joints()
const sides: readonly Side[] = ['L', 'R']

function set(p: Point, x: number, y: number, z: number) {
  p.x = x
  p.y = y
  p.z = z
}

const right = point(0),
  up = point(0),
  front = point(0)

function rotate(a: Point, b: Point, angle: number) {
  const c = Math.cos(angle * degrees),
    s = Math.sin(angle * degrees)
  const x = a.x * c + b.x * s,
    y = a.y * c + b.y * s,
    z = a.z * c + b.z * s
  set(b, b.x * c - a.x * s, b.y * c - a.y * s, b.z * c - a.z * s)
  set(a, x, y, z)
}

function tilt(forward: number, left: number, turn: number) {
  rotate(up, front, forward)
  rotate(right, up, left)
  rotate(right, front, turn)
}

function local(p: Point, origin: Point, x: number, y: number, z: number) {
  set(
    p,
    origin.x + x * right.x + y * up.x + z * front.x,
    origin.y + x * right.y + y * up.y + z * front.y,
    origin.z + x * right.z + y * up.z + z * front.z,
  )
}

// Intersect two equal-length bones in the plane of the target and the bend pole.
function hinge(mid: Point, a: Point, b: Point, length: number, px: number, py: number, pz: number) {
  const x = b.x - a.x,
    y = b.y - a.y,
    z = b.z - a.z
  const d2 = x * x + y * y + z * z
  const projection = (x * px + y * py + z * pz) / Math.max(d2, 1e-10)
  px -= projection * x
  py -= projection * y
  pz -= projection * z
  const h = 0.5 * Math.sqrt(Math.max(0, length * length - d2) / Math.max(px * px + py * py + pz * pz, 1e-10))
  set(mid, a.x + x * 0.5 + h * px, a.y + y * 0.5 + h * py, a.z + z * 0.5 + h * pz)
}

function solveArm(body: Joints, p: Pose, side: Side, sign: number) {
  const { to, elbow, hand, shrug } = p.arms[side]
  const l = body[side]
  l.grip = hand
  local(l.shoulder, body.chest, sign * 0.188, shrug ?? 0, 0)
  const d = Math.sqrt(to[0] * to[0] + to[1] * to[1] + to[2] * to[2])
  const reach = armLength / Math.max(1, d)
  local(l.hand, l.shoulder, sign * to[0] * reach, to[1] * reach, to[2] * reach)
  // Rotate the forward reach's elbow pole with the arm. A downward reach then bends back.
  const out = Math.sin(elbow * degrees),
    down = -Math.cos(elbow * degrees)
  const k = (out * to[0] + down * to[1]) / Math.max(1e-8, d + to[2])
  const x = sign * (out - k * to[0]),
    y = down - k * to[1],
    z = -k * (d + to[2])
  hinge(
    l.elbow,
    l.shoulder,
    l.hand,
    armLength,
    x * right.x + y * up.x + z * front.x,
    x * right.y + y * up.y + z * front.y,
    x * right.z + y * up.z + z * front.z,
  )
}

function solveLeg(body: Joints, p: Pose, side: Side, sign: number) {
  const l = body[side]
  const { to, up, turn, pitch } = p.legs[side]
  local(l.hip, body.pelvis, sign * 0.1, 0, 0)
  const dx = sign * Math.sin(turn * degrees),
    dz = Math.cos(turn * degrees)
  const s = Math.sin(pitch * degrees),
    c = Math.cos(pitch * degrees)
  const h = Math.max(up, 0.165 * s, -0.055 * s)
  // Roll around the contacting toe or heel, keeping that point anchored on the floor.
  const roll = (s > 0 ? 0.165 : -0.055) * (1 - c)
  const x = sign * (0.1 + to[0]) + roll * dx,
    z = to[1] + roll * dz
  set(l.ankle, x, 0.075 + h, z)
  set(l.heel, x - 0.055 * c * dx, 0.047 + h + 0.055 * s, z - 0.055 * c * dz)
  set(l.toe, x + 0.165 * c * dx, 0.045 + h - 0.165 * s, z + 0.165 * c * dz)
  hinge(l.knee, l.hip, l.ankle, legLength, dx + front.x, 0, dz + front.z)
}

/** Default result is borrowed until the next solve. Pass joints() to retain a body. */
export function solve(p: Pose, body = world): Joints {
  set(body.pelvis, p.shift[0], hipHeight + p.rise, p.shift[1])
  set(right, 1, 0, 0)
  set(up, 0, 1, 0)
  set(front, 0, 0, 1)
  rotate(right, front, p.yaw)
  solveLeg(body, p, 'L', -1)
  solveLeg(body, p, 'R', 1)
  tilt(p.bend[0], p.bend[1], p.twist)
  local(body.chest, body.pelvis, 0, 0.496, 0)
  solveArm(body, p, 'L', -1)
  solveArm(body, p, 'R', 1)
  local(body.neck, body.chest, 0, 0.065, 0)
  tilt(p.head[0], p.head[1], p.head[2])
  local(body.head, body.neck, 0, 0.126, 0.018)
  local(body.nose, body.head, 0, -0.005, 0.111)
  return body
}

const trunk = ['floor', 'pelvis', 'chest', 'neck', 'head', 'nose'] as const
const extremities = ['shoulder', 'elbow', 'hand', 'hip', 'knee', 'ankle', 'heel', 'toe'] as const

function perspective(p: Point, out: Point, camera: Camera, c: number, s: number) {
  const depth = p.z * c - p.x * s
  const scale = (camera.scale * 4.6) / (4.6 - depth)
  out.x = camera.x + (p.x * c + p.z * s) * scale
  out.y = camera.y - 0.95 * camera.scale - (p.y - 0.95) * scale
  out.z = depth
  out.r = p.r * scale
}

/** Screen x, y and radius in pixels. Larger z is closer. Reuses a separate projection buffer. */
export function project(body: Joints, camera: Camera, out = screen): Joints {
  const c = Math.cos(camera.yaw * degrees),
    s = Math.sin(camera.yaw * degrees)
  for (const k of trunk) perspective(body[k], out[k], camera, c, s)
  for (const side of sides) {
    out[side].grip = body[side].grip
    for (const k of extremities) perspective(body[side][k], out[side][k], camera, c, s)
  }
  return out
}
