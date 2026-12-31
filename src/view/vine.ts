import type { Progress } from '../app/model.ts'
import type { Vine } from './compose.ts'
import { blossom, type Canvas, corolla, dot, flower, sheet } from './cut.ts'
import { hot, ink, pink, white, yolk } from './dye.ts'
import { fit } from './fit.ts'

/**
 * A vine stitched along the cloth: dashes and buds ahead, a whole stem and open flowers behind, and a flower
 * rolling at the present place. It is painted once for each size. After that only transforms and words change.
 */
export function createVine(root: HTMLElement) {
  function add(tag: string, name: string, parent: HTMLElement) {
    const node = document.createElement(tag)
    node.className = name
    parent.appendChild(node)
    return node
  }
  const node = add('div', 'view-vine', root)
  node.setAttribute('aria-hidden', 'true')
  const shade = add('div', 'view-vine-shade', node)
  const line = add('div', 'view-vine-line', node)
  const ahead = add('div', '', line)
  const clip = add('div', 'view-vine-clip', line)
  const behind = add('div', 'view-vine-behind', clip)
  const rider = add('div', 'view-vine-rider', line)
  const elapsed = add('p', 'view-vine-time is-elapsed', node)
  const total = add('p', 'view-vine-time', node)

  let where: Vine | null = null,
    key = '',
    placed = -1,
    length = 0,
    rise = 0,
    pad = 0,
    rolling = 1

  function paint(place: Vine, parts: number, unit: number, fine: number) {
    const step = length / parts
    const bloom = Math.min(place.r, step * 0.42)
    rise = Math.min(place.r * 0.5, step * 0.16)
    rolling = place.r * 1.6
    pad = Math.ceil(rolling * 1.15)
    const thick = place.r * 0.42
    const width = length + 2 * pad,
      height = 2 * (pad + rise)

    function piece(w: number, h: number, parent: HTMLElement, draw: (ctx: Canvas) => void) {
      const ctx = sheet(w * fine, h * fine)
      ctx.canvas.style.width = `${w * unit}px`
      ctx.canvas.style.height = `${h * unit}px`
      ctx.scale(fine, fine)
      draw(ctx)
      parent.textContent = ''
      parent.appendChild(ctx.canvas)
    }
    function stem(ctx: Canvas, colour: string, broad: number, from: number, to: number) {
      ctx.strokeStyle = colour
      ctx.lineWidth = broad
      ctx.beginPath()
      for (let x = from; x < to; x += 4) ctx.lineTo(x, wave(x, parts))
      ctx.lineTo(to, wave(to, parts))
      ctx.stroke()
    }
    function buds(ctx: Canvas, draw: () => void) {
      for (let i = 1; i <= parts; i++) {
        ctx.save()
        ctx.translate(i * step, 0)
        draw()
        ctx.restore()
      }
    }

    piece(width, height, ahead, (ctx) => {
      ctx.translate(pad, height / 2)
      ctx.lineCap = 'round'
      // Whole stitches between two buds, so that none shows half behind one.
      const pitch = step / Math.max(1, Math.round(step / (thick * 4)))
      const stitch = pitch * 0.4
      ctx.setLineDash([stitch, pitch - stitch])
      ctx.lineDashOffset = (stitch - pitch) / 2
      for (let i = 0; i < parts; i++) {
        stem(ctx, ink, thick * 1.7, i * step, (i + 1) * step - thick)
        stem(ctx, white, thick, i * step, (i + 1) * step - thick)
      }
      buds(ctx, () => {
        for (const [colour, r] of [
          [ink, thick * 1.45],
          [white, thick * 1.1],
        ] as const) {
          ctx.fillStyle = colour
          ctx.beginPath()
          dot(ctx, 0, 0, r)
          ctx.fill()
        }
      })
    })
    piece(width, height, behind, (ctx) => {
      ctx.translate(pad, height / 2)
      ctx.lineCap = 'round'
      stem(ctx, ink, thick * 1.9, 0, length)
      stem(ctx, yolk, thick * 1.3, 0, length)
      const open = blossom(bloom * fine, [pink, hot, yolk])
      const size = open.width / fine
      buds(ctx, () => {
        backing(ctx, bloom)
        ctx.drawImage(open, -size / 2, -size / 2, size, size)
      })
    })
    piece(2 * pad, 2 * pad, rider, (ctx) => {
      ctx.translate(pad, pad)
      backing(ctx, rolling)
      flower(ctx, rolling, [yolk, white, hot])
    })
    clip.style.height = `${height * unit}px`
  }

  function backing(ctx: Canvas, r: number) {
    ctx.fillStyle = ink
    ctx.beginPath()
    corolla(ctx, r * 1.1, 0, 1, 1.12)
    ctx.fill()
  }

  function wave(x: number, parts: number) {
    return Math.sin((x / length) * Math.PI * parts) * rise
  }

  function arrange(place: Vine, progress: Progress, unit: number, fine: number) {
    const { words, parts } = progress
    let beside = 0
    if (words && !place.under) {
      // As wide as the whole time from the start, so that the vine never moves for a tenth minute.
      const longest = words.of.length > words.at.length ? words.of : words.at
      const room = { max: place.size, min: place.size, width: place.width, lines: 1 }
      beside = fit(longest.replace(/\d/g, '0'), room, false).width + place.size * 0.4 + place.r
    }
    length = place.width - 2 * beside
    paint(place, parts, unit, fine)
    line.style.transform = `translate(${(place.x + beside - pad) * unit}px,${(place.y - pad - rise) * unit}px)`
    for (const word of [elapsed, total]) {
      word.style.fontSize = `${place.size * unit}px`
      word.style.top = `${(place.y + place.under - place.size / 2) * unit}px`
    }
    elapsed.style.left = `${place.x * unit}px`
    total.style.right = `calc(100% - ${(place.x + place.width) * unit}px)`
    shade.style.display = place.shade ? '' : 'none'
    placed = -1
  }

  function write(word: HTMLElement, text: string) {
    if (word.textContent !== text) word.textContent = text
  }

  return (place: Vine | null, progress: Progress | null, unit: number, fine: number) => {
    const up = !!place && !!progress
    node.style.transition = place ? '' : 'none'
    node.className = up ? 'view-vine is-up' : 'view-vine'
    if (!place || !progress) return
    const { words, parts, at, of } = progress
    const next = `${unit} ${fine} ${parts} ${words ? words.of.length : 0} ${of > 0}`
    if (place !== where || next !== key) {
      where = place
      key = next
      arrange(place, progress, unit, fine)
    }
    write(elapsed, words ? words.at : '')
    write(total, words && of ? words.of : '')
    line.style.visibility = of ? '' : 'hidden'
    if (!of) return
    // Half a pixel is the smallest step anyone sees.
    const x = Math.round(Math.min(1, at / of) * length * unit * 2) / (2 * unit)
    if (x === placed) return
    placed = x
    const seam = (pad + x) * unit
    const wide = (length + 2 * pad) * unit
    clip.style.width = `${wide}px`
    clip.style.transform = `translateX(${seam - wide}px)`
    behind.style.transform = `translateX(${wide - seam}px)`
    rider.style.transform = `translate(${x * unit}px,${(rise + wave(x, parts)) * unit}px) rotate(${x / rolling}rad)`
  }
}
