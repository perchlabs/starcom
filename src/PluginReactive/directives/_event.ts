import type {
  DirectiveHandler,
} from '../reference.ts'
import { MOD_ONCE, MOD_DEBOUNCE, MOD_THROTTLE } from '../reference.ts'
import { isFunction } from '../../common.ts'
import { reArrowFunction, simplePathRE } from '../expression.ts'

type handlerFunc = ($event: Event) => any

export const _event: DirectiveHandler = (
  ctx,
  el,
  [
    exp,
    ,
    mods,
    ,
    kebab,
  ],
) => {
  if (!kebab) {
    return
  }

  let handler: handlerFunc | undefined
  if (simplePathRE.test(exp)) {
    const value = ctx.eval(exp)
    if (isFunction(value)) {
      handler = value
    }
  } else {
    // The braces let every statement run, such as `a++; b++`.
    handler = ctx.eval(reArrowFunction.test(exp) ? exp : `$event => { ${exp} }`) as handlerFunc
  }

  if (handler) {
    const run = handler.bind(el)
    // Milliseconds, as text when the modifier has a value.  `setTimeout` accepts both.
    const wait = (mods[MOD_DEBOUNCE] ?? mods[MOD_THROTTLE] ?? 250) as number
    let timer: number | undefined

    const listener: handlerFunc =
      // Every event starts the wait again, and only the last one is handled.
      MOD_DEBOUNCE in mods ? event => {
        clearTimeout(timer)
        timer = setTimeout(run, wait, event)
      } :
      // The first event is handled, and the ones during the wait are ignored.
      MOD_THROTTLE in mods ? event => {
        if (!timer) {
          timer = setTimeout(() => timer = 0, wait)
          run(event)
        }
      } :
      run

    el.addEventListener(kebab, listener, {once: MOD_ONCE in mods})
    ctx.onTeardown(() => {
      el.removeEventListener(kebab, listener)
      clearTimeout(timer)
    })
  }
}
