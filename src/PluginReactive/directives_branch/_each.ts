import type {
  Context,
  BranchDirectiveHandler,
  DataRecord,
} from '../reference.ts'
import { isObject, isArray, pullAttr, logError, logWarn } from '../../common.ts'
import { swapForAnchor, nextWalkable } from '../utils.ts'

const forAliasRE = /([\s\S]*?)\s+(?:in|of)\s+([\s\S]*)/
const forIteratorRE = /,([^,\}\]]*)(?:,([^,\}\]]*))?$/
const stripParensRE = /^\(|\)$/g
const destructureRE = /^[{[]\s*((?:[\w_$]+\s*,?\s*)+)[\]}]$/

export const _each: BranchDirectiveHandler = (
  ctxRoot,
  el,
  [exp],
) => {
  const inMatch = exp.match(forAliasRE)
  if (!inMatch) {
    logWarn(`[*each] expression: ${exp}`)
    return
  }

  const sourceExp = inMatch[2].trim()
  let valueExp = inMatch[1].trim().replace(stripParensRE, '').trim()
  let destructureBindings: string[] | undefined
  let isArrayDestructure = false
  let indexExp = 'index'
  let objIndexExp: string | undefined

  // Rows are matched to the previous render by this key, or by their position when there is none.
  const keyExp = pullAttr(el, ':key')

  let match
  if ((match = valueExp.match(forIteratorRE))) {
    valueExp = valueExp.replace(forIteratorRE, '').trim()
    indexExp = match[1].trim()
    objIndexExp = match[2]?.trim()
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

    data[indexExp] = objKey ?? index
    if (objIndexExp) {
      data[objIndexExp] = index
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

  ctxRoot.effect(() => {
    try {
      const prevKeyMap = keyMap
      const nextKeyMap = new Map<unknown, Context>()

      const nextCtxs = createDataArr(ctxRoot.eval(sourceExp)).map((data, index) => {
        const key = keyExp ? ctxRoot.eval(keyExp, data) : index
        let ctx = prevKeyMap.get(key)
        if (ctx) {
          // Taken out, so that a repeated key gets a row of its own.
          prevKeyMap.delete(key)
          for (const k in data) {
            ctx.data[k] = data[k]
          }
        } else {
          ctx = ctxRoot.scope(el, data)
        }
        nextKeyMap.set(key, ctx)
        return ctx
      })

      const kept = new Set(nextCtxs)
      ctxs.forEach(ctx => kept.has(ctx) || ctx.teardown())

      // Place the rows from the last one backwards.  A row which is already right before the
      // following one stays, a moved row is moved and a new row is mounted.
      let ref: ChildNode = anchor
      for (let i = nextCtxs.length; i--;) {
        const ctx = nextCtxs[i]
        if (ctx.end.nextSibling !== ref) {
          ctx.mount(ref)
        }
        ref = ctx.start
      }

      ctxs = nextCtxs
      keyMap = nextKeyMap
    } catch (e) {
      logError('[*each] ', e)
    }
  })

  return next
}
