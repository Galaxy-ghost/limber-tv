import type { Petals } from './cut.ts'
import type { Vat } from './dye.ts'
import { hot, leaf, pink, red, sky, white, yolk } from './dye.ts'

export type Hair = 'perm' | 'short' | 'bun' | 'bob' | 'tails'

export interface Outfit {
  hair: Hair
  hairColour: string
  cap: string | null
  /** A flower worn in the hair. */
  bloom: Petals | null
  top: string
  sleeve: string
  trousers: string
  /** The print of the right sleeve and the right trouser leg: petals, then heart. */
  sleevePrint: readonly [string, string]
  trouserPrint: readonly [string, string]
  /** Down the outside of both legs. */
  stripe: string | null
  shoe: string
  glove: string | null
  collar: string | null
  knots: string | null
  badge: Petals | null
  sash: string | null
  scarf: string | null
  fan: boolean
  kerchief: boolean
  dumbbells: boolean
  stool: string
  /** Metres: how far the jacket falls below the hips and half its width there. */
  hem: number
  flare: number
  /** Metres: half the width of a sleeve and of a trouser leg at the cuff. */
  cuff: number
  ankle: number
}

const black = '#3a2436',
  silver = '#ece8f4'

const plain: Outfit = {
  hair: 'short',
  hairColour: black,
  cap: null,
  bloom: null,
  top: sky,
  sleeve: white,
  trousers: white,
  sleevePrint: ['#1b3fb0', yolk],
  trouserPrint: ['#1b3fb0', yolk],
  stripe: null,
  shoe: yolk,
  glove: null,
  collar: white,
  knots: null,
  badge: null,
  sash: null,
  scarf: null,
  fan: false,
  kerchief: false,
  dumbbells: false,
  stool: leaf,
  hem: 0.07,
  flare: 0.158,
  cuff: 0.085,
  ankle: 0.112,
}

function both(petals: string, heart: string): Pick<Outfit, 'sleevePrint' | 'trouserPrint'> {
  return { sleevePrint: [petals, heart], trouserPrint: [petals, heart] }
}

/** Left of the screen always wears plain cloth, right of the screen always wears print. */
export const outfits: Readonly<Record<Vat, Outfit>> = {
  // The dress of the official film: red top, white trousers with a red stripe, white gloves.
  jiamusi: {
    ...plain,
    hair: 'perm',
    cap: white,
    top: red,
    sleeve: red,
    sleevePrint: [white, yolk],
    trouserPrint: [red, yolk],
    stripe: red,
    shoe: white,
    glove: white,
    badge: [white, yolk, white],
    stool: yolk,
  },
  baduanjin: { ...plain, ...both(red, yolk), hairColour: silver, top: red, knots: white, stool: yolk },
  taichi: { ...plain, hair: 'bun', hairColour: silver, knots: white, hem: 0.2, flare: 0.175, cuff: 0.1 },
  yangko: {
    ...plain,
    ...both(red, white),
    hair: 'tails',
    bloom: [hot, yolk, white],
    top: leaf,
    sleeve: yolk,
    trousers: yolk,
    shoe: white,
    collar: null,
    sash: red,
    fan: true,
    kerchief: true,
    stool: sky,
    hem: 0.13,
    flare: 0.2,
  },
  animals: {
    ...plain,
    ...both('#c4104e', white),
    top: yolk,
    sleeve: pink,
    trousers: pink,
    shoe: white,
    cuff: 0.11,
  },
  clap: { ...plain, hair: 'bob', hairColour: silver, collar: yolk, stool: yolk },
  neck: {
    ...plain,
    ...both(red, white),
    hair: 'perm',
    hairColour: silver,
    top: white,
    sleeve: pink,
    trousers: pink,
    shoe: white,
    collar: null,
    scarf: red,
    stool: leaf,
  },
  chair: { ...plain, ...both(red, white), hair: 'bun', sleeve: yolk, trousers: yolk, shoe: white },
  dance: {
    ...plain,
    ...both(yolk, red),
    hair: 'perm',
    bloom: [yolk, hot, white],
    top: hot,
    sleeve: hot,
    trousers: white,
    trouserPrint: [hot, yolk],
    shoe: red,
    sash: yolk,
    hem: 0.13,
    flare: 0.2,
  },
  walk: {
    ...plain,
    ...both('#0b6fd0', white),
    hair: 'tails',
    cap: yolk,
    top: yolk,
    sleeve: white,
    trousers: hot,
    trouserPrint: [white, yolk],
    stripe: white,
    shoe: white,
  },
  strength: {
    ...plain,
    hairColour: silver,
    top: sky,
    sleeve: white,
    trousers: '#263b83',
    sleevePrint: ['#237eab', yolk],
    trouserPrint: ['#3567ae', sky],
    stripe: white,
    collar: yolk,
    shoe: yolk,
    badge: [white, red, yolk],
    dumbbells: true,
    cuff: 0.055,
    ankle: 0.062,
  },
  health: {
    ...plain,
    ...both('#107f69', white),
    hair: 'bun',
    hairColour: silver,
    bloom: [pink, white, yolk],
    top: '#ff9635',
    sleeve: yolk,
    trousers: yolk,
    knots: white,
    collar: white,
    shoe: white,
    hem: 0.19,
    flare: 0.18,
    cuff: 0.1,
  },
  cinema: { ...plain, cap: sky, top: '#2f62d8', sleeve: sky, trousers: white, stool: yolk },
  talk: {
    ...plain,
    ...both('#0f7a5f', yolk),
    hair: 'bob',
    top: hot,
    scarf: null,
    hem: 0.12,
    flare: 0.17,
    badge: [white, yolk, white],
  },
}
