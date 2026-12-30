import { blend, mirror, type Neighbours, poseBuffer } from './pose.ts'
import type { Key, Move } from './types.ts'

interface Segment {
  a: Key
  b: Key
  duration: number
  curve: Neighbours
}

const cache = new WeakMap<Move, Segment[]>()

function item<T>(items: readonly T[], i: number): T {
  const entry = items[i]
  if (entry === undefined) throw new Error('A cycle needs at least one key')
  return entry
}

function prepare(move: Move) {
  const keys = move.keys.slice()
  if (move.alternate) {
    for (const k of move.keys) keys.push({ at: move.beats + k.at, pose: mirror(k.pose), ease: k.ease })
  }
  const period = move.beats * (move.alternate ? 2 : 1)
  const n = keys.length
  const spans = keys.map((k, i) => (keys[i + 1]?.at ?? item(keys, 0).at + period) - k.at)
  const segments = keys.map((a, i) => {
    const prev = (i + n - 1) % n,
      next = (i + 1) % n
    const b = item(keys, next),
      q = item(keys, (i + 2) % n)
    const duration = item(spans, i)
    return {
      a,
      b,
      duration,
      curve: {
        before: item(keys, prev).pose,
        after: q.pose,
        start: a.ease === 'flow' ? (2 * duration) / (item(spans, prev) + duration) : 0,
        end: q.ease === 'flow' ? (2 * duration) / (duration + item(spans, next)) : 0,
      },
    }
  })
  cache.set(move, segments)
  return segments
}

export function sampleMove(move: Move, beat: number, out = poseBuffer()) {
  const segments = cache.get(move) ?? prepare(move)
  const period = move.beats * (move.alternate ? 2 : 1)
  let time = beat % period
  if (time < 0) time += period
  if (time < item(segments, 0).a.at) time += period
  let i = segments.length - 1
  while (i > 0 && time < item(segments, i).a.at) i--
  const { a, b, duration, curve } = item(segments, i)
  let t = (time - a.at) / duration
  if (b.ease === 'flow') return blend(a.pose, b.pose, t, out, curve)
  if (b.ease === 'snap') t = Math.min(1, t / 0.82)
  return blend(a.pose, b.pose, t * t * (3 - 2 * t), out)
}
