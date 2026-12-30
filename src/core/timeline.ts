import { blend, type PoseBuffer, poseBuffer, stand } from './pose.ts'
import { sampleMove } from './sample.ts'
import type { Move, Pose, Routine, Side } from './types.ts'

function smooth(t: number) {
  return t * t * (3 - 2 * t)
}

function step(a: Pose, b: Pose, side: Side, t: number, out: PoseBuffer) {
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
  const lift = Math.min(0.055, Math.sqrt(x * x + z * z) * 0.45)
  leg.up = start.up + (end.up - start.up) * f + lift * 16 * t * t * (1 - t) * (1 - t)
}

function transition(a: Pose, b: Pose, t: number, out: PoseBuffer) {
  blend(a, b, smooth(t), out)
  // Put the airborne foot down before lifting the other one.
  const leftFirst = a.legs.L.up > 0 || (a.legs.R.up === 0 && b.legs.L.up === 0)
  const first = Math.min(1, 2 * t),
    second = Math.max(0, 2 * t - 1)
  step(a, b, 'L', leftFirst ? first : second, out)
  step(a, b, 'R', leftFirst ? second : first, out)
  const landing = leftFirst ? 'L' : 'R'
  if (b.legs[landing].up > 0) {
    const foot = out.legs[landing]
    foot.up = a.legs[landing].up * (1 - smooth(first)) + b.legs[landing].up * smooth(Math.max(0, 4 * t - 3))
    step(a, b, leftFirst ? 'R' : 'L', Math.min(1, second * 2), out)
  }
  return out
}

export function timeline(routine: Pick<Routine, 'moves'>, restBeats = 0) {
  const rest = Math.max(0, restBeats)
  let totalBeats = 0
  const spans = routine.moves.map((move, index) => {
    const start = totalBeats
    const length = move.cycles * move.beats
    const next: Move | undefined = routine.moves[index + 1]
    const end = start + length
    totalBeats = end + (next ? rest : 0)
    const exit = Math.max(start, end - 2)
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
      exit,
      exitPose: sampleMove(move, exit - start),
      entryPose,
      joinsDirectly,
    }
  })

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
      transition(stand, entryPose, Math.max(0, 1 - beatsUntilNext / Math.min(2, rest)), out)
    } else if (next && !span.joinsDirectly && time >= exit) {
      transition(exitPose, rest ? stand : entryPose, (time - exit) / (end - exit), out)
    } else {
      sampleMove(move, local, out)
    }
    const count = 1 + (Math.floor(resting ? time - end : local) % 8)
    const from = move.view ?? 0
    const to = next?.view ?? 0
    const view = next ? from + (to - from) * smooth(Math.max(0, Math.min(1, (time - exit) / 2))) : from
    return { index, move, cycle, beatInCycle, count, next, beatsUntilNext, resting, view, pose: out }
  }
  return { totalBeats, starts: spans.map((span) => span.start), at }
}
