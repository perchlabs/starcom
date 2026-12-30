import { logWarn } from './common.ts'
import type { WebComponent } from './reference.ts'

// Every `$` function, such as `$get`.  They are on the prototype of each component, and every expression finds them at the
// end of its scopes.  Plugins add theirs before the first component is defined.
export const helpers: Record<string | symbol, any> = {}

// Where the scopes of a component have its element.
export const HOST = Symbol()

// A script calls a helper with its component as `this`, and an expression with its scope.
export const componentOf = (caller: any): WebComponent & Record<string | symbol, any> => caller[HOST] ?? caller

// The end of every scope chain, which is only asked for names which no scope has.
export const noData: Record<string | symbol, any> = new Proxy(helpers, {
  set(_target, camel) {
    logWarn(`Variable '${String(camel)}' undefined`)
    return false
  },
})
