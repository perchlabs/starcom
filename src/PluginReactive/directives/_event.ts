import type {
  DirectiveHandler,
} from '../reference.ts'
import { MOD_ONCE, MOD_DEBOUNCE, MOD_THROTTLE } from '../reference.ts'
import { isFunction } from '../../common.ts'
import { toFunctionExp } from '../expression.ts'
import { pipeEffect } from '../pipe.ts'

type handlerFunc = ($event: any) => any

export const OP_EVENT_PIPE = '@|'

// `@name` handles an event of its element, and `@|name` handles the messages of a pipe.

export const _event: DirectiveHandler = (
  ctx,
  el,
  def,
) => {
  const [exp, , mods, op, kebab] = def
  const isPipe = op === OP_EVENT_PIPE
  if (!kebab) {
    return
  }

  const handler = ctx.eval(toFunctionExp(exp, isPipe ? '$msg' : '$event'))

  if (isFunction(handler)) {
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

    if (isPipe) {
      pipeEffect(ctx, def, listener)
    } else {
      el.addEventListener(kebab, listener, {once: MOD_ONCE in mods})
    }
    ctx.onTeardown(() => {
      el.removeEventListener(kebab, listener)
      clearTimeout(timer)
    })
  }
}
