import type {
  AnyMods,
  ComponentManager,
  DirectiveDef,
  WebComponent,
} from '../reference.ts'

export type DataRecord = Record<string | symbol, any>
export type ComputedFunction = () => any

// An element whose properties are read and written by their name.
export type PropertyElement = Element & Record<string, unknown>

// The props of a component by the name of their attribute.  A prop is what a `$name` on a `<param>` becomes: a property
// of the element, an attribute and a variable in one.
export type PropDefs = Record<string, PropDef>
export type PropDef = [
  camel: string,
  // Turns a value which is passed in, or the text of an attribute, into the value of the prop.
  convert: (v: any) => any,
  isReflected: boolean,
  // The text which the attribute has for a value, or null when it has no attribute.
  toText: (v: any) => string | null,
]

export type EffectFunc =
  (() => void) |
  (() => (() => void)) |
  (() => Promise<void>)

export interface Context {
  man: ComponentManager
  // The element of the component.
  host: WebComponent
  // The directive being set up, as it was written.  Set before each handler is called.
  label?: string

  // The context of the content of an element, only set by `contentContext`.  It is torn down when the content
  // is replaced.
  content?: Context
  // Mark the start and end of the mounted content.
  start: Comment
  end: Comment
  // Insert a copy of `el` before `anchor`.  Later calls move that copy.
  mount(anchor: ChildNode, el: Element): Context
  scope(data?: DataRecord): Context
  teardown(): void

  onTeardown: (fn: () => void) => void
  // Run `fn` after setup and whenever its data changes, while the component is in the page.
  // Errors are logged with `label`, which is the current directive by default.
  effect: (fn: EffectFunc, label?: string) => void
  // Start or stop the effects in every context of the component.
  updateEffects(): void
  eval: (exp: string | symbol, dataExtra?: DataRecord | null) => unknown
  readonly data: DataRecord
  var: StoreAdder
  calc: StoreAdder
  sync: StoreAdder
  save: StoreAdder
  cache: StoreAdder
}
// ContextableNode should use Element so that SVGElement is considered.
export type ContextableNode = DocumentFragment | Element
// `limit` is only used by `save` and `cache`: for how many milliseconds a value is kept.
export type StoreAdder = (entry: StoreAdderEntry, limit?: number) => void
export type StoreAdderEntry = [key: string | symbol, val: any]

export type NextElement = Element | undefined | void | null

export type BranchHandler<Mods extends AnyMods = AnyMods> = (ctx: Context, el: Element, dir: DirectiveDef<Mods>)
  => NextElement

export type PassiveHandler<Mods extends AnyMods = AnyMods> = (ctx: Context, el: Element, dir: DirectiveDef<Mods>)
  => undefined | void | null


export const STORE_MOD_VAR = 'var'
export const STORE_MOD_CALC = 'calc'
export const STORE_MOD_SYNC = 'sync'
// Both are kept in the local storage, and can have a time after which the value is forgotten, such as `.save(30d)`.
// It counts from the last page load for `.save`, and from the last change for `.cache`.
export const STORE_MOD_SAVE = 'save'
export const STORE_MOD_CACHE = 'cache'
export type STORE_TYPE = typeof STORE_MOD_VAR | typeof STORE_MOD_CALC | typeof STORE_MOD_SYNC | typeof STORE_MOD_SAVE |
  typeof STORE_MOD_CACHE
// The first one which a directive has is used, and `var` when it has none.
export const storeMods = [STORE_MOD_CALC, STORE_MOD_SYNC, STORE_MOD_SAVE, STORE_MOD_CACHE] as const

// Where a scope has the default store value, which has no name.  `$` without a name sets it, and so does a result such as
// the one of `*get`, or of a `*then` without a value.  `%` and `|name` use it when they have no value either.
export const DEFAULT_KEY = Symbol()
