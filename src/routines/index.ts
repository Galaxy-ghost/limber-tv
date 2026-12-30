import type { Routine, RoutineId } from '../core/types.ts'
import { animals } from './animals.ts'
import { baduanjin } from './baduanjin.ts'
import { chair } from './chair.ts'
import { clap } from './clap.ts'
import { neck } from './neck.ts'
import { taichi } from './taichi.ts'
import { yangko } from './yangko.ts'

export const routines: Partial<Record<RoutineId, Routine>> = {
  baduanjin,
  taichi,
  yangko,
  animals,
  clap,
  neck,
  chair,
}
