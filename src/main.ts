import { controls, recovery, standby } from './app/browser.ts'
import { cinema } from './app/film.ts'
import { type Event, initial, reduce } from './app/machine.ts'
import { ask, discover } from './app/network.ts'
import { present } from './app/present.ts'
import { resumeAt } from './app/programmes.ts'
import { localDay, parseRecords, recordDay } from './app/records.ts'
import { music } from './app/sound.ts'
import { flowerBook, restore, save } from './app/storage.ts'
import { createBand } from './audio/band.ts'
import { createView } from './view/index.ts'

const report = recovery()

function run(root: HTMLElement) {
  root.style.position = 'fixed'
  root.style.top = root.style.right = root.style.bottom = root.style.left = '0'
  const now = performance.now()
  let day = localDay(new Date())
  const stored = restore() ?? parseRecords({})
  let state = initial(recordDay(stored, day, false), now)
  const view = createView(root, (tap) => input({ type: 'tap', tap }))
  const band = createBand('/samples')
  const sound = music(band)
  const film = cinema(view.film, send)
  let cancel: (() => void) | null = null
  let rendered = -Infinity
  let lastFrame = now
  let lastWall = Date.now()
  let savedAt = now
  let cancelDiscovery: (() => void) | undefined
  let askedAt = Number.NEGATIVE_INFINITY
  let dirty = true

  function persist(time: number) {
    const { records, screen } = state
    if (screen.at === 'film')
      save({
        ...records,
        films: { ...records.films, [screen.video.url]: resumeAt(screen.time, screen.length) },
      })
    else save(records)
    savedAt = time
  }

  function send(event: Event) {
    const time = performance.now()
    const before = state
    state = reduce(state, event, time)
    if (event.type === 'sleep') sound.silence()
    if (before === state) return
    const { screen, records } = state
    window.limberAtHome = screen.at === 'square' && screen.option === null
    dirty = true
    if (event.type !== 'sleep' && !document.hidden) sound.sync(before, state)
    if (screen.at === 'film' || before.screen.at === 'film') film(screen.at === 'film' ? screen : null)

    if (before.screen.at === 'talk' && before.screen.answer === 'waiting' && screen.at !== 'talk') {
      cancel?.()
      cancel = null
    }
    if (
      screen.at === 'talk' &&
      screen.answer === 'waiting' &&
      (before.screen.at !== 'talk' || screen.turns !== before.screen.turns)
    ) {
      cancel = ask(screen, records, send)
    }
    if (event.type === 'tick' || event.type === 'position') {
      if (records.flowers !== before.records.flowers)
        remember(records.flowers.slice(before.records.flowers.length))
      if (
        records.flowers !== before.records.flowers ||
        records.pending !== before.records.pending ||
        records.moves !== before.records.moves ||
        screen.at !== before.screen.at ||
        time - savedAt >= 5000
      )
        persist(time)
    } else if (
      records !== before.records ||
      event.type === 'sleep' ||
      screen.at === 'film' ||
      (screen.at === 'play' && screen.focus >= 0)
    )
      persist(time)
  }

  function input(event: Event) {
    if (document.hidden) return
    if (state.screen.at !== 'film') band.unlock()
    send(event)
  }

  function draw(time: number) {
    const idle = state.screen.at === 'square' && time - state.lastInput >= 300000
    if (
      !dirty &&
      ((state.screen.at === 'film' && state.screen.ready && state.screen.focus < 0) ||
        (idle && time - rendered < 500))
    )
      return
    const shift = idle
      ? `translate(${0.35 * Math.sin(time / 16000)}%,${0.35 * Math.cos(time / 22000)}%) scale(1.01)`
      : ''
    if (root.style.transform !== shift) root.style.transform = shift
    view.render(present(state, time), time)
    rendered = time
    dirty = false
  }

  function frame() {
    requestAnimationFrame(frame)
    if (document.hidden) return
    const time = performance.now()
    const wall = Date.now()
    const suspended = time - lastFrame > 2000 || wall - lastWall > 2000
    const checkDay = Math.floor(wall / 1000) !== Math.floor(lastWall / 1000)
    lastFrame = time
    lastWall = wall
    try {
      if (suspended) {
        send({ type: 'sleep' })
        askedAt = Number.NEGATIVE_INFINITY
      }
      const { screen } = state
      if (screen.at === 'square' && time - askedAt > 60000) {
        askedAt = time
        cancelDiscovery?.()
        cancelDiscovery = discover(send)
      }
      if (checkDay) {
        day = localDay(new Date(wall))
      }
      if (screen.at === 'play' || screen.at === 'done' || checkDay) {
        const beat = screen.at === 'play' && screen.focus < 0 ? band.beat() : 0
        send({ type: 'tick', beat, day })
      }
      draw(time)
    } catch (error) {
      report(error)
    }
  }

  window.limberAtHome = true
  controls(
    (key, held) => input({ type: 'key', key, held }),
    () => state.screen.at === 'list',
  )
  standby(() => send({ type: 'sleep' }))
  // A TV often starts before its network does.
  for (const change of ['online', 'offline'])
    window.addEventListener(change, () => {
      askedAt = Number.NEGATIVE_INFINITY
    })
  // The film page is drawn only when something changes, and a new shape is a change.
  window.addEventListener('resize', () => {
    dirty = true
  })
  frame()
  const remember = flowerBook(state.records.flowers, (days) => send({ type: 'flowers', days }))
  if (stored.pending !== state.records.pending) persist(now)
  sound.sync(null, state)
}

const app = document.getElementById('app')
if (app) run(app)
