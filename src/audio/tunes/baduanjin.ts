import { block, chord, drum, melody, type Part, type Tune } from '../score.ts'

/** Original tune in the pentatonic manner of the guqin. Each phrase lasts eight beats, one breath in and one out. */
const EARTH = `5, - 6, 1 | 2 - - - | 3 - 2 1 | 6, - - - |
  5, - 6, 1 | 3 - 2 3 | 1 - 6, 1 | 5, - - -`
const EARTH_CHORDS = '1 5 6 6 1 6 4 5'

const SKY = `1' - - 2' | 3' - 2'1' 6 | 5 - - 6 | 3 - - - |
  2 - 3 5 | 6 - 1' 6 | 5 - 3 2 | 1 - - -`
const SKY_CHORDS = '1 6 1 6 5+1 4 1 1'

const WIND = `6 - - 1' | 2' - 1' 6 | 5 - 6 5 | 3 - - - |
  6 - 1' 2' | 3' - 5' 3' | 2' - 1' 6 | 1' - - -`
const WIND_CHORDS = '6 2 1 6 6 1 5+4 1'

const STILL = `3' - - - | 2' - - - | 1' - 6 - | 5 - - - |
  6 - - - | 5 - 3 - | 2 - 3 2 | 5 - - -`
const STILL_CHORDS = '6 5 4 1 4 1 5 5'

const BELL = drum(
  0.32,
  `G 0 0 0 | 0 0 0 0 | 0 0 0 0 | 0 0 0 0 |
  0 0 0 0 | 0 0 0 0 | 0 0 0 0 | 0 0 0 0`,
)
const STEP = drum(0.34, 'D 0 o 0')
const RIPPLE = chord('zheng', 0.3, -1, '13 45 65 43')
const GROUND = block('bass', 0.55, 38, '1 - - -')
const AIR = block('pad', 0.5, 50, '(123) - - -')
const FLOOR: readonly Part[] = [BELL, STEP, GROUND, AIR]

export const baduanjin: Tune = {
  key: 62,
  gain: 1.11,
  intro: {
    bars: 2,
    chords: '1 1',
    parts: [
      drum(0.34, '(GD) 0 o 0 | D 0 o o'),
      chord('zheng', 0.45, -1, '1 3 4 5 | 6 5 4 3'),
      block('pad', 0.45, 50, '(123) - - - | - - - -'),
    ],
  },
  body: [
    { bars: 8, chords: EARTH_CHORDS, parts: [melody('zheng', 0.85, 0, EARTH), ...FLOOR] },
    { bars: 8, chords: SKY_CHORDS, parts: [melody('flute', 0.62, 0, SKY), RIPPLE, ...FLOOR] },
    {
      bars: 8,
      chords: WIND_CHORDS,
      parts: [
        melody('erhu', 0.62, 0, WIND),
        chord('zheng', 0.32, -1, '1 3 5 3'),
        melody(
          'flute',
          0.3,
          0,
          `0 0 0 0 | 0 0 0 0 | 0 0 0 0 | 0 5 6 1' |
          0 0 0 0 | 0 0 0 0 | 0 0 0 0 | 0 0 0 0`,
        ),
        ...FLOOR,
      ],
    },
    {
      bars: 8,
      chords: EARTH_CHORDS,
      parts: [melody('zheng', 0.7, 0, EARTH), melody('erhu', 0.42, 0, EARTH), ...FLOOR],
    },
    {
      bars: 8,
      chords: STILL_CHORDS,
      parts: [melody('flute', 0.58, 0, STILL), chord('zheng', 0.4, -1, '1 3 4 5'), ...FLOOR],
    },
    {
      bars: 8,
      chords: SKY_CHORDS,
      parts: [melody('flute', 0.52, 0, SKY), melody('zheng', 0.5, 0, SKY), RIPPLE, ...FLOOR],
    },
  ],
}
