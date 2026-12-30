import { logWarn } from './common.ts'
import type { DataRecord, WebComponent } from './reference.ts'

// Every `$` function, such as `$get`.  A component inherits them, and every expression finds them at the end of its
// scopes.  Plugins add theirs before the first component is defined.
export const helpers: DataRecord = {}

// What a component also has as `$data`, and as the variables `root` and `internals`.  Starcom only uses these, because
// another variable of the same name replaces the public one.
export const DATA = Symbol()
export const ROOT = Symbol()
export const INTERNALS = Symbol()

// Where the scopes of a component have its element.
export const HOST = Symbol()

// A script calls a helper with its component as `this`, and an expression with its scope.
export const componentOf = (caller: any): WebComponent & DataRecord => caller[HOST] ?? caller

// The end of every scope chain, which is only asked for names which no scope has.
export const noData: DataRecord = new Proxy(helpers, {
  set(_target, camel) {
    logWarn(`Variable '${String(camel)}' undefined`)
    return false
  },
})
