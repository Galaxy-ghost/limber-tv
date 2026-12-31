import { block, chord, drum, melody, type Part, type Tune } from '../score.ts'

/** Original march. Each two-bar phrase follows one lift and its slower return. */
const CALL = `3 35 1' - | 6 5 32 1 | 2 23 6 - | 5 - 3 2 |
  3 35 1' - | 2' 1' 65 3 | 2 56 3 2 | 1 - 1 0`
const CALL_CHORDS = '1 4+1 2 5 1 5+6 5+1 1'

const TURN = `6 61' 3' - | 2' 1' 6 - | 5 3 23 5 | 2 - 0 35 |
  6 61' 3' - | 5' 3' 2' 1' | 6 5 23 2 | 5 - 5 0`
const TURN_CHORDS = '6 2+4 1 5 6 1+5 4+5 5'

const RETURN = `1' - 3' 2' | 6 5 6 - | 3 56 1' 6 | 5 - 3 - |
  2 35 6 - | 1' 6 35 3 | 2 3 5 2 | 1 - - 0`

const STEP: readonly Part[] = [
  block('bass', 0.62, 38, '1 0 3 0'),
  drum(0.42, 'D o d o | D o d oo'),
  chord('yangqin', 0.27, -1, '0 (23) 0 (23) | 1 32 1 3'),
]

export const strength: Tune = {
  key: 62,
  gain: 1.08,
  intro: {
    bars: 2,
    chords: '1 5',
    parts: [
      melody('accordion', 0.56, 0, "3 35 1' - | 5 3 2 0"),
      drum(0.46, 'D o d o | D d dd d'),
      block('bass', 0.62, 38, '1 0 3 0'),
    ],
  },
  body: [
    { bars: 8, chords: CALL_CHORDS, parts: [melody('accordion', 0.58, 0, CALL), ...STEP] },
    { bars: 8, chords: TURN_CHORDS, parts: [melody('flute', 0.56, 0, TURN), ...STEP] },
    {
      bars: 8,
      chords: CALL_CHORDS,
      parts: [melody('erhu', 0.5, 0, CALL), melody('zheng', 0.46, 0, CALL), ...STEP],
    },
    {
      bars: 8,
      chords: '1 4 6 1 2 4+1 5 1',
      parts: [melody('flute', 0.5, 0, RETURN), block('pad', 0.33, 52, '(123) - - -'), ...STEP],
    },
  ],
}
