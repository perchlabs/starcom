import type {
  ComponentManager,
  WebComponent,
} from '../reference.ts'
import type {
  Context,
  DataRecord,
} from './reference.ts'
import {
  createEffect,
  untracked,
} from './store.ts'
import {
  isSymbol,
  isTemplateElement,
  ObjectDescriptors,
  ObjectCreate,
  cloneTemplateContent,
  removeBetween,
  logWarn,
  attempt,
} from '../common.ts'
import { evaluate } from './expression.ts'
import { fetchHelpers } from './request.ts'
import { addVar } from './variable.ts'
import { hasBranchDir, walkChildren } from './walk.ts'

// The end of every scope chain, which is only asked for names which no scope has.  Every expression can use the
// fetch helpers from here.
const noData: DataRecord = new Proxy(fetchHelpers, {
  set(_target, camel) {
    logWarn(`Variable '${String(camel)}' undefined`)
    return false
  },
})

// What a context has to stop and clean up: its effects, its nested contexts and its other cleanup.
interface Lifecycle {
  teardown(): void
  updateEffects?(): void
}

// Create a context.  The plugin makes the root context of a component, and `scope` makes the nested ones.
export const makeContext = (
  man: ComponentManager,
  host: WebComponent,
  dataRaw: DataRecord,

  dataParent: DataRecord = noData,
  // The parent's `lifecycles`, which this context is in until it is torn down.
  siblings?: Set<Lifecycle>,
): Context => {
  // Mark the two ends of the mounted content.  Comments are used because `normalize` removes empty text.
  const start = new Comment
  const end = new Comment

  // Set once torn down, so that work which is still queued does not start.
  let dead = false
  // In the order they were set up, so an `*if` comes before its content.
  const lifecycles = new Set<Lifecycle>()

  // A scope inherits from the one around it, so the browser finds the nearest variable of a name.  Each one has
  // a getter and a setter, so setting an inherited variable changes the original.
  const data: DataRecord = ObjectCreate(dataParent)

  // What is added after the teardown, such as by an effect which tore down its own context, ends right
  // away.  Otherwise it would never end.
  const addLifecycle = (item: Lifecycle) => {
    if (dead) {
      item.teardown()
    } else {
      lifecycles.add(item)
    }
  }

  const ctx: Context = {
    man,
    host,
    data,
    // Insertion Markers
    start,
    end,

    scope(dataNew: DataRecord = {}) {
      const child = makeContext(
        man,
        host,

        dataNew,
        data,
        lifecycles,
      )
      addLifecycle(child)
      return child
    },

    mount(anchor: ChildNode, el: Element) {
      untracked(() => {
        // The start mark only has a parent once the content is mounted.
        const parent = start.parentNode
        if (parent) {
          // `moveBefore` keeps the focus of an input.  Safari does not have it yet.
          const move = parent.moveBefore ?? parent.insertBefore
          let node: Node | null = start
          let next: Node | null
          while (node) {
            next = node.nextSibling
            move.call(parent, node, anchor)
            if (node === end) {
              break
            }
            node = next
          }
        } else if (!dead) {
          // The content is walked inside a fragment, so that a branch directive on the element itself
          // has a parent to put its anchor in.
          let content = new DocumentFragment
          // A template with another branch directive is kept whole, so that the directive runs.
          if (isTemplateElement(el) && !hasBranchDir(el)) {
            content = cloneTemplateContent(el)
          } else {
            content.append(el.cloneNode(true))
          }
          walkChildren(ctx, content)
          anchor.before(start, content, end)
        }
      })

      return ctx
    },

    teardown() {
      if (!dead) {
        dead = true

        untracked(() => {
          lifecycles.forEach(item => attempt(item.teardown))
          siblings?.delete(ctx)

          // Nothing happens here if the content was never mounted, as the marks have no siblings or parent.
          removeBetween(start, end)
          start.remove()
          end.remove()
        })
      }
    },

    effect(fn, label = ctx.label) {
      const toggle = createEffect(fn, label)
      const updateEffects = () => {
        if (host.isConnected) {
          // Runs once the current code is done, but before timers and the next paint.  By then it may have been
          // torn down or disconnected.
          queueMicrotask(() => toggle(!dead && host.isConnected))
        } else {
          toggle(false)
        }
      }
      addLifecycle({updateEffects, teardown: () => toggle(false)})
      updateEffects()
    },

    // Called when the component is removed from the page or put back.  Stops or restarts the effects of all
    // its contexts, and unlike `teardown` it keeps the data and the elements.
    updateEffects() {
      untracked(() => lifecycles.forEach(item => item.updateEffects?.()))
    },

    onTeardown(teardown: () => void) {
      addLifecycle({teardown})
    },

    // The extra data comes before the data of the context, as it does in a nested context.
    eval(exp: string | symbol, dataExtra?: DataRecord | null): unknown {
      return isSymbol(exp)
        ? data[exp]
        : evaluate(exp, dataExtra ? ObjectCreate(data, ObjectDescriptors(dataExtra)) : data)
    },
  }

  Reflect.ownKeys(dataRaw).forEach(camel => addVar(ctx, camel, dataRaw[camel]))

  return ctx
}
