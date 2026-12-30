import './view.css'
import type { Model, StopId, Tap, View } from '../app/model.ts'
import { joints, project, solve } from '../core/body.ts'
import type { Pose } from '../core/types.ts'
import { type Beat, type BeatLook, createBeat } from './beat.ts'
import { bloomSeconds, covered, type Picture, paint } from './cloth.ts'
import { type Composition, compose, type Scene, type Stage, spot } from './compose.ts'
import { covers } from './covers.ts'
import { type Canvas, mix, ramp } from './cut.ts'
import { type Bounds, clearFace, dancer, dress, reachOf } from './dancer.ts'
import { type Dye, dyeOf, leaf, pink, sky, type Vat } from './dye.ts'
import { createPace } from './pace.ts'
import { cottonSheet } from './screen.ts'
import { outfits } from './wardrobe.ts'
import { createWords } from './words.ts'

/** Milliseconds. */
const walkTime = 700,
  dyeTime = 900
/** Units: the coach's own canvas is only as wide as a coach with a fan can reach. */
const coachWidth = 1360
/** Below this the hips are on the stool, not in a squat. */
const seatedRise = -0.35

const keys: readonly (keyof Stage)[] = ['x', 'y', 'scale', 'fx', 'fy', 'fr', 'flat', 'full', 'crowd']

function sceneOf(model: Model): Scene {
  const scene: Scene = {
    at: model.at,
    phase: 'none',
    care: model.care,
    sitting: false,
    wide: outfits[wearer(model)].fan || wearer(model) === 'cinema',
    choices: model.menu ? model.menu.choices.length : 0,
    length: 0,
  }
  if (model.at === 'play') scene.phase = model.phase
  if (model.at === 'cinema') {
    if (model.page === 'playing') scene.phase = 'film'
    else if (model.stand === 'cinema') scene.phase = 'list'
    else if (model.page === 'list') scene.phase = 'programme'
    else scene.phase = model.cover ? 'loading' : 'paused'
    scene.sitting = model.seated
    scene.length = model.page === 'paused' && model.ready ? 1 : 0
  }
  if (model.at === 'play' || model.at === 'done') scene.sitting = model.pose.rise < seatedRise
  return scene
}

function same(a: Scene | null, b: Scene) {
  return (
    !!a &&
    a.at === b.at &&
    a.phase === b.phase &&
    a.care === b.care &&
    a.sitting === b.sitting &&
    a.wide === b.wide &&
    a.choices === b.choices &&
    a.length === b.length
  )
}

function wearer(model: Model): Vat {
  if (model.at === 'play' || model.at === 'done') return model.routine
  if (model.at === 'cinema') return model.preview?.id ?? model.stand
  if (model.at !== 'square') return model.at
  const n = model.stops.length
  return model.stops[((Math.round(model.position) % n) + n) % n]?.id ?? 'jiamusi'
}

function clock(seconds: number) {
  const s = Math.floor(seconds % 60)
  return `${Math.floor(seconds / 60)}:${s < 10 ? '0' : ''}${s}`
}

export function createView(root: HTMLElement, tap: (tap: Tap) => void): View {
  const stageNode = document.createElement('div')
  stageNode.className = 'view'
  root.appendChild(stageNode)
  function layer(alpha: boolean) {
    const canvas = document.createElement('canvas')
    canvas.setAttribute('aria-hidden', 'true')
    stageNode.appendChild(canvas)
    return canvas.getContext('2d', { alpha, desynchronized: true }) as Canvas
  }
  const cloth = layer(false)
  const cover = covers(stageNode)
  const film = document.createElement('video')
  film.setAttribute('playsinline', '')
  stageNode.appendChild(film)
  const petals = layer(true),
    crowd = layer(true),
    coach = layer(true)
  const words = createWords(stageNode, tap)
  const beat: Beat = createBeat()
  const pace = createPace()

  // Size of the screen: units wide and high, pixels per unit on the page and in the canvases.
  let stale = true,
    width = 1920,
    height = 1080,
    unit = 1,
    fine = 1,
    quick = 1
  let scene: Scene | null = null,
    made: Composition | null = null
  const stage: Stage = { x: 0, y: 0, scale: 1, fx: 0, fy: 0, fr: 1, flat: 1, full: 1, crowd: 0 }
  const from: Stage = { ...stage }
  let moveStart = -1e9,
    crowdAt: number | null = null
  /** Where the coach was drawn last, which is not `stage` while the cloth is close. */
  const shown = { x: 0, y: 0, scale: 1 }
  let vat: Vat | null = null,
    dye: Dye = dyeOf('jiamusi', false),
    under: Dye | null = null,
    dyeStart = -1e9
  let painted = '',
    petalKey = '',
    petalsShown = false,
    who: Vat = 'jiamusi',
    pose: Pose | null = null,
    yaw = 0,
    shift = -1,
    frame = 0,
    paused = false
  const body = joints(),
    at = { x: 0, y: 0, scale: 0 }
  const box: Bounds = { left: 0, top: 0, right: 0, bottom: 0 }
  const coachWas: Bounds = { left: 0, top: 0, right: 0, bottom: 0 },
    crowdWas: Bounds = { left: 0, top: 0, right: 0, bottom: 0 }
  const picture = { stops: [], since: -1, progress: null } as unknown as Picture
  const look: BeatLook = { r: 0, lit: pink, deep: '', numerals: true }

  window.addEventListener('resize', () => {
    stale = true
  })

  const face = new FontFace('Limber Cut', 'url(fonts/limber-cut.woff2)', { weight: '900' })
  face.load().then(
    () => {
      document.fonts.add(face)
      stale = true
    },
    () => {}, // The system's own font is already on the screen.
  )

  function resizeQuick() {
    coach.canvas.width = Math.ceil(Math.min(width, coachWidth) * quick)
    coach.canvas.height = Math.ceil(height * quick)
    crowd.canvas.width = Math.ceil(width * quick)
    crowd.canvas.height = Math.ceil(height * quick)
    for (const { canvas } of [coach, crowd]) {
      canvas.style.width = `${(canvas.width / quick) * unit}px`
      canvas.style.height = `${(canvas.height / quick) * unit}px`
    }
    shift = -1
    crowdAt = null
    paused = false
  }

  function measure() {
    const w = stageNode.clientWidth || 1,
      h = stageNode.clientHeight || 1
    unit = h > w ? w / 1080 : Math.min(w / 1920, h / 1080)
    width = w / unit
    height = h / unit
    fine = unit * Math.min(window.devicePixelRatio || 1, 2, 3840 / Math.max(w, h))
    quick = Math.min(fine, 2560 / Math.max(width, height)) * pace.quality
    cloth.canvas.width = Math.round(width * fine)
    cloth.canvas.height = Math.round(height * fine)
    cloth.canvas.style.width = `${w}px`
    cloth.canvas.style.height = `${h}px`
    resizeQuick()
    painted = ''
  }

  function placeFilm(composition: Composition, phase: Scene['phase'], loaded: boolean) {
    const full = phase === 'film'
    stageNode.className = full ? 'view is-film' : 'view'
    film.style.visibility = full || loaded ? 'visible' : 'hidden'
    const tall = composition.portrait ? (width * 9) / 16 : height
    film.style.width = `${width * unit}px`
    film.style.height = `${tall * unit}px`
    const { screen } = composition
    if (full || !screen) {
      film.style.transform = `translateY(${((height - tall) / 2) * unit}px)`
      return
    }
    const k = (screen.width * 0.955) / width
    const x = screen.x + screen.width * 0.0225,
      y = screen.y + screen.height * 0.5 - (tall * k) / 2 + screen.height * 0.01
    film.style.transform = `translate(${x * unit}px,${y * unit}px) scale(${k})`
  }

  /** One figure on a canvas whose pixels per unit are `k`. Leaves its box in `box`. */
  function figure(
    ctx: Canvas,
    id: Vat,
    p: Pose,
    camera: number,
    x: number,
    y: number,
    scale: number,
    k: number,
    detail: number,
    now: number,
  ) {
    const s = scale * k
    let px = x * k
    const py = y * k
    const water = under && picture.spread < covered ? under.base : dye.base
    const cinema = id === 'cinema' && made?.row.scale
    if (cinema) {
      const w = 1.42 * s
      cottonSheet(ctx, px - (made?.portrait ? 0.72 : 0.55) * s, py - 1.98 * s, w, 0.84 * s, py, true)
      px += (made?.portrait ? 0.36 : 0.62) * s
    }
    project(solve(p), { x: px, y: py, scale: s, yaw: camera }, body)
    clearFace(body)
    reachOf(body, outfits[id], box)
    if (!cinema && (box.right < -2 || box.left > ctx.canvas.width + 2)) return
    const seated = p.rise < seatedRise
    dancer(ctx, body, dress(id, detail * fine), seated, camera, water, (scene?.care ? 0.027 : 0.02) * s, now)
    if (!cinema) return
    box.left = Math.min(box.left, px - 1.3 * s)
    box.right = Math.max(box.right, px + 0.4 * s)
    box.top = Math.min(box.top, py - 2.1 * s)
  }

  function wipe(ctx: Canvas, was: Bounds) {
    if (was.right <= was.left) return
    ctx.clearRect(was.left - 2, was.top - 2, was.right - was.left + 4, was.bottom - was.top + 4)
    was.left = was.right = 0
  }

  function keep(was: Bounds) {
    const empty = was.right <= was.left
    was.left = empty ? box.left : Math.min(was.left, box.left)
    was.top = empty ? box.top : Math.min(was.top, box.top)
    was.right = empty ? box.right : Math.max(was.right, box.right)
    was.bottom = empty ? box.bottom : Math.max(was.bottom, box.bottom)
  }

  function drawCoach(x: number, y: number, scale: number, detail: number, now: number) {
    wipe(coach, coachWas)
    if (!pose || y > height + 600) return
    const half = Math.min(width, coachWidth) / 2
    const left = Math.round((x - half) * unit)
    if (left !== shift) {
      shift = left
      coach.canvas.style.transform = `translate(${left}px,0)`
    }
    figure(coach, who, pose, yaw, x - left / unit, y, scale, quick, detail, now)
    keep(coachWas)
  }

  function neighbours(model: Model, now: number) {
    if (!made || stage.crowd <= 0 || model.at !== 'square') {
      wipe(crowd, crowdWas)
      crowdAt = null
      return
    }
    const { stops, position } = model
    const settled = stage.crowd === 1 && Number.isInteger(position)
    // At rest the two sides never overlap. Give each half its own turn on a slow TV.
    const stagger = pace.quality < 1 && settled && crowdAt === position
    crowdAt = settled ? position : null
    const sideDue = frame % 4 < 2 ? -1 : 1
    if (stagger) {
      const half = crowd.canvas.width / 2
      crowd.clearRect(sideDue < 0 ? 0 : half, 0, half, crowd.canvas.height)
    } else wipe(crowd, crowdWas)
    const n = stops.length,
      middle = Math.round(position)
    const reach = Math.ceil(made.row.seen)
    for (let far = reach; far >= 1; far--) {
      for (let side = -1; side <= 1; side += 2) {
        if (stagger && side !== sideDue) continue
        const index = middle + side * far
        const stop = stops[((index % n) + n) % n]
        if (!stop || far * 2 >= n) continue
        spot(made, index - position, at)
        const x = at.x + side * (1 - stage.crowd) * width * 0.7
        const detail = Math.abs(index - position) < 1 ? stage.scale : made.row.scale
        figure(crowd, stop.id, stop.pose, 0, x, at.y, at.scale, quick, detail, now + index * 700)
        keep(crowdWas)
      }
    }
  }

  function drawPetals(model: Model, now: number, moving: boolean) {
    const counting = model.at === 'play' && model.phase !== 'paused'
    const waiting = model.at === 'talk' && model.waiting
    if (!made || (!counting && !waiting) || stage.flat < 0.99) {
      if (petalsShown) petals.canvas.style.visibility = 'hidden'
      petalsShown = false
      return
    }
    const r = 660
    const key = `${width} ${height} ${fine} ${made.stage.fx}`
    const { canvas } = petals
    if (!petalsShown || petalKey !== key) {
      const left = made.stage.fx - r
      canvas.width = Math.ceil(2 * r * fine)
      canvas.height = Math.ceil(height * fine)
      canvas.style.width = `${(canvas.width / fine) * unit}px`
      canvas.style.height = `${(canvas.height / fine) * unit}px`
      canvas.style.transform = `translate(${left * unit}px,0)`
      canvas.style.visibility = ''
      petalKey = key
      petalsShown = true
      beat.reset()
    }
    if (moving) beat.reset()
    look.r = stage.fr * fine
    look.numerals = made.numerals
    look.deep = dye.deep
    look.lit = pink
    if (model.at === 'play' && model.phase === 'ready') look.lit = sky
    if (model.at === 'play' && model.phase === 'resting') look.lit = leaf
    petals.setTransform(1, 0, 0, 1, (stage.fx - made.stage.fx + r) * fine, stage.fy * fine)
    if (counting) beat.draw(petals, look, model.count, model.beat, now)
    else beat.draw(petals, look, 1 + (Math.floor(now / 460) % 8), (now / 460) % 1, now)
  }

  function drawCloth(model: Model, now: number, moving: boolean) {
    if (!made) return
    const spreading = !!under
    const p = picture
    p.position = model.at === 'square' ? model.position : p.position
    const opening = model.at === 'done' && model.since < bloomSeconds
    const next = model.at === 'play' ? model.next : null
    const progress = model.at === 'play' ? model.done : -1
    const total = model.at === 'play' ? model.total : 0
    const watched = model.at === 'cinema' && model.length ? Math.floor((model.time / model.length) * 8) : -1
    const days = model.at === 'square' ? model.days : 0
    const stops = model.at === 'square' ? model.stops : p.stops
    const key = `${p.position} ${stops.length} ${days} ${progress}/${total} ${watched} ${next ? next.name : ''}`
    if (!moving && !spreading && !opening && key === painted) return
    painted = moving || spreading || opening ? '' : key
    p.width = width
    p.height = height
    p.made = made
    p.stage = stage
    p.dye = dye
    p.under = under
    p.spread = under ? ramp(0, dyeTime, now - dyeStart) : 1
    p.stops = stops
    if (model.at === 'square') p.days = model.days
    p.since = model.at === 'done' ? model.since : -1
    p.progress = progress >= 0 ? { done: progress, total } : watched >= 0 ? { done: watched, total: 8 } : null
    const sliding =
      pace.quality < 1 && model.at === 'square' && (moving || spreading || !Number.isInteger(model.position))
    const pixels = sliding ? quick : fine
    if (cloth.canvas.width !== Math.round(width * pixels)) {
      cloth.canvas.width = Math.round(width * pixels)
      cloth.canvas.height = Math.round(height * pixels)
    }
    cloth.setTransform(pixels, 0, 0, pixels, 0, 0)
    paint(cloth, p)
    if (!made.peek || !next || moving) return
    cloth.setTransform(1, 0, 0, 1, 0, 0)
    figure(cloth, who, next.pose, 0, made.peek.x, made.peek.y, made.peek.scale, fine, made.peek.scale, 0)
  }

  function speak(model: Model) {
    const square = model.at === 'square',
      play = model.at === 'play'
    const n = square ? model.stops.length : 1
    const middle = square ? model.stops[((Math.round(model.position) % n) + n) % n] : null
    words.write('title', middle ? middle.name : play ? model.move : 'title' in model ? model.title : null)
    words.write(
      'cue',
      play
        ? model.cue
        : model.at === 'done'
          ? model.detail
          : model.at === 'cinema' && model.length
            ? `${clock(model.time)} / ${clock(model.length)}`
            : null,
    )
    words.write('say', model.at === 'talk' ? model.say : null)
    words.write('next', play && model.next ? model.next.name : null)
    const place =
      model.at === 'cinema' && model.page === 'list' && model.menu
        ? `${model.menu.focus + 1} / ${model.menu.choices.length}`
        : null
    words.write('label', play && model.next ? model.next.label : place)
    words.write('note', play || model.at === 'cinema' ? model.note : null)
    words.write('start', middle?.start ?? null)
    words.write('days', square ? model.daysText : null)
    words.write('count', play ? String(model.count) : null)
    words.write('source', model.at === 'talk' ? model.source : null)
    words.menu(model.menu, square)
    if (square) words.names(model.stops, model.position, stage.crowd > 0.97)
    else words.names(picture.stops, 0, false)
  }

  function render(model: Model, now: number) {
    frame++
    if (pace.tick(now) && !stale) {
      quick = Math.min(fine, 2560 / Math.max(width, height)) * pace.quality
      resizeQuick()
    }
    const next = sceneOf(model)
    const resized = stale
    if (stale) measure()
    stale = false
    if (resized || !same(scene, next)) {
      const first = !scene || resized || scene.phase === 'film'
      made = compose(next, width, height)
      for (const key of keys) from[key] = first ? made.stage[key] : stage[key]
      if (!first) Object.assign(from, shown)
      moveStart = first ? -1e9 : now
      scene = next
      paused = false
      words.arrange(made, unit)
      placeFilm(made, next.phase, made.loaded)
      painted = ''
      petalKey = ''
    }
    if (!made || !scene) return
    if (scene.phase === 'film' && model.at === 'cinema') {
      words.write('note', model.note)
      return
    }

    const wanted = wearer(model)
    const wantedDye = dyeOf(wanted, model.care)
    if (vat === null) dye = wantedDye
    if (wantedDye !== dye) {
      under = dye
      dye = wantedDye
      dyeStart = now
      petalKey = ''
    }
    vat = wanted
    if (under && now - dyeStart >= dyeTime) {
      under = null
      painted = ''
    }

    const t = ramp(0, walkTime, now - moveStart)
    const moving = now - moveStart < walkTime
    for (const key of keys) stage[key] = mix(from[key], made.stage[key], t)

    if (model.at === 'cinema' && model.cover && moving) {
      // Keep the moving petals on their own side of the words.
      if (made.portrait) stage.fy = Math.min(stage.fy, made.stage.fy)
      else stage.fx = Math.max(stage.fx, made.stage.fx)
    }
    drawCloth(model, now, moving)
    drawPetals(model, now, moving)

    const showingCover = cover(model.at === 'cinema' ? model : null, stage, unit)
    if (model.at !== 'cinema' || model.preview) who = wanted
    if (model.at === 'square') {
      shown.x = stage.x
      shown.y = stage.y
      shown.scale = stage.scale
      const { stops, position } = model
      const n = stops.length,
        middle = Math.round(position)
      const walking = position !== middle
      if (walking || moving || frame % 2 || crowdAt !== position) neighbours(model, now)
      pose = stops[((middle % n) + n) % n]?.pose ?? null
      yaw = 0
      const d = middle - position
      spot(made, d, at)
      const k = made.stage.scale
      drawCoach(
        stage.x + at.x - made.stage.x,
        stage.y + at.y - made.stage.y,
        (stage.scale * at.scale) / k,
        k,
        now,
      )
      // Dress the next ones ahead of time, one now and then, so that walking never waits for scissors.
      if (!walking && !moving && frame % 12 === 0) {
        const ahead = stops[(frame / 12) % n] as { id: StopId }
        dress(ahead.id, k * fine)
      }
    } else {
      neighbours(model, now)
      if (model.at !== 'cinema') pose = model.pose
      else if (model.preview) pose = model.preview.pose
      else if (showingCover || !model.cover) pose = null
      yaw = model.at === 'play' ? model.view : model.at === 'cinema' ? (model.preview?.view ?? 0) : 0
      const close = model.at === 'play' ? made.close : null
      const near = close && model.at === 'play' ? model.near * t : 0
      shown.x = mix(stage.x, close?.x ?? 0, near)
      shown.y = mix(stage.y, close?.y ?? 0, near)
      shown.scale = mix(stage.scale, close?.scale ?? 1, near)
      const outfit = outfits[who]
      const still =
        scene.phase === 'paused' && !moving && !under && !outfit.sash && !outfit.scarf && !outfit.kerchief
      if (!still || !paused) {
        drawCoach(shown.x, shown.y, shown.scale, near && close ? close.scale : made.stage.scale, now)
      }
      paused = still
    }
    speak(model)
  }

  return { render, film }
}
