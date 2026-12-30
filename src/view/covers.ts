import type { CinemaModel } from '../app/model.ts'
import type { Stage } from './compose.ts'
import { corolla, dot, sheet } from './cut.ts'

function cut(image: HTMLImageElement) {
  const size = Math.min(image.naturalWidth, image.naturalHeight, 960)
  const ctx = sheet(size, size)
  const r = size / 2
  ctx.translate(r, r)
  ctx.beginPath()
  corolla(ctx, r, 0, 1, 1)
  // Wide enough that no gap between two petals falls on a face.
  dot(ctx, 0, 0, r * 0.7)
  ctx.clip()
  ctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2)
  return ctx.canvas
}

export function covers(root: HTMLElement) {
  const cache = new Map<string, HTMLCanvasElement | HTMLImageElement>()
  const place = document.createElement('div')
  place.className = 'view-cover'
  root.appendChild(place)
  let shown = ''
  let wanted = ''
  let neighbours: readonly string[] = []
  let last = ''

  function load(url: string) {
    if (cache.has(url)) return
    const image = new Image()
    cache.set(url, image)
    image.onload = () => {
      if (cache.get(url) !== image) return
      cache.set(url, cut(image))
      if (wanted === url) update()
    }
    image.onerror = () => {
      if (cache.get(url) !== image) return
      cache.delete(url)
      if (wanted === url) {
        place.textContent = ''
        shown = ''
      }
    }
    image.src = url
  }

  function update() {
    const bitmap = cache.get(wanted)
    if (!wanted || bitmap instanceof HTMLCanvasElement) {
      place.textContent = ''
      if (bitmap) place.appendChild(bitmap)
      shown = wanted
    }
    // During a fast scroll the old flower keeps one of the three places until the new one is ready.
    const keep = [wanted, shown, ...neighbours].filter(Boolean)
    const urls = Array.from(new Set(keep)).slice(0, 3)
    for (const [url, image] of cache) {
      if (urls.includes(url)) continue
      cache.delete(url)
      if (image instanceof HTMLImageElement) image.removeAttribute('src')
    }
    for (const url of urls) load(url)
  }

  return (model: CinemaModel | null, stage: Stage, unit: number) => {
    const cover = model?.cover ?? ''
    const next = model?.nearby ?? []
    if (wanted !== cover || neighbours[0] !== next[0] || neighbours[1] !== next[1]) {
      wanted = cover
      neighbours = next
      update()
    }
    if (!wanted) return false
    const { fx, fy, fr, flat } = stage
    const transform = `translate(${(fx - fr) * unit}px,${(fy - fr * flat) * unit}px) scale(${(2 * fr * unit) / 100},${(2 * fr * flat * unit) / 100})`
    if (last !== transform) place.style.transform = last = transform
    return !!shown
  }
}
