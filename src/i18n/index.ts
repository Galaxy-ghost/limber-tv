import { copy as en } from './en.ts'
import { copy as ja } from './ja.ts'
import type { Copy, Lang } from './types.ts'
import { copy as zhHans } from './zh-hans.ts'
import { copy as zhHant } from './zh-hant.ts'

export const copies: Record<Lang, Copy> = { 'zh-Hans': zhHans, 'zh-Hant': zhHant, en, ja }

function match(tag: string): Lang | null {
  const [language, ...rest] = tag.toLowerCase().split(/[-_]/)
  if (language === 'en') return 'en'
  if (language === 'ja') return 'ja'
  if (language !== 'zh') return null
  // A named script outranks the region: zh-Hans-HK reads simplified.
  if (rest.includes('hans')) return 'zh-Hans'
  return rest.some((part) => /^(hant|tw|hk|mo)$/.test(part)) ? 'zh-Hant' : 'zh-Hans'
}

/** The first preferred language we speak. English when we speak none of them. */
export function pickLang(preferred: readonly string[]): Lang {
  for (const tag of preferred) {
    const lang = match(tag)
    if (lang) return lang
  }
  return 'en'
}
