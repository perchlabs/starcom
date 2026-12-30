import type {
  DirectiveDef,
  DirectiveMods,
} from './reference.ts'
import { DIR_EXP, DIR_FULL } from './reference.ts'
import {
  attributeEntries,
  kebabToCamel,
  logWarn,
  removeAttr,
} from './common.ts'

export const getDirectives = (el: Element, reFilter?: RegExp) =>
  attributeEntries(el).
  filter(([k]) => reFilter?.test(k) ?? true).
  map(item => parseDirective(...item)).
  filter(dir => !!dir)

// The first directive which matches is removed from its element.
export const pullDir = (el: Element, reFilter: RegExp) => {
  const [dir] = getDirectives(el, reFilter)
  if (dir) {
    removeAttr(el, dir[DIR_FULL])
  }
  return dir
}

// The symbols which an op is made of.  An attribute which starts with one is a directive.
const SYMBOL = '[$%()*+?@|-]'
export const reDirective = new RegExp('^' + SYMBOL)

// Regex source for a kebab-case name.
const KEBAB = '[a-z0-9]+(-[a-z0-9]+)*'

// Only the shape of a directive.  Whether its op exists is up to what handles it.
const reDirectiveExpand = new RegExp(String.raw`^(?:(\*[a-z-]+)|(${SYMBOL}+)(${KEBAB})?)((\.[a-z0-9,\(\)]+)*)$`)

// A modifier can have a value, such as `.debounce(300)`, or a list, such as `.key(enter,space)`.
const reMod = /\.([a-z]+)(?:\(([a-z0-9,]+)\))?/g

// The values of a modifier, such as `.key(enter,space)`.  Empty when it is not set or has no value.
export const getModValues = (mods: DirectiveMods, mod: string) => mods[mod]?.split(',') ?? []

// What a handler throws for a directive which it cannot use.  What a handler throws is logged with its directive.
export const INVALID = 'Invalid directive'

// For an attribute which looks like a directive, but is not one.
export const warnInvalid = (full: string) => logWarn(`Invalid directive '${full}'`)

// For a directive whose name already says what it uses, such as `%name`, or which has no use for a value, such as `*else`.
export const warnValueIgnored = (dir: DirectiveDef) => {
  if (dir[DIR_EXP]) {
    logWarn(`[${dir[DIR_FULL]}] value ignored`)
  }
}

export const parseDirective = (full: string, exp: string): DirectiveDef | undefined => {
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
      mods,
      full,
      kebab ? kebabToCamel(kebab) : undefined,
      kebab,
      opBranch ?? op,
    ] as DirectiveDef
  }
  warnInvalid(full)
}
