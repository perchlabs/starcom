import type { VarMods } from './variable.ts'
import type {
  AnyMods,
  DataRecord,
  DirectiveDef,
  WebComponent,
} from '../reference.ts'

export type ComputedFunction = () => any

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
  // For a prop which is a pipe.  It has no attribute.
  pipeMods?: VarMods,
]

export type EffectFunc =
  (() => void) |
  (() => (() => void)) |
  (() => Promise<void>)

export interface Context {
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
}
// ContextableNode should use Element so that SVGElement is considered.
export type ContextableNode = DocumentFragment | Element

export type NextElement = Element | undefined | void | null

export type BranchHandler<Mods extends AnyMods = AnyMods> = (ctx: Context, el: Element, dir: DirectiveDef<Mods>)
  => NextElement

export type PassiveHandler<Mods extends AnyMods = AnyMods> = (ctx: Context, el: Element, dir: DirectiveDef<Mods>)
  => undefined | void | null


// Where a scope has the default store value, which has no name.  `$` without a name sets it, and so does a result such as
// the one of `*get`, or of a `*then` without a value.  `%` and `|name` use it when they have no value either.
export const DEFAULT_KEY = Symbol()
