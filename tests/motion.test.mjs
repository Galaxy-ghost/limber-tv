import assert from 'node:assert/strict'
import { test } from 'node:test'
import { joints, solve } from '../src/core/body.ts'
import { sampleMove } from '../src/core/sample.ts'
import { timeline } from '../src/core/timeline.ts'
import { routines } from '../src/routines/index.ts'

function lastAccent(routine, id, rest) {
  const track = timeline(routine, rest)
  const index = routine.moves.findIndex((m) => m.id === id)
  const move = routine.moves[index]
  const beat = move.cycles * move.beats - 1
  return { written: sampleMove(move, beat), played: track.at(track.starts[index] + beat).pose }
}
test('the last kick lands before the next move takes over', () => {
  for (const rest of [0, 8]) {
    const { written, played } = lastAccent(routines.jiamusi, 'front-kick', rest)
    assert.deepEqual(played.legs.L.to, written.legs.L.to)
    assert.equal(played.legs.L.up, written.legs.L.up)
  }
})
test('palms still meet on the last clap before a rest or a transition', () => {
  function gap(pose) {
    const { L, R } = solve(pose)
    return Math.hypot(L.hand.x - R.hand.x, L.hand.y - R.hand.y, L.hand.z - R.hand.z)
  }
  for (const rest of [0, 8]) {
    const { written, played } = lastAccent(routines.clap, 'palm-clap', rest)
    assert.ok(Math.abs(gap(played) - gap(written)) < 1e-6)
  }
})
test('the toe leaves the floor for the last crossing step', () => {
  const track = timeline(routines.yangko)
  for (const id of ['cross-step', 'cross-fan']) {
    const index = routines.yangko.moves.findIndex((m) => m.id === id)
    const end = track.starts[index + 1]
    let previous
    for (let i = 0; i <= 48; i++) {
      const { pose } = track.at(end - 2 + i / 48)
      const toe = solve(pose, joints()).R.toe
      if (previous && toe.y <= toe.r + 1e-7 && previous.y <= previous.r + 1e-7)
        assert.ok(Math.hypot(previous.x - toe.x, previous.z - toe.z) < 1e-6)
      previous = toe
    }
  }
})
