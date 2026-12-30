import { block, chord, drum, melody, type Part, type Tune } from '../score.ts'

/**
 * 小拜年 (A New Year Call), a traditional folk song of the Northeast that became the best known opening song of
 * 二人转. Its author is unknown. Notes checked against bars 5-22, the sung part, of
 * https://www.everyonepiano.cn/Music-6372.html, marked 东北民歌. That page's interlude and piano part are not used.
 * The sections between are original. The drums say 咚咚锵 咚咚锵 咚锵咚锵咚咚锵, the call people chant for the
 * Northeast yangko: drum on 咚, cymbals and gong on 锵.
 */
const NEW_YEAR = `66 35 6 6 | 05' 3'2' 2'7 6 | 2'2' 2'2' 2' 676- | 5 -3 23 5 |
  06 -6 6 6 | 05' 3'2' 2'7 6 | 2' 2'2' 35 6-76 | 5 -3 23 5 |
  3 -5 6 61' | 65 5 53 2 | 5--3 56 53 2 | 5 53 2 - |
  6 65 6 5'3' | 2' 2' - 3'5' | 5'3' -2' 2' 7 | 6-76 56 2'7 6 |
  5 5 - 676- | 5 - - 0 | 0 0 0 0 | 0 0 0 0`
const NEW_YEAR_CHORDS = '6 5+6 2 5 6 5+6 2+1 5 6 1+5 1+5 5 6 2 5 2+5 5 5 5 5'

const TEASE = `5' 5'3' 2' 3' | 5' - - 0 | 2' 2'7 6 7 | 2' - - 0 |
  5 56 1' 2' | 3'5' 3'2' 1' - | 2' 2'7 65 6 | 5 - - 0`
const TEASE_CHORDS = '5 1 5+2 5 1 1 5+2 5'

const DRUM_CALL = `(Dd)d D dd D | dD dD dd D`
const CYMBAL_CALL = `0 z 0 z | 0z 0z 0 z`
const BIG_DRUM = drum(0.48, DRUM_CALL)
const CYMBALS = drum(0.2, CYMBAL_CALL)
const GONG = drum(0.3, 'g 0 0 0 | 0 0 0 0')
const YANGKO: readonly Part[] = [BIG_DRUM, CYMBALS, GONG]
const BASS = block('bass', 0.6, 38, '1 3 1 3')
const COMP = chord('yangqin', 0.26, 0, '0(23) 0(23) 0(23) 0(23)')

export const yangko: Tune = {
  key: 62,
  gain: 0.955,
  intro: {
    bars: 2,
    chords: '5',
    parts: [BIG_DRUM, CYMBALS, drum(0.4, 'g 0 0 0 | 0 0 0 0')],
  },
  body: [
    {
      bars: 20,
      chords: NEW_YEAR_CHORDS,
      parts: [melody('suona', 0.9, 0, NEW_YEAR), BASS, COMP, ...YANGKO],
    },
    {
      bars: 8,
      chords: TEASE_CHORDS,
      parts: [
        melody('flute', 0.62, 0, TEASE),
        melody(
          'suona',
          0.5,
          0,
          "0 0 0 0 | 0 0 5'3' 5' | 0 0 0 0 | 0 0 2'7 2' | 0 0 0 0 | 0 0 0 0 | 0 0 0 0 | 0 0 56 5",
        ),
        BASS,
        COMP,
        drum(0.5, 'D 0 dd 0'),
        drum(0.3, 'w o w o'),
      ],
    },
    {
      bars: 20,
      chords: NEW_YEAR_CHORDS,
      parts: [melody('erhu', 0.75, 0, NEW_YEAR), melody('flute', 0.6, 0, NEW_YEAR), BASS, COMP, ...YANGKO],
    },
    {
      bars: 8,
      chords: '5 5 1 1 5 5 5 5',
      parts: [
        melody(
          'suona',
          0.7,
          0,
          "0 0 0 0 | 0 0 55 5 | 0 0 0 0 | 0 0 1'1' 1' | 0 0 0 0 | 0 0 2'2' 2' | 5' 3'2' 76 7 | 5 - - 0",
        ),
        BASS,
        ...YANGKO,
        drum(0.4, '0 0 0 0 | 0 0 0 dddd'),
      ],
    },
  ],
}
