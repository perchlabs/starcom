import type {
  AnyMods,
  DirectiveDef,
  DirectiveExp,
  ModValue,
} from './reference.ts'
import { DIR_EXP, DIR_FULL } from './reference.ts'
import {
  getAttr,
  kebabToCamel,
  logWarn,
  removeAttr,
} from './common.ts'

// Only reads the names at first, because most attributes are not directives and this runs for every element.
export const getDirectives = (el: Element, reFilter?: RegExp) =>
  el.getAttributeNames().
  filter(name => reFilter?.test(name) ?? true).
  map(name => parseDirective(name, getAttr(el, name)!)).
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
// The directives which do something with a value instead of showing it, which are `()` and `|name`.
export const reAction = /^(\(|\|[a-z])/
// The directives which declare a variable, except the ones which are also a CSS property, such as `$--name`.
export const reVariable = /^\$(?!--)/
// The value of a directive which only takes the name of a variable, such as `*then="res"`.  It can be empty.
export const reNameExp = /^[\w$]*$/

// Regex source for a kebab-case name.
const KEBAB = '[a-z0-9]+(-[a-z0-9]+)*'

// Regex source for a modifier.  It can have a value, such as `.debounce(1.5s)`, or a list, such as `.key(enter,space)`.
const MOD = String.raw`\.([a-z]+)(?:\(([a-z0-9.,]+)\))?`
const reMod = new RegExp(MOD, 'g')

// Only the shape of a directive.  Whether its op exists is up to what handles it.
const reDirectiveExpand = new RegExp(String.raw`^(?:(\*[a-z-]+)|(${SYMBOL}+)(${KEBAB})?)((?:${MOD})*)$`)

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

// Whether the value of a directive is a URL without quotes, such as `/a`, `./a`, `../a` or `https://a.b`, and not an expression.
// Only for the value as it is written.  The result of an expression is already the URL.
export const isDirectiveUrl = (exp: DirectiveExp) => /^(\.{0,2}|https?:\/)\//.test(exp)

// The number of a modifier which limits how often something happens, such as 3 for `.once(3)`, or 1 without a value.
// When it is not set it is `Infinity`, so that it never runs out.  A wrong number logs a warning and gives 1.
export const toCount = (mod: ModValue | undefined, label: string) => {
  const count = mod ? +(mod[0] ?? 1) : Infinity
  if (count >= 1) {
    return count
  }
  logWarn(`[${label}] invalid count`)
  return 1
}

export const parseDirective = (full: string, exp: string): DirectiveDef | undefined => {
  const match = full.match(reDirectiveExpand)
  if (match) {
    // The fourth group is the last part of the name.
    const [, opBranch, op, kebab, , modsRaw = ''] = match

    const mods: AnyMods = {}
    for (const [, mod, arg] of modsRaw.matchAll(reMod)) {
      mods[mod] = arg?.split(',') ?? []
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
