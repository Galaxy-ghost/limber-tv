import type { Model } from '../app/model.ts'
import type { Room } from './fit.ts'

/**
 * Where everything stands, in units: 1080 make the short side of the screen. Pure arithmetic, run once
 * per change of scene or size and never in between.
 */
export interface Stage {
  /** The coach's spot on the floor, and units per metre there. */
  x: number
  y: number
  scale: number
  /** The great flower. `flat` 1 stands upright behind the coach, near 0 it lies on the ground. */
  fx: number
  fy: number
  fr: number
  flat: number
  /** Petal width: 1 is full, less is a closing flower. */
  full: number
  /** How much of the square is here: 1 all neighbours, 0 none. */
  crowd: number
}

export interface Box {
  x: number
  y: number
  align: 'left' | 'right'
  /** Which edge of the words `y` names. */
  edge: 'top' | 'bottom'
  room: Room
  leading: number
  even: boolean
  /** Stand clear of another word instead: `y` is then the gap to it. */
  next: WordId | null
}

export interface List {
  x: number
  /** The top of the first row. */
  y: number
  width: number
  pitch: number
  rows: number
  size: number
  grow: number
  detail?: number
  align: 'left' | 'right'
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** The progress bar with its times: the middle of the stem, and the size of words and flowers. */
export interface Vine {
  x: number
  y: number
  width: number
  size: number
  r: number
  /** From the stem down to the middle of the times, or 0 when they stand at its two ends. */
  under: number
  /** Darkens the foot of a film, whose colours nobody knows. */
  shade: boolean
}

export type WordId =
  'title' | 'cue' | 'say' | 'label' | 'next' | 'note' | 'start' | 'days' | 'count' | 'source'

export interface Composition {
  portrait: boolean
  stage: Stage
  /** Where the coach stands when the work is in the neck or the hands: the cloth has come closer. */
  close: { x: number; y: number; scale: number } | null
  words: Partial<Record<WordId, Box>>
  list: List | null
  /** The neighbours' floor line, distances and name size. */
  row: { y: number; scale: number; first: number; step: number; seen: number; name: number; width: number }
  /** Small figure showing the next move. */
  peek: { x: number; y: number; scale: number } | null
  vine: Vine | null
  numerals: boolean
  /** The cotton sheet of the film night. */
  screen: Rect | null
  /** A film hangs on it, so the sheet itself stays white. */
  loaded: boolean
}

/** The parts of a model that decide the composition. */
export interface Scene {
  at: Model['at']
  phase: 'ready' | 'moving' | 'resting' | 'paused' | 'list' | 'programme' | 'loading' | 'film' | 'none'
  care: boolean
  sitting: boolean
  /** An open fan or a cotton sheet needs more room than a body. */
  wide: boolean
  choices: number
  length: number
}

/** Metres from the floor to the fingertips of a raised arm, and with the hips on the stool. */
/** Metres that a foot set toward the viewer shows below the floor line: nearer feet stand lower on the screen. */
function stepOf({ sitting }: Scene) {
  return sitting ? 0.24 : 0.18
}

function reachOf({ sitting, wide }: Scene) {
  return (sitting ? 2.02 : 2.42) + (wide ? 0.28 : 0)
}

function text(
  x: number,
  y: number,
  edge: Box['edge'],
  max: number,
  min: number,
  width: number,
  lines: number,
): Box {
  return {
    x,
    y,
    edge,
    align: 'left',
    room: { max, min, width, lines },
    leading: 1.14,
    even: true,
    next: null,
  }
}

function high(box: Box, height: number): Box {
  return { ...box, room: { ...box.room, height } }
}

function beside(next: WordId, box: Box): Box {
  return { ...box, next }
}

function prose(box: Box): Box {
  return { ...box, leading: 1.36, even: false }
}

function list(x: number, bottom: number, width: number, pitch: number, size: number, rows: number): List {
  return { x, y: bottom - rows * pitch, width, pitch, rows, size, grow: 1.5, align: 'left' }
}

const noRow = { y: 0, scale: 1, first: 0, step: 0, seen: 0, name: 0, width: 0 }

function blank(portrait: boolean, stage: Stage): Composition {
  return {
    portrait,
    stage,
    close: null,
    words: {},
    list: null,
    row: noRow,
    peek: null,
    vine: null,
    numerals: false,
    screen: null,
    loaded: false,
  }
}

function square(scene: Scene, w: number, h: number): Composition {
  const { care } = scene
  const scale = (h - 24) / (reachOf(scene) + stepOf(scene))
  const floor = h - 10 - scale * stepOf(scene)
  const stage = {
    x: w / 2,
    y: floor,
    scale,
    fx: w / 2,
    fy: floor,
    fr: scale * 1.12,
    flat: 0.2,
    full: 1,
    crowd: 1,
  }
  const size = care ? 64 : 54,
    pitch = care ? 100 : 92
  const rows = Math.min(scene.choices, 5)
  const start = text(166, h - 60, 'bottom', care ? 72 : 64, 34, 430, 1)
  const days = text(90, 48, 'top', care ? 60 : 50, 40, 620, 1)
  const step = care ? 330 : 262
  return {
    ...blank(false, stage),
    words: {
      title: high(text(90, h - 176, 'bottom', care ? 178 : 170, 72, 590, 2), 268),
      start,
      days,
    },
    list: { ...list(w - 90, h - 50, 500, pitch, size, rows), align: 'right' },
    row: {
      y: 500,
      scale: care ? 172 : 165,
      first: care ? 610 : 545,
      step,
      seen: care ? 1.6 : 3,
      name: care ? 60 : 44,
      width: care ? 380 : 250,
    },
  }
}

function play(scene: Scene, w: number, h: number): Composition {
  const { care, phase, sitting } = scene
  const paused = phase === 'paused',
    resting = phase === 'resting'
  const x = w - 640
  const full = (h - 24) / (reachOf(scene) + stepOf(scene))
  const lift = 10 + full * stepOf(scene)
  const scale = paused ? full * 0.86 : full
  const stage = {
    x,
    y: h - lift - (paused ? 60 : 0),
    scale,
    fx: x,
    fy: h / 2,
    fr: paused ? 430 : resting ? 540 : care ? 600 : 622,
    flat: 1,
    full: paused ? 0.62 : 1,
    crowd: 0,
  }
  const made = blank(false, stage)
  const width = care ? 640 : 560
  made.numerals = !care && !paused
  if (!paused && !resting) {
    // Wide elbows set the size, room over the head sets the floor, and the legs run off the cloth.
    const near = (w - x) / 0.94
    made.close = { x: x - 40, y: 24 + (sitting ? 1.82 : 2.1) * near, scale: near }
  }
  made.words.title = text(90, 88, 'top', care ? 156 : 138, 72, width, 2)
  if (paused) {
    made.words.note = beside('title', text(90, 24, 'top', care ? 72 : 60, 44, width, 2))
    made.list = list(90, h - 70, 660, care ? 128 : 112, care ? 72 : 62, Math.min(scene.choices, 4))
    return made
  }
  const vine = { x: 90, y: h - 74, size: 0, under: 0, shade: false }
  if (care) {
    made.vine = { ...vine, y: h - 62, width: 560, r: 26 }
    if (phase === 'ready') made.words.cue = beside('title', prose(text(90, 20, 'top', 72, 48, width, 3)))
    made.words.count = text(76, h - 40, 'bottom', 520, 520, 420, 1)
    made.words.note = text(90, h - 500, 'bottom', 78, 56, width, 2)
    if (!resting) return made
    made.words.count = undefined
    made.words.label = beside('next', text(90, 8, 'bottom', 60, 56, width, 1))
    made.words.next = text(90, h - 130, 'bottom', 116, 64, width, 2)
    return made
  }
  made.words.cue = beside('title', prose(text(90, 26, 'top', 52, 40, 540, 3)))
  made.words.note = text(90, h - 474, 'bottom', 72, 44, 540, 2)
  const foot = h - 176
  made.peek = { x: 196, y: foot, scale: resting ? 128 : 112 }
  made.words.label = beside('next', text(330, 4, 'bottom', 44, 40, 320, 1))
  made.words.next = text(330, foot + 14, 'bottom', resting ? 92 : 68, 44, resting ? 400 : 330, 2)
  made.vine = { ...vine, width: 520, r: 25 }
  return made
}

function talk(scene: Scene, w: number, h: number): Composition {
  const { care } = scene
  const x = w - 400
  const scale = (h - 70) / reachOf(scene)
  const stage = { x, y: h - 46, scale, fx: x, fy: h / 2, fr: 500, flat: 1, full: 1, crowd: 0 }
  const made = blank(false, stage)
  made.list = list(90, h - 116, w - 90 - 800, care ? 112 : 102, care ? 66 : 58, Math.min(scene.choices, 3))
  const speech = text(90, 80, 'top', care ? 88 : 80, care ? 56 : 46, w - 90 - 830, 9)
  made.words.say = prose(high(speech, (h - 116 - 3 * made.list.pitch - 110) / 1.36))
  made.words.source = text(90, h - 44, 'bottom', care ? 56 : 40, 40, 900, 1)
  return made
}

function done(scene: Scene, w: number, h: number): Composition {
  const { care, sitting } = scene
  const x = w - 640
  const scale = sitting ? 440 : 380
  const floor = h / 2 + (sitting ? 0.62 : 0.98) * scale
  const stage = { x, y: floor, scale, fx: x, fy: h / 2, fr: 650, flat: 1, full: 1, crowd: 0 }
  const made = blank(false, stage)
  made.words.title = text(90, 110, 'top', 190, 92, 560, 2)
  made.words.cue = beside('title', text(90, 36, 'top', care ? 80 : 68, 44, 540, 2))
  made.list = list(90, h - 70, 570, care ? 124 : 112, care ? 70 : 62, Math.min(scene.choices, 3))
  return made
}

function programme(scene: Scene, w: number, h: number): Composition {
  const { care, phase, choices } = scene
  const tall = h > w
  const x = tall ? 70 : 82
  const width = tall ? 940 : w - (care ? 1172 : 1204)
  const pitch = tall ? Math.min(h * 0.06, care ? 165 : 134) : care ? 158 : 116
  const size = tall ? (care ? 78 : 60) : care ? 62 : 48
  const rows = Math.min(choices, care ? 4 : 6)
  const top = tall ? h * 0.59 : 242
  const fx = tall ? w / 2 : w - 550
  const fy = tall ? h * 0.31 : h / 2
  const fr = tall ? Math.min(516, h * 0.22) : 514
  const scale = fr / (scene.wide ? 1.5 : 1.34)
  const stage = {
    x: fx,
    y: fy + scale * (scene.sitting ? 0.68 : 1.03),
    scale,
    fx,
    fy,
    fr,
    flat: 1,
    full: 1,
    crowd: 0,
  }
  const made = blank(tall, stage)
  if (phase === 'loading') {
    const y = tall ? 55 : rows ? 78 : h * 0.34
    made.words.title = text(x, y, 'top', tall ? 84 : 112, 54, width, 2)
    made.words.note = text(x, tall ? top : h * 0.68, 'top', care ? 84 : 70, 56, width, 1)
    if (rows) made.list = list(x, h - 70, width, pitch, size, rows)
    return made
  }
  made.words.title = text(x, 56, 'top', care ? 108 : 94, 70, width - 196, 1)
  made.words.label = text(x + width - 170, 72, 'top', care ? 58 : 49, 37, 170, 1)
  made.words.note = text(x, top - 64, 'top', care ? 57 : 50, 42, width, 1)
  if (rows) {
    made.list = list(x, top + rows * pitch, width, pitch, size, rows)
    made.list.grow = care ? 1.32 : 1.2
    made.list.detail = care ? 61 : 48
  }
  return made
}

function cinema(scene: Scene, w: number, h: number): Composition {
  const { care, phase } = scene
  const loaded = scene.length > 0
  // Clear of the menu, and of the heads of the audience with the vine and the times above them.
  const height = Math.min(((w - 920) * 9) / 16, h - 517),
    width = (height * 16) / 9
  const stage = {
    x: w - 90 - width / 2,
    y: h + 700,
    scale: 300,
    fx: w - 500,
    fy: h + 400,
    fr: 100,
    flat: 0.2,
    full: 1,
    crowd: 0,
  }
  const made = blank(false, stage)
  made.loaded = loaded
  made.screen = { x: (830 + w - 90 - width) / 2, y: loaded ? 60 : 96, width, height }
  made.words.note = text(90, phase === 'list' ? 325 : h - 200, 'bottom', care ? 64 : 55, 42, 710, 1)
  if (phase === 'film') {
    const size = care ? 108 : 76
    made.vine = { x: 90, y: h - 96, width: w - 180, size, r: care ? 36 : 28, under: 0, shade: true }
    return made
  }
  if (loaded) {
    const y = made.screen.y + height + 52
    made.vine = { x: made.screen.x, y, width, size: care ? 88 : 76, r: 24, under: 86, shade: false }
  }
  made.words.title = text(90, 88, 'top', care ? 128 : 116, 54, 640, 2)
  made.list = list(90, h - 70, 660, care ? 122 : 106, care ? 64 : 54, Math.min(scene.choices, care ? 4 : 5))
  if (phase === 'list' && !scene.length) {
    made.list.detail = care ? 60 : 48
    made.list.y -= made.list.detail * 1.25
  }
  return made
}

function squareTall(scene: Scene, w: number, h: number): Composition {
  const { care } = scene
  const rows = Math.min(scene.choices, 5),
    pitch = Math.min(care ? 142 : 128, h * 0.062)
  const under = h - 70 - rows * pitch
  const title = under - 170,
    floor = title - 270
  const scale = Math.min(scene.wide ? 375 : 500, (floor - 210) / reachOf(scene))
  const stage = {
    x: w / 2,
    y: floor,
    scale,
    fx: w / 2,
    fy: floor,
    fr: scale * 1.05,
    flat: 0.2,
    full: 1,
    crowd: 1,
  }
  const made = blank(true, stage)
  made.words.title = text(70, title, 'bottom', 178, 90, 940, 1)
  made.words.start = text(160, under - 40, 'bottom', care ? 80 : 70, 48, 690, 1)
  made.words.days = text(70, 70, 'top', care ? 76 : 64, 50, 900, 1)
  made.list = list(70, h - 70, 940, pitch, care ? 74 : 64, rows)
  made.list.grow = 1.35
  made.row = {
    y: floor - scale * 1.12,
    scale: scale * 0.37,
    first: 385,
    step: 330,
    seen: 1.6,
    name: care ? 64 : 54,
    width: 236,
  }
  return made
}

function playTall(scene: Scene, w: number, h: number): Composition {
  const { care, phase } = scene
  const paused = phase === 'paused'
  const fy = h * (paused ? 0.4 : 0.465),
    fr = paused ? 400 : Math.min(600, h * 0.245)
  const reach = reachOf(scene)
  const scale = paused ? 330 : Math.min(scene.wide ? 385 : 420, (h * 0.48) / reach)
  const stage = {
    x: w / 2,
    y: fy + scale * reach * 0.5,
    scale,
    fx: w / 2,
    fy,
    fr,
    flat: 1,
    full: paused ? 0.62 : 1,
    crowd: 0,
  }
  const made = blank(true, stage)
  made.numerals = !care && !paused
  // Words stand under the coach here, so the whole body stays, as large as the elbows allow.
  if (!paused && phase !== 'resting') made.close = { x: w / 2, y: h * 0.74, scale: 520 }
  made.words.title = text(70, 70, 'top', care ? 150 : 136, 76, 940, 2)
  if (paused) {
    made.words.note = text(70, h * 0.62, 'top', 72, 56, 940, 1)
    made.list = list(70, h - 80, 940, 150, 78, Math.min(scene.choices, 4))
    made.list.grow = 1.35
    return made
  }
  const foot = h - 170
  made.vine = { x: 90, y: h - (care ? 64 : 76), width: 900, size: 0, r: 28, under: 0, shade: false }
  if (care) {
    if (phase === 'ready') made.words.cue = beside('title', prose(text(70, 18, 'top', 72, 56, 940, 2)))
    made.words.count = text(70, h - 40, 'bottom', 420, 420, 400, 1)
    made.words.note = text(400, h - 100, 'bottom', 84, 60, 620, 3)
    if (phase !== 'resting') return made
    made.words.count = undefined
    made.words.note = text(70, foot - 250, 'bottom', 84, 60, 940, 1)
  } else {
    made.words.note = text(70, foot - 260, 'bottom', 84, 56, 940, 2)
    made.words.cue = beside('title', prose(text(70, 18, 'top', 58, 52, 940, 2)))
    made.peek = { x: 190, y: foot, scale: 118 }
  }
  made.words.label = beside('next', text(350, 4, 'bottom', 60, 52, 660, 1))
  made.words.next = text(350, foot + 12, 'bottom', 96, 56, 660, 1)
  return made
}

function talkTall(scene: Scene, w: number, h: number): Composition {
  const { care } = scene
  const bottom = h - 190
  const pitch = 132,
    top = bottom - 3 * pitch
  const scale = Math.min(330, (h * 0.36) / reachOf(scene))
  const stage = {
    x: w - 330,
    y: top - 60,
    scale,
    fx: w - 330,
    fy: top - 60 - scale,
    fr: 400,
    flat: 1,
    full: 1,
    crowd: 0,
  }
  const made = blank(true, stage)
  made.words.say = prose(high(text(70, 80, 'top', care ? 92 : 84, 58, 940, 12), (stage.fy - 480) / 1.36))
  made.list = list(70, bottom, 940, pitch, care ? 76 : 68, Math.min(scene.choices, 3))
  made.list.grow = 1.35
  made.words.source = text(70, h - 70, 'bottom', 52, 48, 940, 1)
  return made
}

function doneTall(scene: Scene, w: number, h: number): Composition {
  const scale = scene.sitting ? 370 : 320,
    fy = h * 0.52
  const y = fy + (scene.sitting ? 0.62 : 0.98) * scale
  const stage = { x: w / 2, y, scale, fx: w / 2, fy, fr: 530, flat: 1, full: 1, crowd: 0 }
  const made = blank(true, stage)
  made.words.title = text(70, 80, 'top', 190, 100, 940, 1)
  made.words.cue = beside('title', text(70, 24, 'top', 80, 56, 940, 2))
  made.list = list(70, h - 90, 940, 150, scene.care ? 84 : 76, Math.min(scene.choices, 3))
  made.list.grow = 1.35
  return made
}

function cinemaTall(scene: Scene, w: number, h: number): Composition {
  const { care, phase } = scene
  const stage = {
    x: w / 2,
    y: h + 700,
    scale: 300,
    fx: w / 2,
    fy: h + 400,
    fr: 100,
    flat: 0.2,
    full: 1,
    crowd: 0,
  }
  const made = blank(true, stage)
  const note = care ? 77 : 64
  const vine: Vine = { x: 70, y: 0, width: 940, size: care ? 110 : 96, r: 32, under: 122, shade: false }
  if (phase === 'film') {
    // The black over the picture is for the note, the black under it for the vine.
    const edge = (w * 9) / 32
    made.words.note = text(70, h / 2 - edge - 40, 'bottom', note, 48, 940, 1)
    made.vine = { ...vine, y: Math.min(h - 200, h / 2 + edge + 100) }
    return made
  }
  const loaded = scene.length > 0
  const rows = list(70, h - 80, 940, Math.min(140, h * 0.064), care ? 74 : 64, Math.min(scene.choices, 5))
  rows.grow = 1.35
  if (phase === 'list' && !loaded) {
    rows.detail = care ? 70 : 56
    rows.y -= rows.detail * 1.25
  }
  // A tablet is too short for two lines of title over the sheet, or for the times under the vine.
  const short = rows.y < 986 + (loaded ? 290 : 30)
  const y = short ? 270 : 480
  const height = short ? Math.min(506, rows.y - y - (loaded ? 160 : 90)) : 506
  const width = (height * 16) / 9
  made.loaded = loaded
  made.screen = { x: (w - width) / 2, y, width, height }
  made.list = rows
  made.words.title = text(70, 80, 'top', short ? 108 : 130, short ? 56 : 72, 940, short ? 1 : 2)
  made.words.note = text(70, phase === 'list' ? h * 0.58 : h - 70, 'bottom', note, 48, 940, 1)
  if (loaded) made.vine = { ...vine, y: y + height + 88 }
  if (made.vine && short)
    made.vine = { ...made.screen, y: y + height + 75, size: care ? 80 : 72, r: 26, under: 0, shade: false }
  return made
}

const landscape = { square, play, talk, done, cinema }
const tall = { square: squareTall, play: playTall, talk: talkTall, done: doneTall, cinema: cinemaTall }

export function compose(scene: Scene, width: number, height: number): Composition {
  if (scene.phase === 'programme' || scene.phase === 'loading') return programme(scene, width, height)
  return (height > width ? tall : landscape)[scene.at](scene, width, height)
}

/** Floor and scale of a neighbour `d` stops from the middle. One horizon keeps every foot on one ground. */
export function spot(made: Composition, d: number, out: { x: number; y: number; scale: number }) {
  const { stage, row } = made
  const far = Math.abs(d),
    side = d < 0 ? -1 : 1
  const t = Math.min(1, far)
  const horizon = (row.y - (stage.y * row.scale) / stage.scale) / (1 - row.scale / stage.scale)
  out.scale = stage.scale + (row.scale - stage.scale) * t
  out.y = horizon + ((stage.y - horizon) * out.scale) / stage.scale
  out.x = stage.x + side * (t * row.first + Math.max(0, far - 1) * row.step)
}
