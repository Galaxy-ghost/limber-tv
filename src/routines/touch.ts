import { armLength, type Joints, type Point, solve } from '../core/body.ts'
import { blend, stand } from '../core/pose.ts'
import type { Key, Pose, Reach } from '../core/types.ts'

/** Metres from the point between the shoulders, in the axes of the chest: out from the midline, up, front. */
export type Spot = readonly [out: number, up: number, front: number]

const { L, R } = solve(stand)
const halfShoulders = (R.shoulder.x - L.shoulder.x) / 2
/** From the wrist joint to the middle of the palm, along the fingers. */
const toPalm = 0.08

function size(v: Reach) {
  return Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
}

export function add(a: Spot, b: Reach, metres: number): Spot {
  return [a[0] + b[0] * metres, a[1] + b[1] * metres, a[2] + b[2] * metres]
}

export function wristAt(spot: Spot): Reach {
  return [(spot[0] - halfShoulders) / armLength, spot[1] / armLength, spot[2] / armLength]
}

/** The arm that puts the middle of the palm on this spot, fingers and palm turned as given. */
export function palmAt(spot: Spot, point: Reach, palm: Reach) {
  return { to: wristAt(add(spot, point, -toPalm / size(point))), point, palm }
}

/** Reads points of a solved body in chest axes, measured out toward the side with this sign: L -1, R 1. */
export function chestSpot({ chest, waist, L, R }: Joints, p: Point, sign: number): Spot {
  const right = [
    R.shoulder.x - L.shoulder.x,
    R.shoulder.y - L.shoulder.y,
    R.shoulder.z - L.shoulder.z,
  ] as const
  const up = [chest.x - waist.x, chest.y - waist.y, chest.z - waist.z] as const
  const front = [
    right[1] * up[2] - right[2] * up[1],
    right[2] * up[0] - right[0] * up[2],
    right[0] * up[1] - right[1] * up[0],
  ] as const
  const along = (axis: Reach) =>
    ((p.x - chest.x) * axis[0] + (p.y - chest.y) * axis[1] + (p.z - chest.z) * axis[2]) / size(axis)
  return [sign * along(right), along(up), along(front)]
}

export type Strike = readonly [hit: Pose, open: Pose, next: Pose]

/**
 * One strike per beat. The hands touch exactly on `at`, spring apart, turn round at the half
 * and are still speeding up just before they meet again in `next`. `closed` is how much of the
 * way back is behind them 0.18 beats before that: little for a short clap, more for a long way.
 */
export function strike(at: number, [hit, open, next]: Strike, closed: number): Key[] {
  return [
    { at, pose: hit, ease: 'flow' },
    { at: at + 0.2, pose: blend(hit, open, 0.5), ease: 'flow' },
    { at: at + 0.5, pose: open, ease: 'flow' },
    { at: at + 0.82, pose: blend(open, next, closed), ease: 'flow' },
  ]
}
