import { block, chord, drum, melody, type Part, type Tune } from '../score.ts'

/**
 * 茉莉花 (Jasmine Flower), a traditional folk song of Jiangsu, in print since the eighteenth century. Its author is
 * unknown. Notes checked against https://www.flutetunes.com/tunes.php?id=713, marked traditional. The last line comes
 * twice and closes on low 5 both times, as it is sung. The sections between are original.
 */
const JASMINE = `3 35 61' 1'6 | 5 56 5 - | 3 35 61' 1'6 | 5 56 5 - |
  5 5 5 35 | 6 6 5 - | 3 23 5 32 | 1 12 1 - |
  32 13 2 -3 | 5 61' 5 - | 2 35 23 16, | 5, - - - |
  6, 6,1 2 -3 | 12 16, 5, - | 6, 6,1 2 -3 | 12 16, 5, -`
const JASMINE_CHORDS = '1+4 1 1+4 1 1 4+1 1 1 1+5 1 5 5 6+5 1+5 6+5 1'

const DUSK = `3' - 2' 1' | 6 - 5 - | 1' - 6 5 | 3 - - - |
  5 - 6 1' | 2' - 1' 6 | 5 - 3 2 | 5 - - -`
const DUSK_CHORDS = '6+5 4+1 4 6 1 5+6 1 5'

const LEAVES = `5 - 3 5 | 6 - 1' 6 | 5 - 3 2 | 3 - - - |
  2 - 3 5 | 6 - 5 3 | 2 - 1 2 | 1 - - -`
const LEAVES_CHORDS = '1 4 1 6 5 4+1 5+1 1'

const AIR = block('pad', 0.42, 53, '(123) - - -')
const GROUND = block('bass', 0.55, 38, '1 - 3 -')
const STEP = drum(0.24, 'D 0 o 0')
const FLOOR: readonly Part[] = [AIR, GROUND, STEP]
const RIPPLE = chord('zheng', 0.32, -1, '13 45 65 43')

export const neck: Tune = {
  key: 65,
  gain: 1.12,
  intro: {
    bars: 2,
    chords: '1 5',
    parts: [
      melody('zheng', 0.7, 0, "3 35 61' 1'6 | 5 56 5 -"),
      block('pad', 0.4, 53, '(123) - - - | (123) - - -'),
      drum(0.24, 'D 0 o 0 | D 0 o o'),
    ],
  },
  body: [
    { bars: 16, chords: JASMINE_CHORDS, parts: [melody('flute', 0.6, 0, JASMINE), RIPPLE, ...FLOOR] },
    {
      bars: 8,
      chords: DUSK_CHORDS,
      parts: [melody('erhu', 0.56, 0, DUSK), chord('zheng', 0.38, -1, '1 3 4 5'), ...FLOOR],
    },
    {
      bars: 16,
      chords: JASMINE_CHORDS,
      parts: [
        melody('erhu', 0.52, 0, JASMINE),
        melody('zheng', 0.45, 0, JASMINE),
        chord('yangqin', 0.22, 0, '0 (23) 0 (23)'),
        ...FLOOR,
      ],
    },
    {
      bars: 8,
      chords: LEAVES_CHORDS,
      parts: [melody('flute', 0.56, 0, LEAVES), melody('zheng', 0.4, 0, LEAVES), RIPPLE, ...FLOOR],
    },
  ],
}
