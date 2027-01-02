import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openingTime } from '../src/app/film.ts'
import { actions, chosen, focus, here, initial, reduce } from '../src/app/machine.ts'
import { narration } from '../src/app/narration.ts'
import { present } from '../src/app/present.ts'
import { parseRecords } from '../src/app/records.ts'

const film = { id: 'first', title: '第一套', url: '/films/first', seconds: 300 }
const second = { id: 'second', title: '第二套', url: '/films/second', seconds: 360 }
const catalogue = { type: 'catalogue', shelves: { jiamusi: [film, second] } }

function enter(saved = {}) {
  let state = initial(parseRecords(saved), 0)
  const send = (event) => {
    const before = state
    state = reduce(state, event, 100)
    return narration(before, state)?.map((line) => line.url)
  }
  return {
    send,
    get state() {
      return state
    },
    press(...keys) {
      let lines
      for (const key of keys) lines = send({ type: 'key', key, held: 0 })
      return lines
    },
    view: () => present(state, 100),
    tick: (beat) => send({ type: 'tick', beat, day: '2027-1-2' }),
  }
}
test('up retraces the menu and care mode confirms the setting just applied', () => {
  const app = enter()
  app.send(catalogue)
  assert.deepEqual(app.press('down', 'down', 'down', 'ok'), ['/voice/ui-care.mp3'])
  app.press('up')
  assert.equal(actions(app.state)[focus(app.state)], 'sit')
  assert.deepEqual(app.press('ok'), ['/voice/ui-sit.mp3'])
  assert.deepEqual(app.press('ok'), ['/voice/ui-stand.mp3'])
  assert.deepEqual(app.press('down', 'ok'), ['/voice/ui-careOff.mp3'])
  app.press('up', 'up', 'up')
  assert.equal(focus(app.state), -1)
})
test('temporary availability changes do not overwrite the chosen film or move focus under a key', () => {
  const app = enter({ selected: { jiamusi: 'f-second' } })
  app.press('down')
  app.send(catalogue)
  assert.equal(actions(app.state)[focus(app.state)], 'sit')
  app.press('back')
  assert.equal(chosen(app.state).film.id, second.id)
  app.press('down')
  app.send({ type: 'catalogue', shelves: {} })
  app.press('back', 'ok')
  assert.equal(app.state.screen.at, 'play')
  app.send(catalogue)
  app.press('back', 'back')
  assert.equal(chosen(app.state).film.id, second.id)
  app.press('down', 'ok', 'up', 'ok')
  assert.equal(app.state.screen.video.id, film.id)
  app.press('back', 'back')
  assert.equal(chosen(app.state).film.id, film.id)
})
test('care mode pace is local to the lesson', () => {
  const app = enter({ care: true, pace: { strength: 'lively' }, last: 'strength' })
  app.press('ok', 'up')
  assert.equal(app.state.screen.pace, 'normal')
  assert.equal(app.state.records.pace.strength, 'lively')
})
test('failed film offers the next choice but keeps the saved film and position', () => {
  const app = enter({ care: true, films: { [film.url]: 90 } })
  app.send(catalogue)
  app.press('ok')
  let lines
  while (app.state.screen.at === 'film') lines = app.send({ type: 'failed', reason: 'unavailable' })
  assert.equal(app.state.screen.at, 'list')
  assert.equal(here(app.state).items[focus(app.state)].film.id, second.id)
  assert.equal(app.state.records.films[film.url], 90)
  assert.ok(lines.length >= 2)
  app.press('back')
  assert.equal(chosen(app.state).film.id, film.id)
})
test('after a reload the last section has a count-in and cue, and skips earn no time', () => {
  const app = enter({ last: 'strength', care: true })
  app.press('ok', 'right', 'right')
  app.tick(app.state.screen.beat + 2)
  const title = app.view().move
  app.press('back', 'back')
  const resumed = enter(JSON.parse(JSON.stringify(app.state.records)))
  assert.match(resumed.view().start, /继续.*3/)
  resumed.press('ok')
  const start = resumed.state.screen.beat
  assert.equal(resumed.view().phase, 'ready')
  assert.equal(resumed.view().count, 1)
  assert.deepEqual(resumed.tick(start + 4), ['/voice/m-strength-biceps-curl.mp3'])
  resumed.tick(start + 8)
  assert.equal(resumed.view().move, title)
  assert.equal(resumed.state.screen.seconds, 0)
  resumed.tick(start + 9)
  assert.equal(resumed.state.screen.seconds, 0.75)
  resumed.press('left', 'left')
  assert.equal(resumed.view().progress.at, 0)
  resumed.press('right', 'back', 'back')
  resumed.press('ok')
  resumed.tick(resumed.state.screen.track.totalBeats)
  resumed.press('back', 'ok')
  assert.equal(resumed.view().progress.at, 0)
})
test('changing sections blends both camera and body, even when interrupted', () => {
  const app = enter({ last: 'strength' })
  app.press('ok', 'right')
  app.tick(app.state.screen.beat + 2)
  for (const key of ['right', 'left', 'right']) {
    const before = app.view()
    app.press(key)
    const after = app.view()
    assert.equal(after.view, before.view)
    assert.equal(after.near, before.near)
    assert.deepEqual(after.pose.shift, before.pose.shift)
    app.tick(app.state.screen.beat + 0.4)
  }
  app.tick(app.state.screen.beat + 2)
  assert.equal(app.view().near, 1)
})
test('a missing online-only category returns after practising offline', () => {
  const app = enter({ last: 'dance', selected: { dance: 'f-second' } })
  app.press('ok')
  app.send({ type: 'catalogue', shelves: { dance: [film, second] } })
  app.press('back', 'back')
  assert.equal(here(app.state).id, 'dance')
  assert.equal(chosen(app.state).film.id, second.id)
})
test('a temporary seated suggestion keeps its posture even if the home choice is a film', () => {
  const app = enter({ selected: { jiamusi: 'f-second' } })
  app.send(catalogue)
  app.send({ type: 'companion', on: true })
  app.press('down', 'left', 'ok')
  app.send({ type: 'answer', turns: app.state.screen.turns, answer: null })
  app.press('right', 'ok')
  assert.equal(app.view().at, 'play')
  assert.equal(app.view().seated, true)
  assert.ok(app.view().pose.rise < -0.35)
  app.press('back', 'back')
  assert.equal(chosen(app.state).film.id, second.id)
})

test('a short online copy cannot erase the saved time, including on the first open', () => {
  const app = enter({ films: { [film.url]: 70 } })
  app.send(catalogue)
  app.press('ok')
  assert.equal(openingTime(app.state.screen, 5), null)
  app.send({ type: 'failed', reason: 'incompatible' })
  assert.equal(openingTime(app.state.screen, 70), null)
  app.send({ type: 'failed', reason: 'incompatible' })
  assert.equal(openingTime(app.state.screen, 150), 70)
  assert.equal(app.state.screen.retryDelay, 0)
  app.press('back')
  assert.equal(app.state.records.films[film.url], 70)
})
test('short practice sessions accumulate only real movement on the same day', () => {
  for (const last of [
    'jiamusi',
    'baduanjin',
    'taichi',
    'yangko',
    'animals',
    'clap',
    'neck',
    'chair',
    'strength',
  ]) {
    let app = enter({ last, care: true })
    app.press('ok')
    const { track, routine } = app.state.screen
    let exercised = 0
    const total = routine.moves.reduce((n, m) => n + m.beats * m.cycles, 0)
    for (const [i, m] of routine.moves.entries()) {
      app.tick(track.starts[i])
      assert.equal(app.state.records.flowers.length, Number(2 * exercised >= total), last)
      app.tick(track.starts[i] + m.beats * m.cycles)
      exercised += m.beats * m.cycles
      assert.equal(app.state.records.flowers.length, Number(2 * exercised >= total), last)
      if (i + 1 === routine.moves.length) break
      app.press('back', 'back')
      app = enter(JSON.parse(JSON.stringify(app.state.records)))
      app.press('ok')
    }
    assert.equal(app.state.screen.at, 'done')
  }
})
test('daily credit for films survives a reload but never crosses midnight', () => {
  const play = (saved, day, played) => {
    const app = enter(saved)
    app.send(catalogue)
    app.press('ok')
    app.send({ type: 'position', day, played, time: app.state.screen.time + played, length: 300 })
    app.press('back')
    return JSON.parse(JSON.stringify(app.state.records))
  }
  const first = play({}, '2027-1-2', 90)
  assert.deepEqual(play(first, '2027-1-3', 70).flowers, [])
  assert.deepEqual(play(first, '2027-1-2', 70).flowers, ['2027-1-2'])
})
test('switching to a shorter copy credits time already watched exactly once', () => {
  const app = enter()
  const day = '2027-1-2'
  app.send(catalogue)
  app.press('ok')
  app.send({ type: 'position', day, played: 120, time: 120, length: 300 })
  assert.deepEqual(app.state.records.flowers, [])
  app.send({ type: 'failed', reason: 'unavailable' })
  assert.equal(openingTime(app.state.screen, 200), 120)
  for (const time of [121, 122]) {
    app.send({ type: 'position', day, played: 1, time, length: 200 })
    assert.deepEqual(app.state.records.flowers, [day])
  }
})
