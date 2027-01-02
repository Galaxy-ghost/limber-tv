import { clearance, floorRise, hipHeight, legLength, toeLength } from './body.ts'
import { poseBuffer } from './pose.ts'
import type { Pose, Routine } from './types.ts'

export const seatHeight = 0.43
const hip = seatHeight + 0.085
const ankle = 0.07
const sides = ['L', 'R'] as const
const axes = [0, 1, 2] as const

function ramp(t: number) {
  const x = Math.max(0, Math.min(1, t))
  return x * x * (3 - 2 * x)
}

export function seatedRoutine(routine: Routine): Routine {
  const moves = routine.moves.map((move) => (move.seated ? { ...move, keys: move.seated } : move))
  return { ...routine, moves }
}

export function seat(p: Pose, out = poseBuffer()) {
  out.rise = hip - hipHeight
  out.shift[0] = 0.028 * Math.tanh(p.shift[0] * 6)
  out.shift[1] = 0
  out.bend[0] = 18 * Math.tanh(p.bend[0] / 24)
  out.bend[1] = 13 * Math.tanh(p.bend[1] / 18)
  out.yaw = 6 * Math.tanh(p.yaw / 20)
  out.twist = p.twist
  out.round = p.round ?? 0
  out.head[0] = p.head[0]
  out.head[1] = p.head[1]
  out.head[2] = p.head[2]
  for (const s of sides) {
    const leg = out.legs[s],
      source = p.legs[s]
    leg.to[0] = 0.025 + 0.09 * Math.tanh(source.to[0] * 4)
    leg.pitch = source.pitch * 0.4
    leg.up = floorRise(leg.pitch) + 0.3 * Math.tanh(clearance(source) * 3)
    const drop = hip - ankle - leg.up
    // solveLeg pushes the ankle ahead as the toes point down, so a pointed foot reaches less far.
    const pointed = toeLength * (1 - Math.cos((Math.max(0, leg.pitch) * Math.PI) / 180))
    const straight = Math.sqrt(0.98 * legLength * legLength - drop * drop - leg.to[0] * leg.to[0]) - pointed
    const front = source.to[1]
    // A kick straightens the knee ahead of the chair; a step back only tucks the foot under.
    leg.to[1] = Math.min(straight, 0.43 + (front > 0 ? 0.45 : 0.13) * Math.tanh(front * (front > 0 ? 2 : 3)))
    leg.turn = source.turn * 0.6
    const arm = out.arms[s],
      a = p.arms[s]
    // Seated thighs fill the space a standing body leaves free: hands rest on them, not in them.
    const lap = ramp(a.to[2] * 1.9) * ramp((1.0 - a.to[0]) * 1.0)
    arm.to[0] = a.to[0]
    arm.to[1] = Math.max(a.to[1], 0.38 * lap - 1)
    arm.to[2] = a.to[2]
    arm.elbow = a.elbow
    arm.hand = a.hand
    arm.shrug = a.shrug ?? 0
    for (const i of axes) {
      arm.point[i] = a.point?.[i] ?? 0
      arm.palm[i] = a.palm?.[i] ?? 0
    }
  }
  return out
}
