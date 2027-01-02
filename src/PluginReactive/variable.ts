import {
  isFunction,
  isSymbol,
  ObjectDefineProperty,
  toMs,
} from '../common.ts'
import type { DataRecord, ModFlag, ModValue, WebComponent } from '../reference.ts'
import { COM_ATTR } from '../reference.ts'
import { DATA } from '../helpers.ts'
import { pipeAccessor } from './pipe.ts'
import type { Context } from './reference.ts'
import { createComputed, createEffect, createSignal, reset, untracked } from '../store.ts'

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

// The shared variables, and their defaults, by their key.
const sharedAccessors: Record<string, Accessor> = {}
const sharedDefaults: Record<string, GetDefault> = {}

// Make the variable which a directive declares.  Only one which has a default can be reset.
export const makeVar = (ctx: Context, camel: string | symbol, getValue: GetDefault, mods: VarMods): Accessor => {
  const {host, label} = ctx
  // Only one of each group can be used.
  const pick = (...group: (keyof VarMods)[]) => {
    const [mod, other] = group.filter(mod => mods[mod])
    if (other) {
      throw `.${mod} with .${other}`
    }
    return mod
  }
  const kind = pick('calc', 'save', 'cache', 'pipe')
  // The functions of `.calc` and the messages of a pipe are not shared.
  const reach = pick('calc', 'pipe', 'component', 'window')
  const isWindow = reach === 'window'
  if (isWindow && ctx.data !== host[DATA]) {
    throw '.window only at the top level'
  }

  const getDefault = () => toOwn(host, getValue())
  const value = getDefault()
  if (kind === 'calc') {
    return createComputed(value as () => unknown, label)
  }
  if (!kind && !reach) {
    return createSignal(value, getDefault)
  }
  // The default store value has no name to find it by.
  if (isSymbol(camel)) {
    throw 'needs a name'
  }
  if (kind === 'pipe') {
    return pipeAccessor(camel)
  }

  // A variable is shared when its name, its kind and its reach are the same.  The name of a component always has a `-`,
  // so it is never `window`.  The name of the element is not used, which is only `p` for a component which extends
  // `<p is="my-component">`.
  const key = [COM_ATTR, kind, isWindow ? reach : host.constructor.def.name, camel].join('-')
  const getShared = () => sharedDefaults[key]?.()
  const accessor = sharedAccessors[key] ??= kind
    ? makeStored(key, value, mods, getShared, label!)
    : createSignal(value, getShared)

  // The first declaration with a value gives the default, and one without a value only joins.
  if (value !== undefined && !sharedDefaults[key]) {
    sharedDefaults[key] = getDefault
    // It was created by a declaration without a value, and has not been set since.
    if (untracked(accessor) === undefined) {
      reset(() => accessor())
    }
  }
  return accessor
}

// The local storage has the value and when it was set.  The default is not stored, so that a page can change it later.
const makeStored = (key: string, value: unknown, {save, cache}: VarMods, getDefault: GetDefault, label: string): Accessor => {
  const maxAge = (save ?? cache)![0]
  let {value: stored, time} = JSON.parse(localStorage.getItem(key) || 'null') ?? {}
  // Only checked here, so a value which is in use stays until the page is loaded again.
  if (maxAge && Date.now() - time >= toMs(maxAge, label)) {
    stored = undefined
  }
  const signal = createSignal(stored === undefined ? value : stored, getDefault, () => localStorage.removeItem(key))
  // The first run is not a change, but loading a `.save` value starts its time again.
  let isChange = save && stored !== undefined
  // This effect should not be cleaned up with the context.  JSON leaves out `undefined`, so the default is used after a
  // reload.
  createEffect(() => {
    const json = JSON.stringify({value: signal(), time: Date.now()})
    if (isChange) {
      localStorage.setItem(key, json)
    }
    isChange = true
  }, label)(true)
  return signal
}

const toOwn = (host: WebComponent, value: unknown) => isFunction(value) ? value.bind(host) : value

// Add a variable to the scope of `ctx`, both as `name` and as `$name`.  A script has the top-level ones as `this.$name`, so
// its code also works in a template.  It replaces a variable of the same name in this scope.
export const addVar = ({data, host}: Context, camel: string | symbol, accessor: Accessor) => {
  const property = {
    get: accessor,
    set: accessor,
    enumerable: true,
    // It can be declared again.
    configurable: true,
  }
  ObjectDefineProperty(data, camel, property)
  if (!isSymbol(camel)) {
    // A function such as `$get` already has the `$`.
    const prefixed = camel.startsWith('$') ? camel : `$${camel}`
    ObjectDefineProperty(data, prefixed, property)
    if (data === host[DATA]) {
      ObjectDefineProperty(host, prefixed, property)
    }
  }
}

// The data which a context starts with, such as the item of an `*each` row.
export const addData = (ctx: Context, data: DataRecord) =>
  Reflect.ownKeys(data).forEach(camel => addVar(ctx, camel, createSignal(toOwn(ctx.host, data[camel]))))
