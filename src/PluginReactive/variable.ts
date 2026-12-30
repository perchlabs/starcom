import {
  isFunction,
  isSymbol,
  ObjectDefineProperty,
  ObjectKeys,
  toMs,
} from '../common.ts'
import type { ModFlag, ModValue } from '../reference.ts'
import { COM_ATTR } from '../reference.ts'
import { pipeAccessor } from './pipe.ts'
import type { Context } from './reference.ts'
import { createComputed, createEffect, createSignal } from './store.ts'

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
  // The pipe of this name, which is the same one in every component.
  pipe?: ModFlag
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

const makeStored = (mod: 'save' | 'cache'): MakeAccessor => (ctx, camel, value, mods) => {
  const label = ctx.label!
  const maxAge = mods[mod]?.[0]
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
          localStorage.setItem(timeKey, `${mod === 'cache' && time || Date.now()}`)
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
  save: makeStored('save'),
  cache: makeStored('cache'),
  pipe: (_ctx, camel) => pipeAccessor(toName(camel)),
}
const kindMods = ObjectKeys(kinds) as (keyof VarMods)[]

// Add a variable to the scope of `ctx`.  This fails when the scope already has one of the same name.
export const addVar = (ctx: Context, camel: string | symbol, value: any, mods: VarMods = {}) => {
  const [kind, other] = kindMods.filter(mod => mods[mod])
  if (other) {
    throw `.${kind} with .${other}`
  }
  const accessor = kind ? kinds[kind](ctx, camel, value, mods) : makePlain(ctx, value)
  ObjectDefineProperty(ctx.data, camel, {
    get: accessor,
    set: accessor,
    enumerable: true,
    // A plain function, such as one of the component class, can be replaced by a variable of the same name.
    configurable: !kind && isFunction(value),
  })
}
