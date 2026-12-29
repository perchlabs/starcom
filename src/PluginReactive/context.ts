import type {
  ComponentManager,
  WebComponent,
} from '../reference.ts'
import {
  COM_ATTR,
} from '../reference.ts'
import type {
  Context,
  DataRecord,
  StoreAdderEntry,
} from './reference.ts'
import {
  STORE_MOD_VAR,
  STORE_MOD_CALC,
  STORE_MOD_SYNC,
  STORE_MOD_SAVE,
  STORE_MOD_CACHE,
} from './reference.ts'
import {
  createComputed,
  createEffect,
  createSignal,
  untracked,
} from './store.ts'
import {
  isSymbol,
  isFunction,
  isTemplateElement,
  ObjectDefineProperty,
  ObjectDescriptors,
  ObjectCreate,
  cloneTemplateContent,
  removeBetween,
  logWarn,
  attempt,
} from '../common.ts'
import { evaluate } from './expression.ts'
import { fetchHelpers } from './request.ts'
import { hasBranchDir, walkChildren } from './walk.ts'

// Reads a value when it is called without an argument, and writes it when it is called with one.
type Accessor = (value?: any) => any

// The data of `.sync`, `.save` and `.cache`, which every component of the same name shares.
const sharedAccessors: Record<string, Accessor> = {}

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

    start,
    end,

    data,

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

    [STORE_MOD_VAR](entry) {
      addVar(entry)
    },

    [STORE_MOD_CALC]([camel, getter]) {
      defineVar(camel, createComputed(getter, ctx.label))
    },

    [STORE_MOD_SYNC]([camel, value]) {
      addShared(camel, () => createValue(value))
    },

    [STORE_MOD_SAVE](entry, limit) {
      addStored(entry, limit)
    },

    [STORE_MOD_CACHE](entry, limit) {
      addStored(entry, limit, true)
    },
  }

  const addStored = ([camel, value]: StoreAdderEntry, limit?: number, isCache?: boolean) => {
    addShared(camel, storageKey => {
      const isFunc = isFunction(value)
      let json = !isFunc && localStorage.getItem(storageKey)
      // When the limit started to count.  Only stored with a limit.
      const timeKey = `${storageKey}.time`
      let time = limit != null && localStorage.getItem(timeKey)
      // Only checked here, so a value which is in use stays until the page is loaded again.
      if (time && Date.now() - +time >= limit!) {
        json = time = null
      }
      const signal = createSignal(json ? JSON.parse(json) : value)
      if (!isFunc) {
        // This effect should not be cleaned up with the context.  JSON has no `undefined`, and it would be
        // stored as the text "undefined", which cannot be read again.  An empty text is stored instead, so
        // that the default is used after a reload.
        createEffect(() => {
          localStorage.setItem(storageKey, JSON.stringify(signal()) ?? '')
          if (limit != null) {
            // The first run is not a change, so `.cache` keeps the time which was loaded.
            localStorage.setItem(timeKey, `${isCache && time || Date.now()}`)
            time = null
          }
        }, ctx.label)(true)
      }
      return signal
    })
  }

  const addShared = (camel: string | symbol, create: (sharedKey: string) => Accessor) => {
    // The default store value has no name to share it by.
    if (isSymbol(camel)) {
      throw 'needs a name'
    }
    // Not the name of the element, which is only `p` for a component which extends `<p is="my-component">`.
    const {name} = host.constructor.def
    const sharedKey = `${COM_ATTR}-${name}-${camel}`
    defineVar(camel, sharedAccessors[sharedKey] ??= create(sharedKey))
  }

  const defineVar = (camel: string | symbol, accessor: Accessor, configurable?: boolean) => {
    ObjectDefineProperty(data, camel, {
      get: accessor,
      set: accessor,
      enumerable: true,
      configurable,
    })
  }

  const createValue = (value: any) => createSignal(isFunction(value) ? value.bind(host) : value)

  // A function, such as one of the component class, can be replaced by a variable of the same name.
  const addVar = ([camel, value]: StoreAdderEntry) => defineVar(camel, createValue(value), isFunction(value))

  Reflect.ownKeys(dataRaw).forEach(camel => addVar([camel, dataRaw[camel]]))

  return ctx
}
