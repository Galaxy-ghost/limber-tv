import type { Lang } from '../i18n/types.ts'
import { sheet } from './cut.ts'

/** Sizes and breaks words by measuring them on a canvas, so that the page is never asked for its layout. */
export const families: Readonly<Record<Lang, string>> = {
  'zh-Hans':
    '"Limber Cut","Source Han Sans SC","Noto Sans CJK SC","PingFang SC","Microsoft YaHei",sans-serif',
  'zh-Hant':
    '"Limber Cut TC","Source Han Sans TC","Noto Sans CJK TC","PingFang TC","Microsoft JhengHei",sans-serif',
  en: '"Limber Cut","Source Han Sans SC","Noto Sans",Roboto,Arial,sans-serif',
  ja: '"Limber Cut JA","Source Han Sans","Noto Sans CJK JP","Hiragino Sans","Yu Gothic",sans-serif',
}

const pen = sheet(1, 1)
const probe = 100

export function widthOf(text: string, lang: Lang, size: number) {
  pen.font = `900 ${probe}px ${families[lang]}`
  return (pen.measureText(text).width * size) / probe
}

const closers = '、。，．！？：；」』）》”’…—ー々ぁぃぅぇぉっゃゅょァィゥェォッャュョ'
const openers = '「『（《“‘'
const wide = '\\u2e80-\\uffef'
// A Latin word with its space, or one wide character with the marks that may not start or end a line.
const unit = new RegExp(
  `[^\\s${wide}]+[${closers}]*\\s*|[${openers}]*[${wide}][${closers}]*\\s*|\\s+|[${openers}]+`,
  'g',
)
/** Japanese has no spaces either, but a word starts where kana ends: 手のひら|打ち, 十字|ステップ. */
const bunsetsu =
  /(?:[\u4e00-\u9fff々]+|[ァ-ヶー]+|[^\s\u3000-\u30ff\u4e00-\u9fff]+)?[ぁ-ん]*[、。！？）」』]*\s*/g
const phrase = /[^，。、！？；,.!?;]+[，。、！？；,.!?;”’」』]*\s*/g
/** The caesura of a seven-character line, 4 + 3, which every Chinese ear puts there. The town keeps its name. */
const caesura = /^(佳木斯|[\u4e00-\u9fff]{4})([\u4e00-\u9fff]{3,4})$/

/** A dot between two facts has nothing to part once the line has ended. */
function close(line: string) {
  return line.replace(/\s*·?\s*$/, '')
}

function wrap(units: readonly string[], widths: readonly number[], room: number) {
  const lines: string[] = []
  let line = '',
    used = 0
  units.forEach((text, i) => {
    const width = widths[i] ?? 0
    if (line && used + width > room) {
      lines.push(close(line))
      line = ''
      used = 0
    }
    line += text
    used += width
  })
  if (line) lines.push(close(line))
  return lines
}

export interface Room {
  width: number
  lines: number
  /** Units the lines may fill together. */
  height?: number
  /** Largest and smallest size. Below the smallest the words may run past the last line. */
  max: number
  min: number
}

export interface Fitted {
  text: string
  size: number
  width: number
  lines: number
}

function set(units: readonly string[], lang: Lang, room: Room, even: boolean): Fitted {
  const widths = units.map((part) => widthOf(part, lang, probe))
  const longest = Math.max(...widths, 1)
  const whole = widths.reduce((sum, part) => sum + part, 0)
  // One slightly smaller line reads better than a broken phrase.
  const single = (room.width / whole) * probe
  const most = even && single > room.max * 0.72 ? Math.min(single, room.max) : room.max
  let size = Math.max(room.min, Math.min(most, (room.width / longest) * probe))
  let lines = wrap(units, widths, (room.width / size) * probe + 0.01)
  const high = room.height || Number.POSITIVE_INFINITY
  while (size > room.min && (lines.length > room.lines || lines.length * size > high)) {
    size = Math.max(room.min, size * 0.97)
    lines = wrap(units, widths, (room.width / size) * probe + 0.01)
  }
  if (even && lines.length > 1) {
    let low = longest,
      space = (room.width / size) * probe
    while (space - low > 4) {
      const middle = (low + space) / 2
      if (wrap(units, widths, middle).length > lines.length) low = middle
      else space = middle
    }
    lines = wrap(units, widths, space + 0.01)
  }
  const width = Math.max(...lines.map((line) => widthOf(line, lang, size)), 0)
  return { text: lines.join('\n'), size, width, lines: lines.length }
}

/**
 * The largest size at which the words fill the room, with lines of about equal length when `even`.
 * Lines end where a reader would breathe as long as that costs little size.
 */
export function fit(text: string, lang: Lang, room: Room, even: boolean): Fitted {
  const words = text.match(lang === 'ja' ? bunsetsu : unit) ?? []
  const loose = set(words.filter(Boolean), lang, room, even)
  if (loose.lines < 2) return loose
  const verse = room.lines > 1 && caesura.exec(text)
  const phrases = verse ? [verse[1] ?? '', verse[2] ?? ''] : (text.match(phrase) ?? [])
  if (phrases.length < 2) return loose
  const breathing = set(phrases, lang, room, even)
  return breathing.lines <= room.lines &&
    breathing.size >= loose.size * 0.78 &&
    breathing.width <= room.width + 1
    ? breathing
    : loose
}
