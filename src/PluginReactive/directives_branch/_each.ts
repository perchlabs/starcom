import type {
  Context,
} from '../reference.ts'
import type { DataRecord } from '../../reference.ts'
import { isObject, isArray, pullAttr } from '../../common.ts'
import { swapForAnchor, nextWalkable } from '../utils.ts'
import type { BranchDirective } from '../directive_handlers.ts'

const forAliasRE = /([\s\S]*?)\s+(?:in|of)\s+([\s\S]*)/
const forIteratorRE = /,([^,\}\]]*)(?:,([^,\}\]]*))?$/
const stripParensRE = /^\(|\)$/g
const destructureRE = /^[{[]\s*((?:[\w_$]+\s*,?\s*)+)[\]}]$/

export const _each = {
  ops: '*each',
  run: (ctxOuter, el, [exp]) => {
    const inMatch = exp.match(forAliasRE)
    if (!inMatch) {
      throw `expression: ${exp}`
    }

    const sourceExp = inMatch[2].trim()
    let valueExp = inMatch[1].trim().replace(stripParensRE, '').trim()
    let destructureBindings: string[] | undefined
    let isArrayDestructure = false
    let indexName = 'index'
    let objIndexName: string | undefined

    // Rows are matched to the previous render by this key, or by their position when there is none.
    const keyExp = pullAttr(el, '+key')

    let match
    if ((match = valueExp.match(forIteratorRE))) {
      valueExp = valueExp.replace(forIteratorRE, '').trim()
      indexName = match[1].trim()
      objIndexName = match[2]?.trim()
    }

    if ((match = valueExp.match(destructureRE))) {
      destructureBindings = match[1].split(',').map(s => s.trim())
      isArrayDestructure = valueExp[0] === '['
    }

    const next = nextWalkable(el)
    const anchor = swapForAnchor(el)

    const createChildData = (
      value: any,
      index: number,
      objKey?: string
    ) => {
      const data: DataRecord = {}
      if (destructureBindings) {
        destructureBindings.forEach(
          (b, i) => (data[b] = value[isArrayDestructure ? i : b])
        )
      } else {
        data[valueExp] = value
      }

      data[indexName] = objKey ?? index
      if (objIndexName) {
        data[objIndexName] = index
      }

      return data
    }

    const createDataArr = (source: unknown): DataRecord[] => {
      const dataArr: DataRecord[] = []

      let i = 0
      if (isArray(source)) {
        for (;i < source.length; i++) {
          dataArr.push(createChildData(source[i], i))
        }
      } else if (typeof source === 'number') {
        for (;i < source; i++) {
          dataArr.push(createChildData(i, i))
        }
      } else if (isObject(source)) {
        for (const k in source) {
          dataArr.push(createChildData(source[k], i++, k))
        }
      }

      return dataArr
    }

    // The rows of the previous render, in order and by key.
    let ctxs: Context[] = []
    let keyMap = new Map<unknown, Context>()

    // Changes with each update and on teardown, so that the remaining parts of an older update are dropped.
    let latestRun = 0
    ctxOuter.onTeardown(() => latestRun++)

    ctxOuter.effect(() => {
      const prevKeyMap = keyMap
      const nextKeyMap = new Map<unknown, Context>()

      const nextCtxs = createDataArr(ctxOuter.eval(sourceExp)).map((data, index) => {
        const key = keyExp ? ctxOuter.eval(keyExp, data) : index
        let ctx = prevKeyMap.get(key)
        if (ctx) {
          // Taken out, so that a repeated key gets a row of its own.
          prevKeyMap.delete(key)
          for (const k in data) {
            ctx.data[k] = data[k]
          }
        } else {
          ctx = ctxOuter.scope(data)
        }
        nextKeyMap.set(key, ctx)
        return ctx
      })

      const kept = new Set(nextCtxs)
      ctxs.forEach(ctx => kept.has(ctx) || ctx.teardown())

      // New rows are mounted in parts, from the first one on, so that the browser can paint in between.
      const run = ++latestRun
      const placeRows = (size: number) => {
        const start = performance.now()
        const added = new Set(nextCtxs.filter(ctx => !ctx.end.parentNode).slice(0, size))

        // Place the rows from the last one backwards.  A row which is already right before the
        // following one stays, a moved row is moved and a new row of this part is mounted.
        let ref: ChildNode = anchor
        for (let i = nextCtxs.length; i--;) {
          const ctx = nextCtxs[i]
          if (ctx.end.parentNode || added.has(ctx)) {
            if (ctx.end.nextSibling !== ref) {
              ctx.mount(ref, el)
            }
            ref = ctx.start
          }
        }

        if (added.size === size) {
          // The next part is sized to take about 16 ms.  The time can be 0, as browsers round it.
          // It is read here and not in the message, which can come after a paint.  Painting a long list is slow
          // however few rows are new, so the parts would shrink to one row each.
          const nextSize = Math.ceil(size * 16 / (performance.now() - start || 1))
          // A message is used, because timers are slowed down in a hidden tab.
          const {port1, port2} = new MessageChannel
          port1.onmessage = () => {
            if (run === latestRun) {
              placeRows(nextSize)
            }
          }
          port2.postMessage(0)
        }
      }
      placeRows(20)

      ctxs = nextCtxs
      keyMap = nextKeyMap
    })

    return next
  },
} satisfies BranchDirective
