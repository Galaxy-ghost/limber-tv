import type { Menu, Stop, Tap } from '../app/model.ts'
import type { Lang } from '../i18n/types.ts'
import { type Composition, type List, spot, type WordId } from './compose.ts'
import { blossom } from './cut.ts'
import { hot, pink, yolk } from './dye.ts'
import { type Fitted, families, fit } from './fit.ts'

/** All words are DOM text. Nothing here reads layout, and nothing is written unless it changed. */
export interface Words {
  /** A new scene, size, language or font: every word finds its place again. */
  arrange(made: Composition, lang: Lang, unit: number): void
  write(id: WordId, text: string | null): void
  /** `start` takes the light while no choice has it. */
  menu(menu: Menu | null, start: boolean): void
  names(stops: readonly Stop[], position: number, shown: boolean): void
}

const tags: readonly (readonly [WordId, string])[] = [
  ['title', 'h1'],
  ['cue', 'p'],
  ['say', 'p'],
  ['next', 'p'],
  ['label', 'p'],
  ['note', 'p'],
  ['start', 'p'],
  ['days', 'p'],
  ['count', 'p'],
  ['source', 'p'],
]

interface Word {
  node: HTMLElement
  text: string
  era: number
  flip: boolean
  fitted: Fitted | null
  /** Edges in units, for a word that stands beside this one. */
  top: number
  bottom: number
}

interface Row {
  node: HTMLElement
  text: string
  era: number
  width: number
}

const cursorPetals = [pink, hot, yolk] as const

export function createWords(root: HTMLElement, tap: (tap: Tap) => void): Words {
  let made: Composition | null = null,
    lang: Lang = 'zh-Hans',
    unit = 1,
    era = 0

  function add(tag: string, parent: HTMLElement) {
    const node = document.createElement(tag)
    parent.appendChild(node)
    return node
  }

  const words = {} as Record<WordId, Word>
  for (const [id, tag] of tags) {
    const node = add(tag, root)
    node.setAttribute('data-word', id)
    words[id] = { node, text: '', era: -1, flip: false, fitted: null, top: 0, bottom: 0 }
  }
  words.title.node.setAttribute('aria-live', 'polite')
  words.say.node.setAttribute('aria-live', 'polite')
  words.count.node.setAttribute('aria-hidden', 'true')

  const nameList = add('div', root)
  const names: Row[] = []
  const listNode = add('ul', root)
  listNode.className = 'view-list'
  listNode.setAttribute('role', 'listbox')
  const rows: Row[] = []
  const cursor = add('div', root)
  cursor.className = 'view-cursor'
  cursor.setAttribute('aria-hidden', 'true')
  let menuEra = -1,
    lastFocus = -2,
    lastChoices = '',
    lastStart = false
  let nameEra = -1,
    lastPosition = -1,
    lastShown = false,
    lastCount = 0

  // A finger never moves the browser's own focus: keys belong to the app.
  root.addEventListener('mousedown', (event) => event.preventDefault())
  root.addEventListener('click', (event) => {
    const target = (event.target as Element).closest('[data-on]')
    const index = Number(target?.getAttribute('data-index'))
    if (target?.getAttribute('data-on') === 'choice') tap({ on: 'choice', index })
    else if (target) tap({ on: 'stop', index })
    else tap({ on: 'stage' })
  })

  function px(units: number) {
    return `${Math.round(units * unit * 10) / 10}px`
  }

  function row(pool: Row[], parent: HTMLElement, tag: string, on: string, index: number) {
    const known = pool[index]
    if (known) return known
    const node = add(tag, parent)
    node.setAttribute('data-on', on)
    node.setAttribute('data-index', String(index))
    const made = { node, text: '', era: -1, width: 0 }
    pool.push(made)
    return made
  }

  function light(x: number, y: number, r: number) {
    cursor.style.visibility = ''
    cursor.style.transform = `translate(${px(x - r)},${px(y - r)})`
    const size = Math.round(r * unit)
    if (cursor.getAttribute('data-r') === String(size)) return
    const source = blossom(size, cursorPetals)
    const canvas = source.cloneNode() as HTMLCanvasElement
    canvas.getContext('2d')?.drawImage(source, 0, 0)
    cursor.textContent = ''
    cursor.appendChild(canvas)
    cursor.setAttribute('data-r', String(size))
  }

  function choice(item: Row, text: string, list: List) {
    if (item.text === text && item.era === era) return
    const gutter = list.align === 'left' ? list.size * 1.35 : 0
    const room = { max: list.size, min: Math.min(list.size, 44), width: list.width - gutter, lines: 1 }
    const fitted = fit(text, lang, room, false)
    const { style } = item.node
    item.node.textContent = text
    item.text = text
    item.era = era
    item.width = Math.min(fitted.width, room.width)
    style.fontSize = px(fitted.size)
    style.lineHeight = px(list.pitch)
    style.maxWidth = px(room.width)
    const right = list.align === 'right'
    style.left = right ? 'auto' : px(list.x + gutter)
    style.right = right ? `calc(100% - ${px(list.x)})` : 'auto'
    style.transformOrigin = right ? '100% 50%' : '0 50%'
  }

  return {
    arrange(next, nextLang, nextUnit) {
      made = next
      lang = nextLang
      unit = nextUnit
      era++
      root.style.fontFamily = families[lang]
    },

    write(id, text) {
      const word = words[id],
        box = made?.words[id]
      const want = (box && text) || ''
      if (word.text === want && word.era === era) return
      const { node } = word
      const fresh = word.text !== want
      word.text = want
      word.era = era
      node.style.visibility = want ? '' : 'hidden'
      if (!want || !box) {
        node.textContent = ''
        return
      }
      const fitted = fit(want, lang, box.room, box.even)
      word.fitted = fitted
      node.textContent = fitted.text
      const height = fitted.lines * fitted.size * box.leading
      node.style.fontSize = px(fitted.size)
      node.style.lineHeight = String(box.leading)
      node.style.left = px(box.x)
      const other = box.next && words[box.next]
      const down = box.edge === 'top'
      const y = !other ? box.y : down ? other.bottom + box.y : other.top - box.y
      word.top = down ? y : y - height
      word.bottom = word.top + height
      node.style.top = px(word.top)
      for (const [beside] of tags) if (made?.words[beside]?.next === id) words[beside].era = -1
      if (!fresh || id === 'count' || id === 'start') return
      word.flip = !word.flip
      node.style.animation = `view-in-${word.flip ? 'a' : 'b'} 0.36s ease-out`
    },

    menu(menu, start) {
      const list = made?.list
      const choices = (list && menu?.choices) || null
      const focus = menu ? menu.focus : -1
      const texts = choices ? choices.map((item) => item.text).join('\n') : ''
      if (menuEra === era && lastFocus === focus && lastChoices === texts && lastStart === start) return
      menuEra = era
      lastFocus = focus
      lastChoices = texts
      lastStart = start
      const startLit = start && focus < 0
      words.start.node.style.transform = startLit ? 'scale(1.22)' : 'none'
      cursor.style.visibility = 'hidden'
      const box = made?.words.start,
        fitted = words.start.fitted
      if (startLit && box && fitted) light(box.x - 42, box.y - fitted.size * 0.57, 34)
      const count = choices ? choices.length : 0
      const first = list ? Math.max(0, Math.min(focus - (list.rows >> 1), count - list.rows)) : 0
      for (let i = 0; i < Math.max(count, rows.length); i++) {
        const item = row(rows, listNode, 'li', 'choice', i)
        const place = i - first
        const seen = list && choices && i < count && place >= 0 && place < list.rows
        item.node.style.visibility = seen ? '' : 'hidden'
        if (!seen) {
          item.node.removeAttribute('role')
          continue
        }
        choice(item, choices[i]?.text ?? '', list)
        const lit = i === focus
        const gutter = list.align === 'left' ? list.size * 1.35 : list.size * 1.2
        const grow = lit ? Math.max(1, Math.min(list.grow, (list.width - gutter) / item.width)) : 1
        item.node.setAttribute('role', 'option')
        item.node.setAttribute('aria-selected', String(lit))
        item.node.style.transform = `translateY(${px(list.y + place * list.pitch)}) scale(${grow})`
        if (!lit) continue
        const r = list.size * 0.62
        const x = list.align === 'left' ? list.x + r * 0.95 : list.x - item.width * grow - r - list.size * 0.3
        light(x, list.y + (place + 0.5) * list.pitch, r)
      }
    },

    names(stops, position, shown) {
      const same = position === lastPosition && shown === lastShown && stops.length === lastCount
      if (!made || (nameEra === era && same)) return
      const { row: place } = made
      const at = { x: 0, y: 0, scale: 0 }
      stops.forEach((stop, i) => {
        const item = row(names, nameList, 'div', 'stop', i)
        const { style } = item.node
        const n = stops.length
        const d = ((((i - position + n / 2) % n) + n) % n) - n / 2
        const seen = shown && Math.abs(d) >= 0.6 && Math.abs(d) <= place.seen - 0.5
        style.visibility = seen ? '' : 'hidden'
        if (!seen || !made) return
        const tall = place.scale * 2
        if (item.text !== stop.name || item.era !== era) {
          item.text = stop.name
          item.era = era
          const fitted = fit(
            stop.name,
            lang,
            { max: place.name, min: Math.min(40, place.name), width: place.width, lines: 2 },
            true,
          )
          item.node.textContent = fitted.text
          style.width = px(place.width)
          style.paddingTop = px(tall + place.scale * 0.16)
          style.fontSize = px(fitted.size)
          style.lineHeight = '1.1'
        }
        spot(made, d, at)
        style.transform = `translate(${px(at.x - place.width / 2)},${px(at.y - tall)})`
      })
      nameEra = era
      lastPosition = position
      lastShown = shown
      lastCount = stops.length
    },
  }
}
