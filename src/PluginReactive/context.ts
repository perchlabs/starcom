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
  ObjectKeys,
  ObjectDefineProperty,
  safeNodeName,
  uniqueArr,
  cloneTemplateContent,
  removeBetween,
  logWarn,
  attempt,
} from '../common.ts'
import { evaluate } from './expression.ts'
import { hasBranchDir, walkChildren } from './walk.ts'
import type { Registry } from './registry.ts'
import { createRegistry, RECEIVER_LOCAL } from './registry.ts'

type StoreItem = [
  camel: string | symbol,
  value: any,
  // Read and written by calling `value`, as signals and computed values are.
  isReactive?: boolean,
]
type StoreItemRecord = Record<string, StoreItem>

const syncMap: StoreItemRecord = {}

// Create the root context of a component.  This is the only place a local registry is created.
export const createContext = (
  man: ComponentManager,
  host: HTMLElement,
  dataRaw: DataRecord = {},
): Context => makeContext(man, host, createRegistry(RECEIVER_LOCAL), new Set, dataRaw)

// Nested contexts are made by `scope`, which passes down the registry and the tasks it captured.
const makeContext = (
  man: ComponentManager,
  host: HTMLElement,
  registry: Registry,
  // What runs while the component is connected, in the order it was set up.  An `*if` comes before its content.
  tasks: Set<() => void>,

  dataRaw: DataRecord = {},
  dataParent: DataRecord = {},
  // The parent's `children`, which this context is in until it is torn down.
  siblings?: Set<Context>,

): Context => {
  // Mark the two ends of the mounted content.  Comments are used because `normalize` removes empty text.
  const start = new Comment
  const end = new Comment

  // Set once torn down, so that work which is still queued does not start.
  let dead = false
  const children = new Set<Context>()

  const storeName = `${SYS_CODE}-${safeNodeName(host)}`
  const data: DataRecord = {}
  const proxy = createFallbackProxy(data, dataParent)
  const teardowns: (() => void)[] = []

  const ctx: Context = {
    man,
    registry,

    start,
    end,

    data: proxy,

    scope(dataNew: DataRecord = {}) {
      return makeContext(
        man,
        host,
        registry,
        tasks,

        dataNew,
        proxy,
        children,
      )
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
          children.forEach(child => child.teardown())
          teardowns.forEach(fn => attempt(fn))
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
      const task = () => {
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
      tasks.add(task)
      ctx.onTeardown(() => {
        tasks.delete(task)
        end()
      })
      task()
    },

    // Called when the component is removed from the page or put back.  Stops or restarts the effects of all
    // its contexts, and unlike `teardown` it keeps the data and the elements.
    connectionChanged() {
      untracked(() => tasks.forEach(task => task()))
    },

    onTeardown(fn: () => void) {
      // Cleanup registered after teardown, such as by an effect which tore down its own context, runs
      // now.  Otherwise it would never run.
      if (dead) {
        fn()
      } else {
        teardowns.push(fn)
      }
    },

    // The optional data comes before the data of the context, as it does in a nested context.
    eval(exp: string | symbol, data?: DataRecord | null): unknown {
      return isSymbol(exp)
        ? ctx.data[exp]
        : evaluate(exp, data ? createFallbackProxy(data, proxy) : proxy)
    },

    [STORE_MOD_VAR](entry) {
      addItem(createSimpleItem(entry))
    },

    [STORE_MOD_CALC]([key, getter]) {
      addItem([key, createComputed(getter, ctx.label), true])
    },

    [STORE_MOD_SYNC](entry) {
      addShared(entry, () => createSimpleItem(entry))
    },

    [STORE_MOD_SAVE](entry) {
      addShared(entry, keyId => {
        const [camel, value] = entry
        if (isFunction(value)) {
          return entry
        }

        const json = localStorage.getItem(keyId)
        const signal = createSignal(json ? JSON.parse(json) : value)
        // This effect should not be cleaned up with the context.
        //
        // JSON has no `undefined`, and it would be stored as the text "undefined", which cannot be read
        // again.  An empty text is stored instead, so that the default is used after a reload.
        createEffect(() => localStorage.setItem(keyId, JSON.stringify(signal()) ?? ''), ctx.label)()

        return [camel, signal, true]
      })
    },
  }

  // Add data which every component of the same name shares.
  const addShared = ([camel]: StoreAdderEntry, create: (keyId: string) => StoreItem) => {
    if (!isSymbol(camel)) {
      const keyId = `${storeName}-${camel}`
      addItem(syncMap[keyId] ??= create(keyId))
    }
  }

  const addItem = ([camel, val, isReactive]: StoreItem) => {
    if (isReactive) {
      ObjectDefineProperty(data, camel, {
        get: val,
        set: val,
        enumerable: true,
      })
    } else {
      data[camel] = val
    }
  }

  const createSimpleItem = ([key, val]: StoreAdderEntry): StoreItem =>
    isSymbol(val) ? [key, val] :
    isFunction(val) ? [key, val.bind(host)] :
    [key, createSignal(val), true]

  Reflect.ownKeys(dataRaw).forEach((key => addItem(createSimpleItem([key, dataRaw[key]]))))

  siblings?.add(ctx)

  return ctx
}

const createFallbackProxy = (data: DataRecord, parent: DataRecord) =>
  new Proxy(data, {
    has(_target, camel) {
      return camel in data || camel in parent
    },
    ownKeys(_target) {
      return uniqueArr(ObjectKeys(data), ObjectKeys(parent))
    },
    get(_target, camel) {
      if (camel === Symbol.unscopables) {
        return
      }
      return camel in data ? data[camel] : parent[camel]
    },
    set(_target, camel, val) {
      if (camel in data) {
        return Reflect.set(data, camel, val)
      }
      if (camel in parent) {
        return Reflect.set(parent, camel, val)
      }

      logWarn(`Property '${String(camel)}' undefined`)

      return false
    },
  })
