import { block, chord, drum, melody, type Part, type Tune } from '../score.ts'

/**
 * 杨柳青 (Green Willow), a traditional folk song of Yangzhou. Its author is unknown. Notes checked against
 * https://orgs.wku.edu/cmc/music/folk/yangliuqing.pdf, marked 扬州民歌. One bar of 2/4 is held at the end so that
 * the verse fills six counts of eight. The sections between are original.
 */
const WILLOW = `1'--6 53 1'--6 5 | 61' 56 5 31 | 23 21 2 - |
  2--3 55 1' 2'-1'6 | 5 53 2--3 56 | 35 32 11 1 |
  53 56 11 1 | 35 61' 11 1 | 61' 65 61' 65 |
  1'-1'1' 1'6 53 56 | 1' 2'1' 65 32 | 11 1 - 0`
const WILLOW_CHORDS = '1 4+1 5 5+1 1+5 1 1 1 4 1 1+4 1'

const BOAT = `3 - 5 6 | 1' - 6 5 | 6 1' 2' 1' | 6 - 5 - |
  3 - 5 6 | 1' - 2' 3' | 2' 1' 6 1' | 5 - - -`
const BOAT_CHORDS = '1 4 4+5 4+1 1 1+5 5+4 5'

const MARKET = `1 3 5 3 | 6 5 3 - | 2 3 5 3 | 2 - - - |
  1 3 5 6 | 1' 6 5 - | 3 5 2 3 | 1 - 1 0`
const MARKET_CHORDS = '1 4+1 5+1 5 1 4+1 1+5 1'

const BASS = block('bass', 0.62, 38, '1 3 1 3')
const COMP = chord('yangqin', 0.26, 0, '0(23) 0(23) 0(23) 0(23)')
const WALK = drum(0.42, 'D o d o')
const SPARK = drum(0.2, 'w 0w w 0w')
const RHYTHM: readonly Part[] = [BASS, COMP, WALK, SPARK]

export const chair: Tune = {
  key: 65,
  gain: 1.12,
  intro: {
    bars: 2,
    chords: '4 1',
    parts: [
      melody('flute', 0.6, 0, "61' 65 61' 65 | 11 1 11 1"),
      block('bass', 0.6, 38, '1 3 1 3'),
      drum(0.42, 'D o d o | D o dd d'),
    ],
  },
  body: [
    { bars: 12, chords: WILLOW_CHORDS, parts: [melody('flute', 0.62, 0, WILLOW), ...RHYTHM] },
    {
      bars: 8,
      chords: BOAT_CHORDS,
      parts: [
        melody('erhu', 0.58, 0, BOAT),
        chord('zheng', 0.32, -1, '13 45 65 43'),
        block('pad', 0.36, 53, '(123) - - -'),
        block('bass', 0.6, 38, '1 - 3 -'),
        drum(0.4, 'D 0 d 0'),
      ],
    },
    {
      bars: 12,
      chords: WILLOW_CHORDS,
      parts: [melody('accordion', 0.56, 0, WILLOW), melody('yangqin', 0.5, 0, WILLOW), BASS, WALK, SPARK],
    },
    {
      bars: 8,
      chords: MARKET_CHORDS,
      parts: [
        melody('zheng', 0.8, 0, MARKET),
        melody(
          'flute',
          0.4,
          0,
          "0 0 0 0 | 0 0 0 35 | 0 0 0 0 | 0 2 3 5 | 0 0 0 0 | 0 0 0 61' | 0 0 0 0 | 0 0 0 0",
        ),
        ...RHYTHM,
      ],
    },
    {
      bars: 12,
      chords: WILLOW_CHORDS,
      parts: [melody('erhu', 0.5, 0, WILLOW), melody('flute', 0.46, 0, WILLOW), ...RHYTHM],
    },
  ],
}
