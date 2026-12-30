import { block, chord, drum, melody, type Part, type Tune } from '../score.ts'

/**
 * 数蛤蟆 (Counting Toads), a traditional folk song of Sichuan taught in every primary school. Its author is unknown.
 * Notes checked against https://www.everyonepiano.cn/Number-9399.html. One bar of claps is added to its seven so
 * that the verse fills four counts of eight. The sections between are original and leave a gap to clap in.
 */
const TOADS = `53 53 51 2 | 53 53 51 2 | 53 53 1-23 2--1 | 6,16,1 2 1-16, 5, |
  6,16,1 2 1-16, 5, | 3523 5 31 2 | 3523 5 31 2 |`
const TOADS_CHORDS = '1 1 1 6+1 6+1 1 1 5'

const ANSWER = `1' 6 1' 0 | 5 3 5 0 | 6 5 3 5 | 2 - - 0 |
  1' 6 1' 0 | 5 3 5 0 | 6 5 32 3 | 1 - - 0`
const ANSWER_CHORDS = '4 1 4+1 5 4 1 4+1 1'

const STROLL = `3 - 5 - | 6 1' 5 - | 3 5 6 5 | 3 - 2 - |
  1 - 3 - | 5 6 3 - | 2 3 2 6, | 1 - - 0`
const STROLL_CHORDS = '1 4+1 1+4 1+5 1 1 5 1'

const CLAP_BREAK = drum(
  0.62,
  `0 0 0 0 | 0 0 0 0 | 0 0 0 0 | 0 0 0 0 |
  0 0 0 0 | 0 0 0 0 | 0 0 0 0 | c c cc c`,
)
const BASS = block('bass', 0.65, 38, '1 3 1 3')
const COMP = block('accordion', 0.16, 57, '0(123) 0(123) 0(123) 0(123)')
const WALK = drum(0.5, 'k o k o')
const TICKING = drum(0.26, 'w ww w ww')
const RHYTHM: readonly Part[] = [BASS, COMP, WALK, TICKING]
const VERSE: readonly Part[] = [CLAP_BREAK, ...RHYTHM]

export const clap: Tune = {
  key: 67,
  gain: 1.175,
  intro: {
    bars: 2,
    chords: '1 5',
    parts: [
      melody('yangqin', 0.7, 0, '53 53 51 2 | 53 53 5 0'),
      block('bass', 0.6, 38, '1 3 1 3'),
      drum(0.5, 'k o k o | k o (kc) c'),
    ],
  },
  body: [
    { bars: 8, chords: TOADS_CHORDS, parts: [melody('yangqin', 0.85, 0, `${TOADS} 0 0 0 0`), ...VERSE] },
    {
      bars: 8,
      chords: TOADS_CHORDS,
      parts: [
        melody('flute', 0.6, 0, `${TOADS} 0 0 0 0`),
        melody('yangqin', 0.4, 0, `${TOADS} 0 0 0 0`),
        ...VERSE,
      ],
    },
    {
      bars: 8,
      chords: ANSWER_CHORDS,
      parts: [
        melody('accordion', 0.7, 0, ANSWER),
        ...RHYTHM,
        drum(0.6, '0 0 0 c | 0 0 0 c | 0 0 0 0 | 0 0 c c | 0 0 0 c | 0 0 0 c | 0 0 0 0 | 0 c c c'),
      ],
    },
    {
      bars: 8,
      chords: TOADS_CHORDS,
      parts: [
        melody('accordion', 0.6, 0, `${TOADS} 0 0 0 0`),
        melody('yangqin', 0.4, 1, `${TOADS} 0 0 0 0`),
        ...VERSE,
      ],
    },
    {
      bars: 8,
      chords: STROLL_CHORDS,
      parts: [
        melody('erhu', 0.6, 0, STROLL),
        chord('yangqin', 0.32, -1, '13 45 43 45'),
        block('pad', 0.35, 55, '(123) - - -'),
        block('bass', 0.6, 38, '1 - 3 -'),
        drum(0.45, 'k 0 k 0'),
        drum(0.34, '0 c 0 c'),
      ],
    },
    {
      bars: 8,
      chords: TOADS_CHORDS,
      parts: [
        melody('erhu', 0.5, 0, `${TOADS} 0 0 0 0`),
        melody('yangqin', 0.6, 0, `${TOADS} 0 0 0 0`),
        ...VERSE,
      ],
    },
    {
      bars: 8,
      chords: ANSWER_CHORDS,
      parts: [
        melody('flute', 0.6, 0, ANSWER),
        melody('accordion', 0.4, 0, ANSWER),
        ...RHYTHM,
        drum(0.6, '0 0 0 c | 0 0 0 c | 0 0 0 0 | 0 0 c c | 0 0 0 c | 0 0 0 c | 0 0 0 0 | 0 c c c'),
      ],
    },
    {
      bars: 8,
      chords: '1 1 1 6+1 6+1 1 1 1',
      parts: [
        melody('flute', 0.55, 0, `${TOADS} 0 0 0 0`),
        melody('accordion', 0.45, 0, `${TOADS} 23 21 1 0`),
        melody('yangqin', 0.5, 0, `${TOADS} 23 21 1 0`),
        ...RHYTHM,
      ],
    },
  ],
}
