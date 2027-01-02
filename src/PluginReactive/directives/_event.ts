import { isFunction, isMetaElement, listen, ObjectDefineProperty } from '../../common.ts'
import { INVALID, toCount } from '../../directive.ts'
import { toSimpleOrFunctionExp } from '../expression.ts'
import type { TimingMods } from '../timing.ts'
import { withTiming } from '../timing.ts'
import type { DirectiveDef, ModFlag, ModList, ModValue } from '../../reference.ts'
import { DIR_KEBAB } from '../../reference.ts'
import type { Context } from '../reference.ts'
import type { PassiveDirective } from '../directive_handlers.ts'

type EventMods = TimingMods & {
  // How many events are handled, such as `.once(3)`, which is one without a value.
  once?: ModValue
  // Listen to the window instead of the element.
  window?: ModFlag
  // Prevent what the browser does by default.
  prevent?: ModFlag
  // Ignore the events which come from an element inside.
  self?: ModFlag
  // Handle the events which come from anywhere on the page except the element.
  outside?: ModFlag
  // Keep the event from the elements around this one.
  stop?: ModFlag
  // Ignore the other keys, such as with `.key(enter)` or `.key(enter,space)`.
  key?: ModList
  // Ignore the events without all of these keys held, such as with `.hold(shift)` or `.hold(ctrl,alt)`.
  hold?: ModList
}

type EventHandler = ($event: any) => any

// The name of the pressed key as `.key` has it, which is in lower case as attribute names are.
// A browser which fills in a form can send a key event without a key.
const keyName = ({key}: KeyboardEvent) => key === ' ' ? 'space' : key?.toLowerCase()

// Call `handler` with the events of `el` which the modifiers of a directive let through.  The directive must have a name.
export const listenEvent = (
  ctx: Context,
  el: Element,
  dir: DirectiveDef<EventMods>,
  handler: EventHandler,
) => {
  const [, mods, full] = dir
  const kebab = dir[DIR_KEBAB]!
  // In a component the browser clears the target of an event once it is over, so a handler which waits gets it back.
  const listener = withTiming(
    ctx,
    ([event, target]) => handler(
      mods.debounce ? ObjectDefineProperty(event, 'target', {value: target, configurable: true}) : event,
    ),
    mods,
    full,
  )

  const isMeta = isMetaElement(el)
  // Read now, because the `<meta>` is removed before the effect runs.
  const parent = el.parentElement
  // How many events are still handled.  With none left the listener is not removed, because `.prevent` and `.stop`
  // still apply to later events, and because it would be added again when the component is put back.
  let left = toCount(mods.once, full)
  const keys = mods.key ?? []
  const heldKeys = mods.hold ?? []

  const isOutside = mods.outside
  // For `.outside`: the events which have not come through the element.  They are followed on their way down,
  // because the window cannot see into a closed shadow root.
  const outsideEvents = new WeakSet<Event>()

  // Whether the event passes `.self`, `.outside`, `.key` and `.hold`.  A modifier which is not set always passes.
  const isMatch = (event: any) => {
    const isSelf = !mods.self || event.target === event.currentTarget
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
      if (mods.prevent) {
        event.preventDefault()
      }
      if (mods.stop) {
        event.stopPropagation()
      }
      if (left > 0) {
        left--
        listener([event, event.target])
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
    listen(isOutside || mods.window ? window : target, kebab, onEvent, {signal})
    return () => controller.abort()
  })
}

// `@name` handles an event of its element.  On a `<meta>`, which is not in the page, it handles an event of its
// container, which is the component itself at the top level.  With `.window` it handles an event of the window, and
// with `.outside` one which did not come through its element.
export const _event = {
  ops: '@',
  run: (ctx, el, dir) => {
    const [exp] = dir
    if (!dir[DIR_KEBAB]) {
      throw INVALID
    }
    const handler = ctx.eval(toSimpleOrFunctionExp(exp, '$event'))
    if (!isFunction(handler)) {
      throw `not a function: ${exp}`
    }
    listenEvent(ctx, el, dir, handler.bind(el))
  },
} satisfies PassiveDirective<EventMods>
