import {
  isFunction,
  isSymbol,
  ObjectDefineProperty,
  ObjectKeys,
  toMs,
} from '../common.ts'
import type { ModFlag, ModValue } from '../reference.ts'
import { COM_ATTR } from '../reference.ts'
import { DATA } from '../helpers.ts'
import { pipeAccessor } from './pipe.ts'
import type { Context } from './reference.ts'
import { createComputed, createEffect, createSignal } from '../store.ts'

// How a variable is kept.  It has at most one of these, and without any it is a plain variable.
export type VarMods = {
  // Follows what its function reads.
  calc?: ModFlag
  // Shared by every component of the same name.
  sync?: ModFlag
  // Both are shared too, and kept in the local storage.  They can have a time after which the value is forgotten, such
  // as `.save(30d)`.  It counts from the last page load for `.save`, and from the last change for `.cache`.
  save?: ModValue
  cache?: ModValue
  // A pipe, which only this component has unless it is passed to another one.
  pipe?: ModFlag
  // The pipe of this name which the whole page shares.  Only for a `<param>`.
  'global-pipe'?: ModFlag
}

// Reads a value when it is called without an argument, and writes it when it is called with one.
type Accessor = (value?: any) => any

type MakeAccessor = (ctx: Context, camel: string | symbol, value: any, mods: VarMods) => Accessor

// The data of `.sync`, `.save` and `.cache`, which every component of the same name shares.
const sharedAccessors: Record<string, Accessor> = {}

// The default store value has no name to find it by.
const toName = (camel: string | symbol) => {
  if (isSymbol(camel)) {
    throw 'needs a name'
  }
  return camel
}

const makeShared = (ctx: Context, camel: string | symbol, make: (sharedKey: string) => Accessor) => {
  // Not the name of the element, which is only `p` for a component which extends `<p is="my-component">`.
  const {name} = ctx.host.constructor.def
  const sharedKey = `${COM_ATTR}-${name}-${toName(camel)}`
  return sharedAccessors[sharedKey] ??= make(sharedKey)
}

const makePlain = ({host}: Context, value: any) => createSignal(isFunction(value) ? value.bind(host) : value)

const makeStored: MakeAccessor = (ctx, camel, value, {save, cache}) => {
  const label = ctx.label!
  const maxAge = (save ?? cache)?.[0]
  const limit = maxAge ? toMs(maxAge, label) : undefined

  return makeShared(ctx, camel, storageKey => {
    const isFunc = isFunction(value)
    let json = !isFunc && localStorage.getItem(storageKey)
    // When the limit started to count.  Only stored with a limit.
    const timeKey = `${storageKey}.time`
    let time = limit != null && localStorage.getItem(timeKey)
    // Only checked here, so a value which is in use stays until the page is loaded again.
    if (time && Date.now() - +time >= limit!) {
      json = time = null
    }
    const signal = createSignal(json ? JSON.parse(json) : value)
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
  })
}

// Every kind of variable by its modifier.
const kinds: Record<keyof VarMods, MakeAccessor> = {
  calc: ({label}, _camel, getter) => createComputed(getter, label),
  sync: (ctx, camel, value) => makeShared(ctx, camel, () => makePlain(ctx, value)),
  save: makeStored,
  cache: makeStored,
  pipe: (_ctx, camel) => pipeAccessor(toName(camel)),
  'global-pipe': (_ctx, camel) => pipeAccessor(toName(camel), true),
}
const kindMods = ObjectKeys(kinds) as (keyof VarMods)[]

// Add a variable to the scope of `ctx`, both as `name` and as `$name`.  A script has the top-level ones as `this.$name`, so
// its code also works in a template.  It replaces a variable of the same name in this scope.
export const addVar = (ctx: Context, camel: string | symbol, value: any, mods: VarMods = {}) => {
  const [kind, other] = kindMods.filter(mod => mods[mod])
  if (other) {
    throw `.${kind} with .${other}`
  }
  const accessor = kind ? kinds[kind](ctx, camel, value, mods) : makePlain(ctx, value)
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
    if (ctx.data === ctx.host[DATA]) {
      ObjectDefineProperty(ctx.host, prefixed, property)
    }
  }
}
