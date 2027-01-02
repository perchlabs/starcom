import {
  isFunction,
  isSymbol,
  ObjectDefineProperty,
  toMs,
} from '../common.ts'
import type { ModFlag, ModValue } from '../reference.ts'
import { COM_ATTR } from '../reference.ts'
import { DATA } from '../helpers.ts'
import { pipeAccessor } from './pipe.ts'
import type { Context } from './reference.ts'
import { createComputed, createEffect, createSignal, untracked } from '../store.ts'

// What a variable is, and who shares it.  Without any of these it is a plain variable of its own scope.
export type VarMods = {
  // Follows what its function reads.
  calc?: ModFlag
  // Both are kept in the local storage, and are shared by every component of the same name unless they have `.window`.
  // They can have a time after which the value is forgotten, such as `.save(30d)`.  It counts from the last page load
  // for `.save`, and from the last change for `.cache`.
  save?: ModValue
  cache?: ModValue
  // A pipe, which only the scope that declares it has.
  pipe?: ModFlag
  // Shared by every component of the same name.
  component?: ModFlag
  // Shared by every component which declares it.  Only for the top-level scope of a component.
  window?: ModFlag
}

// Reads a value when it is called without an argument, and writes it when it is called with one.
type Accessor = (value?: any) => any

type GetDefault = () => unknown

// Only one of each group can be used.  The functions of `.calc` and the messages of a pipe are not shared.
const exclusiveMods: (keyof VarMods)[][] = [
  ['calc', 'save', 'cache', 'pipe'],
  ['calc', 'pipe', 'component', 'window'],
]

// The shared variables, and their defaults, by their key.
const sharedAccessors: Record<string, Accessor> = {}
const sharedDefaults: Record<string, GetDefault> = {}

// The default store value has no name to find it by.
const toName = (camel: string | symbol) => {
  if (isSymbol(camel)) {
    throw 'needs a name'
  }
  return camel
}

// A variable is shared when its name, its kind and its reach are the same.  The first declaration with a value gives the
// default, and one without a value only joins.
const makeShared = (ctx: Context, camel: string | symbol, value: any, mods: VarMods, getDefault: GetDefault): Accessor => {
  const {save, cache, window} = mods
  // The name of a component always has a `-`, so it is never `window`.  The name of the element is not used, which is only
  // `p` for a component which extends `<p is="my-component">`.
  const key = [COM_ATTR, save ? 'save' : cache ? 'cache' : 'plain', window ? 'window' : ctx.host.constructor.def.name,
    toName(camel)].join('-')
  const getShared = () => sharedDefaults[key]?.()
  const accessor = sharedAccessors[key] ??= save || cache
    ? makeStored(ctx, key, value, mods, getShared)
    : createSignal(value, getShared)

  if (value !== undefined && !sharedDefaults[key]) {
    sharedDefaults[key] = getDefault
    // It was created by a declaration without a value, and has not been set since.
    if (untracked(accessor) === undefined) {
      accessor(value)
    }
  }
  return accessor
}

const makeStored = (
  {label}: Context,
  storageKey: string,
  value: any,
  {save, cache}: VarMods,
  getDefault: GetDefault,
): Accessor => {
  const maxAge = (save ?? cache)?.[0]
  const limit = maxAge ? toMs(maxAge, label!) : undefined
  const isFunc = isFunction(value)
  let json = !isFunc && localStorage.getItem(storageKey)
  // When the limit started to count.  Only stored with a limit.
  const timeKey = `${storageKey}.time`
  let time = limit != null && localStorage.getItem(timeKey)
  // Only checked here, so a value which is in use stays until the page is loaded again.
  if (time && Date.now() - +time >= limit!) {
    json = time = null
  }
  const signal = createSignal(json ? JSON.parse(json) : value, getDefault)
  if (!isFunc) {
    // This effect should not be cleaned up with the context.  JSON has no `undefined`, and it would be
    // stored as the text "undefined", which cannot be read again.  An empty text is stored instead, so
    // that the default is used after a reload.
    createEffect(() => {
      localStorage.setItem(storageKey, JSON.stringify(signal()) ?? '')
      if (limit != null) {
        // The first run is not a change, so `.cache` keeps the time which was loaded.
        localStorage.setItem(timeKey, `${cache && time || Date.now()}`)
        time = null
      }
    }, label)(true)
  }
  return signal
}

// Add a variable to the scope of `ctx`, both as `name` and as `$name`.  A script has the top-level ones as `this.$name`, so
// its code also works in a template.  It replaces a variable of the same name in this scope.  Only a variable with
// `getDefault` can be reset.
export const addVar = (
  ctx: Context,
  camel: string | symbol,
  value: any,
  mods: VarMods = {},
  getDefault?: GetDefault,
) => {
  exclusiveMods.forEach(group => {
    const [mod, other] = group.filter(mod => mods[mod])
    if (other) {
      throw `.${mod} with .${other}`
    }
  })
  const isTopLevel = ctx.data === ctx.host[DATA]
  if (mods.window && !isTopLevel) {
    throw '.window only at the top level'
  }
  const toOwn = (value: any) => isFunction(value) ? value.bind(ctx.host) : value
  const getOwnDefault = getDefault && (() => toOwn(getDefault()))
  const accessor: Accessor =
    mods.calc ? createComputed(value, ctx.label) :
    mods.pipe ? pipeAccessor(toName(camel)) :
    mods.save || mods.cache || mods.component || mods.window
      ? makeShared(ctx, camel, toOwn(value), mods, getOwnDefault!)
      : createSignal(toOwn(value), getOwnDefault)
  const property = {
    get: accessor,
    set: accessor,
    enumerable: true,
    // It can be declared again.
    configurable: true,
  }
  ObjectDefineProperty(ctx.data, camel, property)
  if (!isSymbol(camel)) {
    // A function such as `$get` already has the `$`.
    const prefixed = camel.startsWith('$') ? camel : `$${camel}`
    ObjectDefineProperty(ctx.data, prefixed, property)
    if (isTopLevel) {
      ObjectDefineProperty(ctx.host, prefixed, property)
    }
  }
}
