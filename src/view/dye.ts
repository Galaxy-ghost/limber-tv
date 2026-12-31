import type { StopId } from '../app/model.ts'

/** `deep` is the same dye twice over: unprinted petals and, in care mode, the cloth itself. */
export interface Dye {
  base: string
  deep: string
}

export const white = '#ffffff'
export const pink = '#ff9cc4'
export const hot = '#ff4f8b'
export const yolk = '#ffc933'
export const leaf = '#4fc27a'
export const sky = '#8ed6ff'
export const red = '#e8203a'
export const ink = '#24103a'

export type Vat = StopId | 'talk'

const vats: Readonly<Record<Vat, Dye>> = {
  jiamusi: { base: '#1b2f8f', deep: '#101c5e' },
  baduanjin: { base: '#005c50', deep: '#003a34' },
  taichi: { base: '#005a80', deep: '#003852' },
  yangko: { base: '#94105e', deep: '#5e063a' },
  animals: { base: '#2f5a12', deep: '#1b3808' },
  clap: { base: '#a02800', deep: '#661700' },
  neck: { base: '#56299a', deep: '#361468' },
  chair: { base: '#a80a24', deep: '#780417' },
  dance: { base: '#781069', deep: '#4c0744' },
  walk: { base: '#1a4fa0', deep: '#0c2f66' },
  strength: { base: '#91374d', deep: '#5d1832' },
  health: { base: '#086051', deep: '#034035' },
  cinema: { base: '#2a2350', deep: '#17122f' },
  talk: { base: '#6a3d00', deep: '#432500' },
}

function turned(dye: Dye): Dye {
  return { base: dye.deep, deep: dye.base }
}

const backs = {} as Record<Vat, Dye>
for (const vat of Object.keys(vats) as Vat[]) backs[vat] = turned(vats[vat])

/** Care mode turns the cloth over: the darker side becomes the ground. */
export function dyeOf(vat: Vat, care: boolean): Dye {
  return care ? backs[vat] : vats[vat]
}
