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
  isShadowRoot,
  isTemplateElement,
  ArrayFrom,
  ObjectKeys,
  ObjectDefineProperty,
  safeNodeName,
  uniqueArr,
  cloneTemplateContent,
  deleteRange,
  logWarn,
} from '../common.ts'
import { evaluate } from './expression.ts'
import { walk, walkChildren } from './walk.ts'
import type { Registry } from './registry.ts'
import { createRegistry } from './registry.ts'

interface Frag {
  start: Text
  end: Text
}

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
  teardownCallback: () => void = () => {},

): Context => {
  const frag: Frag | null = isTemplateElement(ptr)
    ? {start: new Text, end: new Text}
    : null
  const walkable: ContextableNode = frag
    ? cloneTemplateContent(ptr as HTMLTemplateElement)
    : isShadowRoot(ptr)
      ? ptr
      : ptr.cloneNode(true) as Element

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

    get start() {
      return frag?.start ?? walkable
    },

    get walkable() {
      return walkable
    },

    get data() {
      return proxy
    },

    scope(ptr: Element, dataNew: DataRecord = {}) {
      const scoped = makeContext(
        man,
        host,
        registry,
        ptr,

        dataNew,
        proxy,
        () => children.delete(scoped),
      )
      children.add(scoped)

      return scoped
    },

    mount(parent: ContextableNode, anchor: Node) {
      if (frag) {
        const {start, end} = frag
        if (mounted) {
          let node: Node | null = start
          let next: Node | null
          while (node) {
            next = node.nextSibling
            parent.insertBefore(node, anchor)
            if (node === end) {
              break
            }
            node = next
          }
        } else {
          walkChildren(ctx)
          parent.insertBefore(end, anchor)
          parent.insertBefore(start, end)
          parent.insertBefore(walkable, end)
        }
      } else {
        if (!mounted) {
          walk(ctx, walkable as Element)
        }

        parent.insertBefore(walkable, anchor)
      }

      mounted = true

      return ctx
    },

    teardown() {
      if (!dead) {
        dead = true

        ArrayFrom(children).forEach(child => child.teardown())
        teardowns.forEach(fn => fn())
        teardownCallback()

        if (!mounted) {
          return
        }

        if (frag) {
          // if (!contextableParent(frag.start)) {
          //   console.warn('DEBUG frag.start does not have a parent')
          //   return
          // }

          deleteRange(frag.start, frag.end, true)

          // const range = new Range
          // range.setStartBefore(frag.start)
          // range.setEndAfter(frag.end)
          // range.deleteContents()
        } else {
          ;(walkable as Element).remove?.()
        }
      }
    },

    schedule(fn) {
      setTimeout(() => {
        if (!dead) {
          fn()
        }
      })
    },

    effect(fn, cleanup?) {
      ctx.schedule(() => {
        // Only a function is a cleanup.  Anything else, such as a promise, is ignored.
        ctx.onTeardown(createEffect(() => {
          const result: unknown = fn()
          return isFunction(result) ? result : undefined
        }))
        if (cleanup) {
          ctx.onTeardown(cleanup)
        }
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

    [STORE_MOD_CALC](entry) {
      addItem([entry[0], createComputed(entry[1]), true])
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
        // This effect should not be cleaned up with the context.
        createEffect(() => {
          localStorage.setItem(keyId, JSON.stringify(signal()))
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
