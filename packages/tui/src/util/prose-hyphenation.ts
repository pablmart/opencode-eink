import { hyphenateSync } from "hyphen/en"

const SOFT_HYPHEN = "\u00ad"
const cache = new Map<string, string>()
const limit = 2000

/** English soft hyphens for rendered prose. The source text stays untouched. */
export function hyphenateProse(text: string) {
  if (!text || !/[A-Za-z]/.test(text) || text.includes(SOFT_HYPHEN)) return text
  const cached = cache.get(text)
  if (cached !== undefined) return cached
  const result = hyphenateSync(text, { hyphenChar: SOFT_HYPHEN, minWordLength: 5 })
  if (cache.size >= limit) cache.clear()
  cache.set(text, result)
  return result
}

export function stripSoftHyphens(text: string) {
  return text.replaceAll(SOFT_HYPHEN, "")
}