import type { Lang } from '../i18n/types.ts'
import { numeral } from './cloth.ts'
import { type Canvas, mix, petal, petalAngle, ramp } from './cut.ts'
import { ink, white, yolk } from './dye.ts'
import { families } from './fit.ts'

/**
 * Eight petals, eight beats. Only the petal of this beat is painted, over what is already there, because an
 * opening petal never uncovers anything. Milliseconds of the beat are read off the model's own progress.
 */
export interface BeatLook {
  /** Radius in pixels; the origin is the heart of the flower. */
  r: number
  lit: string
  deep: string
  numerals: boolean
  lang: Lang
}

export interface Beat {
  /** Forget what is painted, after a change of size, scene or dye. */
  reset(): void
  draw(ctx: Canvas, look: BeatLook, count: number, beat: number, now: number): void
}

const place = { x: 0, y: 0 }

function digit(ctx: Canvas, look: BeatLook, index: number, size: number, colour: string) {
  if (!look.numerals) return
  numeral(index, look.r, place)
  const px = Math.round(look.r * size)
  ctx.fillStyle = colour
  ctx.font = `900 ${px}px ${families[look.lang]}`
  ctx.textAlign = 'center'
  ctx.fillText(String(index + 1), place.x, place.y + px * 0.36)
}

function outline(ctx: Canvas, look: BeatLook, index: number, open: number) {
  const angle = petalAngle(index)
  ctx.rotate(angle)
  ctx.beginPath()
  petal(ctx, look.r, open, 1)
  ctx.rotate(-angle)
}

function lay(ctx: Canvas, look: BeatLook, index: number, open: number, colour: string) {
  outline(ctx, look, index, open)
  ctx.fillStyle = colour
  ctx.fill()
  // One more pixel hides the soft edge of the colour below.
  ctx.strokeStyle = colour
  ctx.lineWidth = 1.5
  ctx.stroke()
}

/** A number cut to its petal, so that no edge of it outlives the beat. */
function printed(ctx: Canvas, look: BeatLook, index: number, open: number, size: number, colour: string) {
  ctx.save()
  outline(ctx, look, index, open)
  ctx.clip()
  digit(ctx, look, index, size, colour)
  ctx.restore()
}

/** The number is large from the first instant of its beat: white on the cloth, dark where the petal has come. */
function current(ctx: Canvas, look: BeatLook, index: number, open: number) {
  const size = big * mix(0.7, 1, open)
  lay(ctx, look, index, 1, look.deep)
  printed(ctx, look, index, 1, size, white)
  lay(ctx, look, index, open, yolk)
  printed(ctx, look, index, open, size, ink)
}

const small = 0.119,
  big = 0.29

export function createBeat(): Beat {
  let shown = 0,
    settled = false,
    folding = 0,
    length = 750,
    lastBeat = 0,
    lastNow = 0

  /** A quick beat snaps open, a slow one unfolds through most of its length. */
  function opening(beat: number) {
    const slow = ramp(600, 1150, length)
    const t = Math.min(1, (beat * length) / mix(150, 720, slow))
    return mix(1 - (1 - t) ** 3, t * t * (3 - 2 * t), slow)
  }

  function clear(ctx: Canvas, r: number) {
    ctx.clearRect(-r * 1.05, -r * 1.05, r * 2.1, r * 2.1)
  }

  function past(ctx: Canvas, look: BeatLook, index: number) {
    lay(ctx, look, index, 1, look.lit)
    digit(ctx, look, index, small, ink)
  }

  return {
    reset() {
      shown = 0
      folding = 0
    },
    draw(ctx, look, count, beat, now) {
      const run = beat - lastBeat,
        time = now - lastNow
      if (run > 0 && run < 0.5 && time > 0 && time < 200)
        length = mix(length, Math.min(2000, time / run), 0.15)
      lastBeat = beat
      lastNow = now
      if (count !== shown) {
        settled = false
        if (shown && count === shown + 1 && !folding) past(ctx, look, shown - 1)
        else if (shown === 8 && count === 1) folding = 1
        else {
          clear(ctx, look.r)
          folding = 0
          for (let i = 0; i < count - 1; i++) past(ctx, look, i)
        }
        shown = count
      }
      if (settled) return
      const open = opening(beat)
      if (folding) {
        // The next eight begin: unprinted petals open over the printed ones.
        const over = Math.min(1, (beat * length) / 420)
        if (over < 1) {
          for (let i = 0; i < 8; i++) {
            lay(ctx, look, i, i ? over : 1, look.deep)
            if (over > 0.8 || !i) digit(ctx, look, i, small, white)
          }
        } else {
          clear(ctx, look.r)
          folding = 0
        }
      }
      current(ctx, look, count - 1, open)
      settled = open === 1 && !folding
    },
  }
}
