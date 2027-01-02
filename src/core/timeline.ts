import { clearance, floorRise, toeLength } from './body.ts'
import { blend, type PoseBuffer, poseBuffer, stand } from './pose.ts'
import { sampleMove } from './sample.ts'
import type { Move, Pose, Routine, Side } from './types.ts'

function smooth(t: number) {
  return t * t * (3 - 2 * t)
}

function step(a: Pose, b: Pose, side: Side, t: number, out: PoseBuffer, liftAt: number) {
  const start = a.legs[side],
    end = b.legs[side],
    leg = out.legs[side]
  const f = smooth(t)
  const x = end.to[0] - start.to[0],
    z = end.to[1] - start.to[1]
  leg.to[0] = start.to[0] + x * f
  leg.to[1] = start.to[1] + z * f
  leg.pitch = start.pitch + (end.pitch - start.pitch) * f
  leg.turn = start.turn + (end.turn - start.turn) * f
  const lift = Math.min(0.055, Math.hypot(x, z, (toeLength * (end.turn - start.turn) * Math.PI) / 180) * 0.45)
  leg.up =
    floorRise(leg.pitch) +
    clearance(start) * (1 - f) +
    clearance(end) * smooth(liftAt) +
    lift * 16 * t * t * (1 - t) * (1 - t)
}

function moveFeet(a: Pose, b: Pose, t: number, out: PoseBuffer) {
  const leftFirst = a.legs.L.up > 0 || (a.legs.R.up === 0 && b.legs.L.up === 0)
  const landing = leftFirst ? 'L' : 'R'
  const liftsAgain = clearance(b.legs[landing]) > 0
  const first = Math.min(1, 2 * t)
  const second = Math.min(1, Math.max(0, 2 * t - 1) * (liftsAgain ? 2 : 1))
  const takeoff = liftsAgain ? Math.max(0, 4 * t - 3) : first
  step(a, b, landing, first, out, takeoff)
  step(a, b, leftFirst ? 'R' : 'L', second, out, second)
}

/** Whether an arm that keeps moving never points straight away from where it has to go next. */
function flows(move: Move, from: number, to: number, goal: Pose) {
  for (let i = 0; i <= 16; i++) {
    const { arms } = sampleMove(move, from + ((to - from) * i) / 16)
    for (const side of ['L', 'R'] as const) {
      const a = arms[side].to,
        b = goal.arms[side].to
      const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
      const size = Math.sqrt(
        (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) * (b[0] * b[0] + b[1] * b[1] + b[2] * b[2]),
      )
      if (dot < -0.7 * size) return false
    }
  }
  return true
}

export function timeline(routine: Pick<Routine, 'moves' | 'bpm'>, restBeats = 0) {
  const rest = Math.max(0, restBeats)
  // Two unhurried steps, about 1.8 s.
  const bridge = Math.max(1, Math.min(2, Math.round((routine.bpm * 1.8) / 30) / 2))
  let totalBeats = 0
  const spans = routine.moves.map((move, index) => {
    const start = totalBeats
    const length = move.cycles * move.beats
    const next: Move | undefined = routine.moves[index + 1]
    const end = start + length
    totalBeats = end + (next ? rest : 0)
    const turn = Math.max(start, end - bridge)
    const exit = move.joinBeats?.body ? end - move.joinBeats.body : turn
    const plant = move.joinBeats?.feet ? end - move.joinBeats.feet : exit
    const entryPose = next ? sampleMove(next, 0) : stand
    const first = move.keys[0]
    const joinsDirectly =
      first?.at === 0 &&
      (!move.alternate || move.cycles % 2 === 0) &&
      first.pose === (rest ? stand : next?.keys[0]?.pose) &&
      (rest || next?.keys[0]?.at === 0)
    return {
      index,
      move,
      next,
      start,
      end,
      turn,
      exit,
      plant,
      landing: plant === exit ? null : sampleMove(move, plant - start),
      exitPose: sampleMove(move, exit - start),
      entryPose,
      flowing: flows(move, exit - start, length, rest ? stand : entryPose),
      joinsDirectly,
    }
  })

  const phrase = poseBuffer()
  function at(beat: number, out = poseBuffer()) {
    const time = Math.max(0, Math.min(totalBeats, beat))
    let span = spans[0]
    if (!span) throw new Error('A routine needs at least one move')
    for (const candidate of spans) {
      if (candidate.start > time) break
      span = candidate
    }
    const { index, move, next, start, end, exit, exitPose, entryPose } = span
    const local = time - start
    const resting = !!next && time >= end
    const cycle = Math.min(move.cycles - 1, Math.floor(local / move.beats))
    const beatInCycle = resting ? 0 : local - cycle * move.beats
    const beatsUntilNext = next ? end + rest - time : end - time
    if (resting) {
      const t = Math.max(0, 1 - beatsUntilNext / Math.min(2, rest))
      blend(stand, entryPose, smooth(t), out)
      moveFeet(stand, entryPose, t, out)
    } else if (next && !span.joinsDirectly && time >= exit) {
      const t = (time - exit) / (end - exit)
      const moving = span.flowing || span.landing ? sampleMove(move, local, phrase) : exitPose
      const goal = rest ? stand : entryPose
      blend(span.flowing ? moving : exitPose, goal, smooth(t), out)
      const weight = Math.max(0, (time - span.plant) / (end - span.plant))
      if (span.landing) {
        const f = smooth(weight)
        out.rise = moving.rise + (goal.rise - moving.rise) * f
        for (const axis of [0, 1] as const)
          out.shift[axis] = moving.shift[axis] + (goal.shift[axis] - moving.shift[axis]) * f
      }
      moveFeet(time < span.plant ? moving : (span.landing ?? exitPose), goal, weight, out)
    } else {
      sampleMove(move, local, out)
    }
    const count = 1 + (Math.floor(resting ? time - end : local) % 8)
    const turned = next ? smooth(Math.max(0, Math.min(1, (time - span.turn) / (end - span.turn)))) : 0
    const from = move.view ?? 0
    const view = from + ((next?.view ?? 0) - from) * turned
    const near = Number(!!move.near) * (1 - turned) + Number(!!next?.near) * turned
    return { index, move, cycle, beatInCycle, count, next, beatsUntilNext, resting, view, near, pose: out }
  }
  function resumeMove(beat: number) {
    const span = spans.find((item) => item.end > beat)
    return span?.index ? span.move.id : undefined
  }
  return { totalBeats, starts: spans.map((span) => span.start), at, resumeMove }
}
