import type {
  ComponentManager,
} from '../reference.ts'
import {
  SYS_CODE,
} from '../reference.ts'
import type {
  Context,
  ContextableNode,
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
  computed as createComputed,
  effect as createEffect,
  signal as createSignal,
} from './alien-signals'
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
import { untracked } from './utils.ts'
import type { Registry } from './registry.ts'
import { createRegistry } from './registry.ts'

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
  ptr: ContextableNode,
  dataRaw: DataRecord = {},
): Context => makeContext(man, host, createRegistry('Local'), ptr, dataRaw)

// Nested contexts are made by `scope`, which passes down the registry it captured.
const makeContext = (
  man: ComponentManager,
  host: HTMLElement,
  registry: Registry,
  ptr: ContextableNode,

  dataRaw: DataRecord = {},
  dataParent: DataRecord = {},
  // The parent's `children`, which this context is in until it is torn down.
  siblings?: Set<Context>,

): Context => {
  // Mark the two ends of the mounted content.  Comments are used because `normalize` removes empty text.
  const start = new Comment
  const end = new Comment

  let mounted = false
  // Set once torn down, so that work which is still queued does not start.
  let dead = false
  const children = new Set<Context>()

  const storeName = `${SYS_CODE}-${safeNodeName(host)}`
  const data: DataRecord = {}
  const proxy = createFallbackProxy(data, dataParent)
  const teardowns: (() => void)[] = []

  const ctx: Context = {
    man,
    ptr,
    registry,

    start,
    end,

    get data() {
      return proxy
    },

    scope(ptr: Element, dataNew: DataRecord = {}) {
      return makeContext(
        man,
        host,
        registry,
        ptr,

        dataNew,
        proxy,
        children,
      )
    },

    mount(anchor: ChildNode) {
      untracked(() => {
        if (mounted) {
          const parent = anchor.parentNode!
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
        } else {
          // The content is walked inside a fragment, so that a branch directive on the element itself
          // has a parent to put its anchor in.
          let content = new DocumentFragment
          // A template with another branch directive is kept whole, so that the directive runs.
          if (isTemplateElement(ptr) && !hasBranchDir(ptr)) {
            content = cloneTemplateContent(ptr)
          } else {
            content.append(ptr.cloneNode(true))
          }
          walkChildren(ctx, content)
          anchor.before(start, content, end)
          mounted = true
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

    schedule(fn, label = ctx.label) {
      // TODO: This should be analyzed.
      // queueMicrotask(() => {
      setTimeout(() => {
        if (!dead) {
          attempt(fn, label)
        }
      })
    },

    effect(fn, label = ctx.label) {
      ctx.schedule(() => {
        // Only a function is a cleanup.  Anything else, such as a promise, is ignored.
        ctx.onTeardown(createEffect(() => {
          const result = attempt(fn, label)
          return isFunction(result) ? () => attempt(result, label) : undefined
        }))
      })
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

    eval(exp: string | symbol, data?: DataRecord | null): unknown {
      return isSymbol(exp)
        ? ctx.data[exp]
        : evaluate(exp, ctx.data, data ?? {})
    },

    [STORE_MOD_VAR](entry) {
      addItem(createSimpleItem(entry))
    },

    [STORE_MOD_CALC]([key, getter]) {
      const {label} = ctx
      addItem([key, createComputed(prev => attempt(() => getter(prev), label)), true])
    },

    [STORE_MOD_SYNC]([camel, value]) {
      if (isSymbol(camel)) {
        return
      }

      const keyId = `${storeName}-${camel}`
      syncMap[keyId] ??= createSimpleItem([camel, value])
      addItem(syncMap[keyId])
    },

    [STORE_MOD_SAVE]([camel, value]) {
      if (isSymbol(camel)) {
        return
      }

      const persistItem = (): StoreItem => {
        if (isFunction(value)) {
          return [camel, value]
        }

        const json = localStorage.getItem(keyId)
        const signal = createSignal(json ? JSON.parse(json) : value)
        const {label} = ctx
        // This effect should not be cleaned up with the context.
        createEffect(() => {
          attempt(() => localStorage.setItem(keyId, JSON.stringify(signal())), label)
        })

        return [camel, signal, true]
      }

      const keyId = `${storeName}-${camel}`
      syncMap[keyId] ??= persistItem()
      addItem(syncMap[keyId])
    },
  }

  const addItem = ([camel, val, isReactive]: StoreItem) => {
    if (isReactive) {
      ObjectDefineProperty(data, camel, {
        get() { return val() },
        set(valNew) { val(valNew) },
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
