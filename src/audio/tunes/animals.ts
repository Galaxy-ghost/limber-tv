import { block, chord, drum, melody, type Part, type Tune } from '../score.ts'

/** Original suite. One picture for each animal in the order of the routine, tiger, deer, bear, ape, crane, then a farewell. */
const TIGER = `6, - 1 2 | 3 - - - | 2 - 3 1 | 6, - - - |
  6, - 1 2 | 3 - 5 6 | 3 - 2 1 | 6, - - -`
const TIGER_CHORDS = '6 6 5+1 6 6 1 6+5 6'

const DEER = `1' - 2' 3' | 5' - 3' - | 2' - 3'2' 1' | 6 - - - |
  5 - 6 1' | 2' - 3' - | 2'1' 6 5 6 | 1' - - -`
const DEER_CHORDS = '1 1 5+1 6 1 5+1 2+1 1'

const BEAR = `1 - 1 2 | 3 - 1 - | 5, - 6, 1 | 2 - - - |
  3 - 3 5 | 6 - 5 - | 3 2 1 2 | 1 - - -`
const BEAR_CHORDS = '1 1 1+4 5 1 4+1 1 1'

const APE = `53 5 0 35 | 6 5 3 0 | 23 2 0 12 | 3 2 1 0 |
  53 5 0 35 | 1' 6 5 0 | 6 5 32 3 | 1 - 1 0`
const APE_CHORDS = '1 4+1 5 1 1 1 4+1 1'

const CRANE = `3' - - 5' | 6' - 5' 3' | 5' - - - | 3' - 2' 1' |
  2' - - 3' | 5' - 3' 2' | 1' - 2' 6 | 1' - - -`
const CRANE_CHORDS = '1 4+1 1 6+5 5 1 4+5 1'

const AIR = block('pad', 0.42, 53, '(123) - - -')
const GROUND = block('bass', 0.6, 38, '1 - 3 -')
const STEP = drum(0.36, 'D 0 o 0')
const FLOOR: readonly Part[] = [AIR, GROUND, STEP]
const RIPPLE = chord('zheng', 0.3, -1, '13 45 65 43')

export const animals: Tune = {
  key: 65,
  gain: 1.12,
  intro: {
    bars: 2,
    chords: '6 6',
    parts: [
      drum(0.45, '(DG) 0 D 0 | D 0 dd d'),
      melody('zheng', 0.7, -1, "6 - 1' 2' | 3' - 2'1' 6"),
      block('pad', 0.4, 53, '(123) - - - | - - - -'),
    ],
  },
  body: [
    {
      bars: 8,
      chords: TIGER_CHORDS,
      parts: [
        melody('zheng', 0.8, 0, TIGER),
        melody('erhu', 0.5, 0, TIGER),
        AIR,
        GROUND,
        drum(0.5, 'D 0 D dd'),
        drum(0.3, 'G 0 0 0 | 0 0 0 0 | 0 0 0 0 | 0 0 0 0 | 0 0 0 0 | 0 0 0 0 | 0 0 0 0 | 0 0 0 0'),
      ],
    },
    { bars: 8, chords: DEER_CHORDS, parts: [melody('flute', 0.62, 0, DEER), RIPPLE, ...FLOOR] },
    {
      bars: 8,
      chords: BEAR_CHORDS,
      parts: [
        melody('accordion', 0.55, 0, BEAR),
        melody('zheng', 0.5, -1, BEAR),
        AIR,
        block('bass', 0.7, 38, '1 0 1 0'),
        drum(0.5, 'D 0 D 0'),
      ],
    },
    {
      bars: 8,
      chords: APE_CHORDS,
      parts: [
        melody('yangqin', 0.8, 0, APE),
        melody(
          'flute',
          0.4,
          0,
          "0 0 5'3' 0 | 0 0 0 3'5' | 0 0 2'3' 0 | 0 0 0 1'2' | 0 0 5'3' 0 | 0 0 0 5' | 0 0 0 0 | 0 0 0 0",
        ),
        block('bass', 0.6, 38, '1 0 3 0'),
        block('pad', 0.3, 53, '(123) - - -'),
        drum(0.36, 'D 0 (ow) 0w'),
      ],
    },
    {
      bars: 8,
      chords: CRANE_CHORDS,
      parts: [melody('flute', 0.56, 0, CRANE), chord('zheng', 0.34, -1, '1 3 4 5'), ...FLOOR],
    },
    {
      bars: 8,
      chords: DEER_CHORDS,
      parts: [melody('erhu', 0.52, 0, DEER), melody('flute', 0.36, 0, DEER), RIPPLE, ...FLOOR],
    },
  ],
}
