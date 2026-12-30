import { block, chord, drum, melody, type Part, type Tune } from '../score.ts'

/**
 * Original tune, written for this app in the spirit of the brisk square dances of the Northeast. It borrows nothing
 * from the songs of the Jiamusi dance film, which are under copyright. The step is slow and the band plays in double
 * time over it: kick on the beat, snare and accordion between the beats.
 */
const THEME = `1'-1'6 5-35 6-61' 5 | 3-35 6-1'6 5-53 2 | 1'-1'6 5-35 6-1'2' 3' | 2'-1'6 56 1' 0`
const THEME_CHORDS = '1+6 6+5 1+6 5+1'

const LIFT = `3'-3'2' 1'6 5-56 1' | 2'-2'1' 61' 2' 5' | 3'-3'5' 3'2'1'- 6-61' 2' | 56 1'2' 1' 0`
const LIFT_CHORDS = '1 2+5 1+2 1'

const BREATH = `6 3' 2' 1'2'6- | 5 61' 3 - | 6 3' 5' 3'2'3'- | 2' 1'6 5 --56`
const BREATH_CHORDS = '6+2 1+6 6+1 2+5'

const CHASE = `5'5'3'- 5'5'3'- 2'3'2'1' 6 | 1'1'6- 1'1'6- 5653 2 |
  5'5'3'- 5'5'3'- 2'3'5'- 3' | 2'2'1'6 561'2' 1'1' 1'`
const CHASE_CHORDS = '1+2 6+5 1+5 2+1'

const ROAD = `6-61' 2'1' 6-56 3 | 5-53 23 5-61' 6 | 6-61' 2'3' 5'3'2'- 1' | 2'2'1'2' 6-56 1' 0`
const ROAD_CHORDS = '6 1 6+1 2+1'

const BASS = block('bass', 0.6, 38, '13 13 13 31')
const OFFBEAT = block('accordion', 0.16, 57, '0(123) 0(123) 0(123) 0(123)')
const PULSE = drum(0.6, 'ks ks ks ks')
const SHAKE = drum(0.14, '0h0h 0h0h 0h0h 0hhh')
const FILL = drum(0.4, '0 0 0 0 | 0 0 0 0 | 0 0 0 0 | 0 0 0dd0 dddd')
const RHYTHM: readonly Part[] = [BASS, OFFBEAT, PULSE, SHAKE, FILL]
const SPARKLE = chord('yangqin', 0.28, 0, '1234 3234 1234 3234')

export const jiamusi: Tune = {
  key: 62,
  gain: 0.955,
  intro: {
    bars: 2,
    chords: '1 5',
    parts: [
      melody('accordion', 0.7, 0, "1'1'1'- 1'1'1'- 565- 1' | 565- 565- 5 0"),
      BASS,
      drum(0.6, 'ks ks ks ks | ks ks ks (ks)ddd'),
      SHAKE,
    ],
  },
  body: [
    { bars: 4, chords: THEME_CHORDS, parts: [melody('accordion', 0.95, 0, THEME), ...RHYTHM] },
    {
      bars: 4,
      chords: THEME_CHORDS,
      parts: [melody('accordion', 0.8, 0, THEME), melody('flute', 0.6, 0, THEME), ...RHYTHM],
    },
    {
      bars: 4,
      chords: LIFT_CHORDS,
      parts: [melody('suona', 0.8, 0, LIFT), melody('yangqin', 0.5, 0, LIFT), ...RHYTHM],
    },
    {
      bars: 4,
      chords: THEME_CHORDS,
      parts: [melody('yangqin', 0.9, 0, THEME), melody('flute', 0.6, 0, THEME), ...RHYTHM],
    },
    {
      bars: 4,
      chords: BREATH_CHORDS,
      parts: [
        melody('erhu', 0.9, 0, BREATH),
        SPARKLE,
        block('pad', 0.4, 55, '(123) - - -'),
        BASS,
        drum(0.6, 'k0 ks k0 ks'),
        SHAKE,
      ],
    },
    {
      bars: 4,
      chords: BREATH_CHORDS,
      parts: [
        melody('erhu', 0.75, 0, BREATH),
        melody('flute', 0.6, 0, BREATH),
        SPARKLE,
        BASS,
        PULSE,
        SHAKE,
        FILL,
      ],
    },
    {
      bars: 4,
      chords: CHASE_CHORDS,
      parts: [
        melody(
          'suona',
          0.72,
          0,
          "5'5'3'- 0 2'3'2'1' 6 | 1'1'6- 0 5653 2 | 5'5'3'- 0 2'3'5'- 3' | 2'2'1'6 561'2' 1'1' 1'",
        ),
        melody('yangqin', 0.85, 0, CHASE),
        melody('flute', 0.6, 0, "0 5'5'3'- 0 0 | 0 1'1'6- 0 0 | 0 5'5'3'- 0 0 | 0 0 0 0"),
        ...RHYTHM,
      ],
    },
    {
      bars: 4,
      chords: LIFT_CHORDS,
      parts: [melody('accordion', 0.85, 0, LIFT), melody('flute', 0.55, 0, LIFT), ...RHYTHM],
    },
    {
      bars: 4,
      chords: ROAD_CHORDS,
      parts: [melody('flute', 0.85, 0, ROAD), SPARKLE, BASS, drum(0.6, 'kc kc kc kc'), SHAKE],
    },
    {
      bars: 4,
      chords: ROAD_CHORDS,
      parts: [melody('accordion', 0.8, 0, ROAD), melody('erhu', 0.6, 0, ROAD), ...RHYTHM],
    },
    {
      bars: 4,
      chords: LIFT_CHORDS,
      parts: [melody('suona', 0.75, 0, LIFT), melody('accordion', 0.6, 0, LIFT), ...RHYTHM],
    },
    {
      bars: 4,
      chords: THEME_CHORDS,
      parts: [
        melody('suona', 0.7, 0, THEME),
        melody('accordion', 0.65, 0, THEME),
        ...RHYTHM,
        drum(0.25, 'g 0 0 0 | 0 0 0 0 | 0 0 0 0 | 0 0 g 0'),
      ],
    },
  ],
}
