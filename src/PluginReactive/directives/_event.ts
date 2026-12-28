import type {
  DirectiveHandler,
} from '../reference.ts'
import { MOD_ONCE, MOD_DEBOUNCE, MOD_THROTTLE, MOD_WINDOW, MOD_PREVENT, MOD_SELF, MOD_STOP } from '../reference.ts'
import { isFunction, isMetaElement } from '../../common.ts'
import { toFunctionExp } from '../expression.ts'
import { pipeEffect } from '../pipe.ts'

type handlerFunc = ($event: any) => any

export const OP_EVENT_PIPE = '|@'

// `@name` handles an event of its element, and `|@name` handles the messages of a pipe.  On a `<meta>`,
// which is not in the page, `@name` handles an event of its container, which is the component itself at the top level.
// With `.window` it handles an event of the window.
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
      const isMeta = isMetaElement(el)
      // Read now, because the `<meta>` is removed before the effect runs.
      const parent = el.parentElement
      // `.once` is not left to the browser, because the window is listened to again when the component is back.
      let handled = false
      const onEvent: handlerFunc = event => {
        // Checked first, so that an event from an element inside is not prevented or stopped, and does not use up `.once`.
        if (!(MOD_SELF in mods) || event.target === event.currentTarget) {
          // Also for an event which is not handled because of `.once`, `.debounce` or `.throttle`.  Otherwise the
          // second submit of a form would still load a page.
          if (MOD_PREVENT in mods) {
            event.preventDefault()
          }
          if (MOD_STOP in mods) {
            event.stopPropagation()
          }
          if (!(handled && MOD_ONCE in mods)) {
            handled = true
            listener(event)
          }
        }
      }
      // The window outlives the component, so this must also stop while the component is away, as an effect does.
      ctx.effect(() => {
        const target =
          MOD_WINDOW in mods ? window :
          !isMeta ? el :
          // Directly in a branch, such as `*if`, there was no parent yet, but by now the content is in its place.
          parent ?? ctx.start.parentElement ?? ctx.host

        target.addEventListener(kebab, onEvent)
        return () => target.removeEventListener(kebab, onEvent)
      })
    }
    ctx.onTeardown(() => clearTimeout(timer))
  }
}
