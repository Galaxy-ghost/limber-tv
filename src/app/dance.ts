import { blend, stand } from '../core/pose.ts'
import { seatedRoutine } from '../core/seat.ts'
import { timeline } from '../core/timeline.ts'
import type { Pose, Routine } from '../core/types.ts'
import { type Pace, speeds } from './records.ts'

export const countIn = 8
export interface Dance {
  at: 'play'
  routine: Routine
  track: ReturnType<typeof timeline>
  pace: Pace
  beat: number
  moved: number
  seconds: number
  required: number
  focus: number
  noteUntil: number
  jump: { pose: Pose; beat: number } | null
}

function trackOf(routine: Routine, sit: boolean, care: boolean) {
  return timeline(sit ? seatedRoutine(routine) : routine, care ? 8 : 0)
}

/** Goes on from the same beat, seated or standing. */
export function changeSeat(dance: Dance, sit: boolean, care: boolean): Dance {
  return { ...dance, track: trackOf(dance.routine, sit, care) }
}

export function begin(routine: Routine, sit: boolean, care: boolean, pace: Pace): Dance {
  const required = routine.moves.reduce((sum, m) => sum + m.beats * m.cycles, 0) / 2
  return {
    at: 'play',
    routine,
    track: trackOf(routine, sit, care),
    pace: care ? 'slow' : pace,
    beat: -countIn,
    moved: 0,
    seconds: 0,
    required,
    focus: -1,
    noteUntil: 0,
    jump: null,
  }
}

export function tempo(dance: Dance) {
  return dance.routine.bpm * speeds[dance.pace]
}

export function current(dance: Dance) {
  return dance.track.at(dance.beat)
}

export function body(dance: Dance, pose: Pose) {
  const { jump, beat } = dance
  if (beat < 0) return blend(stand, pose, Math.max(0, 1 + beat / 2))
  if (!jump || beat >= jump.beat + 1) return pose
  const t = beat - jump.beat
  return blend(jump.pose, pose, t * t * (3 - 2 * t))
}

export function seek(dance: Dance, step: number): Dance {
  const frame = current(dance)
  const start = dance.track.starts[Math.max(0, frame.index + step)]
  if (start === undefined) return dance
  const beat = start
  return { ...dance, beat, focus: -1, jump: { pose: body(dance, frame.pose), beat } }
}

export function advance(dance: Dance, clock: number): Dance {
  const beat = Math.min(clock, dance.track.totalBeats)
  if (dance.focus >= 0 || !(beat > dance.beat)) return dance
  // Intersect with movement spans so seeking, rests and the count-in earn no credit.
  let delta = 0
  const from = dance.beat
  const to = beat
  for (const [i, start] of dance.track.starts.entries()) {
    if (start >= to) break
    const move = dance.routine.moves[i]
    if (move) delta += Math.max(0, Math.min(to, start + move.beats * move.cycles) - Math.max(start, from))
  }
  return { ...dance, beat, moved: dance.moved + delta, seconds: dance.seconds + (delta * 60) / tempo(dance) }
}

export function cue(dance: Dance, previous: Dance) {
  if (dance.jump !== previous.jump) return current(dance).move
  const index = dance.track.starts.findIndex((start) => previous.beat < start - 4 && dance.beat >= start - 4)
  return dance.routine.moves[index]
}
