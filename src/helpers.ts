import { isElement, isString, logWarn } from './common.ts'
import type { ComponentBase, ComponentDef, DataRecord, WebComponent } from './reference.ts'

// Every `$` function, such as `$get`.  A component inherits them, and every expression finds them at the end of its
// scopes.  Plugins add theirs before the first component is defined.
export const helpers: DataRecord = {}

// What a component also has as `$data`, and as the variable `root`.  Starcom only uses these, because another variable of
// the same name replaces the public one.
export const DATA = Symbol()
export const ROOT = Symbol()

// Where the scopes of a component have its element.
export const HOST = Symbol()

// The component which a helper such as `$one` was called for, from the `this` of the helper.  In a script,
// `this.$one()` has the component itself as `this`.  A template expression runs inside `with (scope)`, so there
// `$one()` has the scope as `this`, and its `HOST` is the component.
export const hostOf = (caller: any): WebComponent & DataRecord => caller[HOST] ?? caller

// The URL of a base, or of the page without one.  An element is told apart by its type, because it can have a
// `path` prop.
export const baseURL = (base: ComponentBase = document.baseURI) =>
  isString(base) ? base : (isElement(base as Node) ? (base as WebComponent).constructor.def : base as ComponentDef).path

// The end of every scope chain, which is only asked for names which no scope has.
export const noData: DataRecord = new Proxy(helpers, {
  set(_target, camel) {
    logWarn(`Variable '${String(camel)}' undefined`)
    return false
  },
})
