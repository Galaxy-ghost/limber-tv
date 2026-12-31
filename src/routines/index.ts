import type { Routine, RoutineId } from '../core/types.ts'
import { animals } from './animals.ts'
import { baduanjin } from './baduanjin.ts'
import { chair } from './chair.ts'
import { clap } from './clap.ts'
import { jiamusi } from './jiamusi.ts'
import { neck } from './neck.ts'
import { strength } from './strength.ts'
import { taichi } from './taichi.ts'
import { yangko } from './yangko.ts'

export const routines: Record<RoutineId, Routine> = {
  jiamusi,
  baduanjin,
  taichi,
  yangko,
  animals,
  clap,
  neck,
  chair,
  strength,
}
