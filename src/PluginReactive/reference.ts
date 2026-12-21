import type {
  ComponentManager,
  DirectiveDef,
} from '../reference.ts'
import type {
  Registry,
} from './registry.ts'

export type DataRecord = Record<string | symbol, any>
export type ComputedFunction = () => any

export type EffectFunc =
  (() => void) |
  (() => (() => void)) |
  (() => Promise<void>)

export interface Context {
  man: ComponentManager
  // Local receiver registry, shared by every context of one component.
  readonly registry: Registry
  // The directive being set up, as it was written.  Set before each handler is called.
  label?: string

  // Only set for a receiver: the context of its content, which a pipe tears down when it replaces it.
  content?: Context
  // Mark the start and end of the mounted content.
  start: Comment
  end: Comment
  // Put a copy of `el`, or of what is in it if it is a template, before `anchor`.  Once mounted, the content
  // is only moved there.
  mount(anchor: ChildNode, el: Element): Context
  scope(data?: DataRecord): Context
  teardown(): void

  onTeardown: (fn: () => void) => void
  // Run `fn` after setup, unless the context has been torn down by then.
  // Errors are logged with the label, which defaults to the directive being set up.  Pass one when
  // calling from outside a directive handler.
  schedule: (fn: () => void, label?: string) => void
  effect: (fn: EffectFunc, label?: string) => void
  // Run `fn` after setup, and again each time the component is put back in the page.  What it returns runs
  // when the component is removed.
  whileConnected: (fn: () => () => void, label?: string) => void
  // Start or stop what was set up with `whileConnected`, in every context of the component.
  connectionChanged(): void
  eval: (exp: string | symbol, data?: DataRecord | null) => unknown
  readonly data: DataRecord
  var: StoreAdder
  calc: StoreAdder
  sync: StoreAdder
  save: StoreAdder
}
// ContextableNode should use Element so that SVGElement is considered.
export type ContextableNode = DocumentFragment | Element
export type StoreAdder = (entry: StoreAdderEntry) => void
export type StoreAdderEntry = [key: string | symbol, val: any]

export type WalkableReturn = Element | undefined | void | null

export type BranchDirectiveHandler = (ctx: Context, el: Element, dir: DirectiveDef)
  => WalkableReturn

export type DirectiveHandler = (ctx: Context, el: Element, dir: DirectiveDef)
  => undefined | void | null


export const STORE_MOD_VAR = 'var'
export const STORE_MOD_CALC = 'calc'
export const STORE_MOD_SYNC = 'sync'
export const STORE_MOD_SAVE = 'save'
export type STORE_TYPE = typeof STORE_MOD_VAR | typeof STORE_MOD_CALC | typeof STORE_MOD_SYNC | typeof STORE_MOD_SAVE
// The first one which a directive has is used, and `var` when it has none.
export const storeMods: STORE_TYPE[] = [STORE_MOD_CALC, STORE_MOD_SYNC, STORE_MOD_SAVE]


// Where content is placed in its element.  Text directives append by default.  Pipes replace by
// default.
export const TEXT_MOD_REPLACE = 'replace'
export const TEXT_MOD_APPEND = 'append'
export const TEXT_MOD_PREPEND = 'prepend'

export const MOD_ONCE = 'once'
// Only for events.  Both take the time to wait in milliseconds, such as `.debounce(300)`.
export const MOD_DEBOUNCE = 'debounce'
export const MOD_THROTTLE = 'throttle'

export const STORE_DEFAULT_INDEX = Symbol()
