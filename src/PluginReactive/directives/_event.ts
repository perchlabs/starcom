import {
  MOD_ONCE,
  MOD_DEBOUNCE,
  MOD_THROTTLE,
  MOD_WINDOW,
  MOD_PREVENT,
  MOD_SELF,
  MOD_OUTSIDE,
  MOD_STOP,
  MOD_KEY,
  MOD_HOLD,
} from '../reference.ts'
import { isArray, isFunction, isMetaElement, listen, logWarn, toMs } from '../../common.ts'
import { getModValues, INVALID } from '../../directive.ts'
import { toSimpleOrFunctionExp } from '../expression.ts'
import { pipeEffect } from '../pipe.ts'
import { trigger } from '../store.ts'
import type { PassiveDirective } from '../directive_handlers.ts'

type EventHandler = ($event: any) => any

const OP_EVENT_PIPE = '|@'

// The name of the pressed key as `.key` has it, which is in lower case as attribute names are.
// A browser which fills in a form can send a key event without a key.
const keyName = ({key}: KeyboardEvent) => key === ' ' ? 'space' : key?.toLowerCase()

// `@name` handles an event of its element, and `|@name` handles the messages of a pipe.  On a `<meta>`,
// which is not in the page, `@name` handles an event of its container, which is the component itself at the top level.
// With `.window` it handles an event of the window, and with `.outside` one which did not come through its element.
export const _event = {
  ops: ['@', OP_EVENT_PIPE],
  run: (ctx, el, dir) => {
    const [exp, mods, full, , kebab, op] = dir
    const isPipe = op === OP_EVENT_PIPE
    if (!kebab) {
      throw INVALID
    }

    const evalExp = () => ctx.eval(toSimpleOrFunctionExp(exp, isPipe ? '$msg' : '$event'))
    let handler = evalExp()

    // Anything except a function is a path to an array, which each message is added to.  It is read again each time,
    // because the variable can be replaced.
    if (isPipe && !isFunction(handler)) {
      handler = (msg: unknown) => {
        const list = evalExp()
        if (isArray(list)) {
          list.push(msg)
          trigger(evalExp)
        } else {
          logWarn(`[${full}] not an array`)
        }
      }
    }

    if (!isFunction(handler)) {
      throw `not a function: ${exp}`
    }

    const run = handler.bind(el)
    const wait = toMs(mods[MOD_DEBOUNCE] ?? mods[MOD_THROTTLE] ?? 250, full)
    let timer: number | undefined

    const listener: EventHandler =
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
      pipeEffect(ctx, dir, listener)
    } else {
      const isMeta = isMetaElement(el)
      // Read now, because the `<meta>` is removed before the effect runs.
      const parent = el.parentElement
      // Set once `.once` is used up.  The listener is not removed then, because `.prevent` and `.stop` still apply to
      // later events, and because it would be added again when the component is put back.
      let isOnceUsed = false
      const keys = getModValues(mods, MOD_KEY)
      const heldKeys = getModValues(mods, MOD_HOLD)

      const isOutside = MOD_OUTSIDE in mods
      // For `.outside`: the events which have not come through the element.  They are followed on their way down,
      // because the window cannot see into a closed shadow root.
      const outsideEvents = new WeakSet<Event>()

      // Whether the event passes `.self`, `.outside`, `.key` and `.hold`.  A modifier which is not set always passes.
      const isMatch = (event: any) => {
        const isSelf = !(MOD_SELF in mods) || event.target === event.currentTarget
        const isKey = !keys.length || keys.includes(keyName(event))
        // These are properties of the event, such as `shiftKey`.
        const isHeld = heldKeys.every(name => event[`${name}Key`])
        return isSelf && isKey && isHeld && (!isOutside || outsideEvents.has(event))
      }

      const onEvent: EventHandler = event => {
        // Checked first, so that an event which is ignored is not prevented or stopped, and does not use up `.once`.
        if (isMatch(event)) {
          // Also for an event which is not handled because of `.once`, `.debounce` or `.throttle`.  Otherwise the
          // second submit of a form would still load a page.
          if (MOD_PREVENT in mods) {
            event.preventDefault()
          }
          if (MOD_STOP in mods) {
            event.stopPropagation()
          }
          if (!isOnceUsed) {
            isOnceUsed = MOD_ONCE in mods
            listener(event)
          }
        }
      }
      // The window outlives the component, so this must also stop while the component is away, as an effect does.
      ctx.effect(() => {
        const controller = new AbortController
        const {signal} = controller
        const target =
          !isMeta ? el :
          // Directly in a branch, such as `*if`, there was no parent yet, but by now the content is in its place.
          parent ?? ctx.start.parentElement ?? ctx.host

        if (isOutside) {
          // The window comes first.  An event which is already past it is ignored, such as the click which has just
          // opened a menu.
          listen(window, kebab, event => outsideEvents.add(event), {signal, capture: true})
          listen(target, kebab, event => outsideEvents.delete(event), {signal, capture: true})
        }
        listen(isOutside || MOD_WINDOW in mods ? window : target, kebab, onEvent, {signal})
        return () => controller.abort()
      })
    }
    ctx.onTeardown(() => clearTimeout(timer))
  },
} satisfies PassiveDirective
