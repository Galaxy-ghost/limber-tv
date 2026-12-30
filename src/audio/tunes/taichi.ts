import { block, chord, drum, melody, type Part, type Tune } from '../score.ts'

/**
 * 紫竹调 (Purple Bamboo), a traditional tune of the Shanghai region, used in Huju opera and silk-and-bamboo music.
 * Its author is unknown. Notes checked against the erhu part in 《二胡演奏实用教程》 pp. 163-166,
 * https://orgs.wku.edu/cmc/music/zizhudiao/zizhudiao.pdf. Only the traditional line is used, not that book's
 * accompaniment. Three long notes are held one bar longer so that phrases meet the count of eight.
 * The sections between are original.
 */
const BAMBOO = `6--1' 53 6--1' 53 | 2357 6532 1 --12 | 31' --65 3--5 6561' | 5 --56 3--5 6561' |
  565- --56 1'-65 3561' | 565- -3 55 -1' | 6--5 3 5--2 35 | 1 - - 0 |
  1-16 5653 2321 2 | 35 56 1'--2' 765- | 6 - - 0 |
  1--6 5653 2321 2 | 35 -6 1'-1'2' 765- | 6 - - 0`
const BAMBOO_CHORDS = '6 5+1 1 5+1 5+6 5+1 6+5 1 1+5 1+6 6 1+5 1+6 6'

const POND = `3 - 5 6 | 1' - 6 5 | 3 - 2 3 | 5 - - - |
  6 - 5 3 | 2 - 3 5 | 1 - 2 6, | 1 - - -`
const POND_CHORDS = '1 1+4 6+5 1 6 5 1+5 1'

const MIST = `6 - 1' - | 5 - 3 - | 2 35 65 32 | 1 - - - |
  3 - 1' 6 | 5 - 3 5 | 6 1' 5 6 | 5 - - - |
  1' - 6 5 | 3 - 5 - | 2 3 1 6, | 1 - - -`
const MIST_CHORDS = '6 1 5 1 1+6 1 6+1 5 6+4 1 5+1 1'

const GROUND = block('bass', 0.5, 38, '1 - 1 -')
const AIR = block('pad', 0.45, 50, '(123) - - -')
const STEP = drum(0.26, 'D 0 o 0')
const RIPPLE = chord('zheng', 0.3, -1, '13 45 13 45')
const FLOOR: readonly Part[] = [GROUND, AIR, STEP]

export const taichi: Tune = {
  key: 62,
  gain: 1.12,
  intro: {
    bars: 2,
    chords: '6 6',
    parts: [
      melody('zheng', 0.7, 0, "6-56 1'2'1'7 6765 3235 | 6 - 6 0"),
      block('pad', 0.4, 50, '(123) - - - | - - - -'),
      drum(0.26, 'D 0 o 0 | D 0 o o'),
    ],
  },
  body: [
    { bars: 14, chords: BAMBOO_CHORDS, parts: [melody('flute', 0.62, 0, BAMBOO), RIPPLE, ...FLOOR] },
    {
      bars: 8,
      chords: POND_CHORDS,
      parts: [melody('zheng', 0.8, 0, POND), melody('erhu', 0.3, 0, POND), ...FLOOR],
    },
    {
      bars: 14,
      chords: BAMBOO_CHORDS,
      parts: [melody('erhu', 0.6, 0, BAMBOO), chord('yangqin', 0.3, 0, '0(23) 0(23) 0(23) 0(23)'), ...FLOOR],
    },
    {
      bars: 12,
      chords: MIST_CHORDS,
      parts: [melody('flute', 0.56, 0, MIST), melody('zheng', 0.4, 0, MIST), RIPPLE, ...FLOOR],
    },
  ],
}
