import { hipHeight } from './body.ts'
import { poseBuffer } from './pose.ts'
import type { Pose } from './types.ts'

export const seatHeight = 0.43
const sides = ['L', 'R'] as const

export function seat(p: Pose, out = poseBuffer()) {
  out.rise = seatHeight + 0.085 - hipHeight
  out.shift[0] = 0.028 * Math.tanh(p.shift[0] * 6)
  out.shift[1] = 0
  out.bend[0] = 18 * Math.tanh(p.bend[0] / 24)
  out.bend[1] = 13 * Math.tanh(p.bend[1] / 18)
  out.yaw = 6 * Math.tanh(p.yaw / 20)
  out.twist = p.twist
  out.head[0] = p.head[0]
  out.head[1] = p.head[1]
  out.head[2] = p.head[2]
  for (const s of sides) {
    const leg = out.legs[s],
      source = p.legs[s]
    leg.to[0] = 0.025 + 0.09 * Math.tanh(source.to[0] * 4)
    leg.to[1] = 0.43 + 0.13 * Math.tanh(source.to[1] * 3)
    leg.up = 0.065 * Math.tanh(source.up * 6)
    leg.turn = source.turn * 0.6
    leg.pitch = source.pitch * 0.4
    const arm = out.arms[s],
      a = p.arms[s]
    arm.to[0] = a.to[0]
    arm.to[1] = a.to[1]
    arm.to[2] = a.to[2]
    arm.elbow = a.elbow
    arm.hand = a.hand
    arm.shrug = a.shrug
  }
  return out
}
