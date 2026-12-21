import type {
  DirectiveDef,
  DirectiveMods,
} from './reference.ts'
import {
  attributeEntries,
  pullAttr,
  kebabToCamel,
  logWarn,
} from './common.ts'

export const getDirectives = (el: Element, reFilter?: RegExp) =>
  attributeEntries(el).
  filter(([k]) => reFilter?.test(k) ?? true).
  map(item => createDirectiveDefinition(...item)).
  filter(def => !!def)

export const pullDir = (el: Element, key: string) => {
  const attr = pullAttr(el, key)
  if (attr !== null) {
    return createDirectiveDefinition(key, attr)
  }
}

// Regex source for a kebab-case name.  Shared with other parsers which accept the same names.
export const KEBAB = '[a-z0-9]+(-[a-z0-9]+)*'

const reDirectiveExpand = new RegExp(String.raw`^(?:(\*[a-z]+)|(\+|\$|\$--|--|%%|!!|@|\?|\||\|%%|\|!!|##|#|\(\))(${KEBAB})?((\.[a-z0-9\(\)]+)*))$`)

// A modifier can have a value, such as `.debounce(300)`.
const reMod = /\.([a-z]+)(?:\(([a-z0-9]+)\))?/g

export const createDirectiveDefinition = (full: string, exp: string): DirectiveDef | undefined => {
  const match = full.match(reDirectiveExpand)
  if (match) {
    // The fourth group is the last part of the name.
    const [, opBranch, op, kebab, , modsRaw = ''] = match

    const mods: DirectiveMods = {}
    for (const [, mod, arg] of modsRaw.matchAll(reMod)) {
      mods[mod] = arg
    }

    return [
      exp.trim(),
      kebab ? kebabToCamel(kebab) : undefined,
      mods,
      opBranch ?? op,
      kebab,
      full,
    ] as DirectiveDef
  }
  logWarn(`Invalid directive '${full}'`)
}
