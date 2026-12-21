import type {
  ComponentManager,
} from '../reference.ts'
import {
  SYS_CODE,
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
  safeNodeName,
  cloneTemplateContent,
  removeBetween,
  logWarn,
  attempt,
} from '../common.ts'
import { evaluate } from './expression.ts'
import { hasBranchDir, walkChildren } from './walk.ts'
import type { Registry } from './registry.ts'
import { createRegistry, RECEIVER_LOCAL } from './registry.ts'

// Reads a value when it is called without an argument, and writes it when it is called with one.
type Accessor = (value?: any) => any

// The data of `.sync` and `.save`, which every component of the same name shares.
const syncMap: Record<string, Accessor> = {}

// The end of every scope chain, which is only asked for names which no scope has.
const noData: DataRecord = new Proxy({}, {
  set(_target, camel) {
    logWarn(`Property '${String(camel)}' undefined`)
    return false
  },
})

// Create the root context of a component.  This is the only place a local registry is created.
export const createRootContext = (
  man: ComponentManager,
  host: HTMLElement,
  dataRaw: DataRecord = {},
): Context => makeContext(man, host, createRegistry(RECEIVER_LOCAL), dataRaw)

// What a context has to stop and clean up: its effects, its nested contexts and its other cleanup.
interface Lifecycle {
  teardown(): void
  checkConnection?(): void
}

// Nested contexts are made by `scope`, which passes down the registry it captured.
const makeContext = (
  man: ComponentManager,
  host: HTMLElement,
  registry: Registry,

  dataRaw: DataRecord = {},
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
  const data: DataRecord = Object.create(dataParent)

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
    registry,

    start,
    end,

    data,

    scope(dataNew: DataRecord = {}) {
      const child = makeContext(
        man,
        host,
        registry,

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
      const start = createEffect(fn, label)
      let stop: (() => void) | undefined
      const end = () => {
        stop?.()
        stop = undefined
      }
      const checkConnection = () => {
        if (host.isConnected) {
          // Runs once the current code is done, but before timers and the next paint.
          queueMicrotask(() => {
            // It may have been torn down, disconnected, or connected twice, since this was scheduled.
            if (!dead && !stop && host.isConnected) {
              stop = start()
              // It may have torn down its own context, or removed the component.
              if (dead || !host.isConnected) {
                end()
              }
            }
          })
        } else {
          end()
        }
      }
      addLifecycle({checkConnection, teardown: end})
      checkConnection()
    },

    // Called when the component is removed from the page or put back.  Stops or restarts the effects of all
    // its contexts, and unlike `teardown` it keeps the data and the elements.
    checkConnection() {
      untracked(() => lifecycles.forEach(item => item.checkConnection?.()))
    },

    onTeardown(teardown: () => void) {
      addLifecycle({teardown})
    },

    // The extra data comes before the data of the context, as it does in a nested context.
    eval(exp: string | symbol, dataExtra?: DataRecord | null): unknown {
      return isSymbol(exp)
        ? data[exp]
        : evaluate(exp, dataExtra ? Object.create(data, ObjectDescriptors(dataExtra)) : data)
    },

    [STORE_MOD_VAR](entry) {
      addValue(entry)
    },

    [STORE_MOD_CALC]([camel, getter]) {
      addItem(camel, createComputed(getter, ctx.label))
    },

    [STORE_MOD_SYNC]([camel, value]) {
      addShared(camel, () => createValue(value))
    },

    [STORE_MOD_SAVE]([camel, value]) {
      addShared(camel, keyId => {
        const isFunc = isFunction(value)
        const json = !isFunc && localStorage.getItem(keyId)
        const signal = createSignal(json ? JSON.parse(json) : value)
        if (!isFunc) {
          // This effect should not be cleaned up with the context.  JSON has no `undefined`, and it would be
          // stored as the text "undefined", which cannot be read again.  An empty text is stored instead, so
          // that the default is used after a reload.
          createEffect(() => localStorage.setItem(keyId, JSON.stringify(signal()) ?? ''), ctx.label)()
        }
        return signal
      })
    },
  }

  const addShared = (camel: string | symbol, create: (keyId: string) => Accessor) => {
    if (!isSymbol(camel)) {
      const keyId = `${SYS_CODE}-${safeNodeName(host)}-${camel}`
      addItem(camel, syncMap[keyId] ??= create(keyId))
    }
  }

  const addItem = (camel: string | symbol, accessor: Accessor, configurable?: boolean) => {
    ObjectDefineProperty(data, camel, {
      get: accessor,
      set: accessor,
      enumerable: true,
      configurable,
    })
  }

  const createValue = (value: any) => createSignal(isFunction(value) ? value.bind(host) : value)

  // A function, such as one of the component class, can be replaced by a variable of the same name.
  const addValue = ([camel, value]: StoreAdderEntry) => addItem(camel, createValue(value), isFunction(value))

  Reflect.ownKeys(dataRaw).forEach(camel => addValue([camel, dataRaw[camel]]))

  return ctx
}
