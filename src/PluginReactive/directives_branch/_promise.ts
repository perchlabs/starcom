import type {
  Context,
  DataRecord,
  BranchDirectiveHandler,
  WalkableReturn,
} from '../reference.ts'
import {
  STORE_DEFAULT_INDEX,
} from '../reference.ts'
import { DIR_EXP, DIR_OP, DIR_FULL } from '../../reference.ts'
import { nextWalkable, parentAndAnchor } from '../utils.ts'
import {
  isString,
  isSimplePath,
  isPromisePending,
  ObjectValues,
  PromiseResolve,
} from '../../common.ts'
import {
  getDirectives,
} from '../../directive.ts'

export const OP_AWAIT = '*await'
const OP_THEN = '*then'
const OP_CATCH = '*catch'

export const OP_GET = '*get'
export const OP_QUERY = '*query'
export const OP_POST = '*post'
export const OP_PUT = '*put'
export const OP_PATCH = '*patch'
export const OP_DELETE = '*delete'

// The blocks of a promise directive: the pending block, and the `*then` and `*catch` result blocks.
const enum Block {
  Promise,
  Then,
  Catch,
}

// A block element and the name its value is bound to (empty for the default store index).
type BlockSpec = [
  el: Element,
  exp: string,
]
interface BlockSpecs {
  [Block.Promise]: BlockSpec
  [Block.Then]?: BlockSpec
  [Block.Catch]?: BlockSpec
}

type Filters = {
  [k in Block]: RegExp
}

const makeDirectiveFilter = (opArr: string[]) =>
  new RegExp('^' + ObjectValues(opArr).map(RegExp.escape).join('|'))
const filters: Filters = {
  [Block.Promise]: makeDirectiveFilter([OP_AWAIT, OP_GET, OP_POST, OP_PUT, OP_PATCH]),
  [Block.Then]: makeDirectiveFilter([OP_THEN]),
  [Block.Catch]: makeDirectiveFilter([OP_CATCH]),
}
const rePipe = /^\|(%%|!!)/


const removeDirectives = (el: Element, key: Block) =>
  getDirectives(el, filters[key]).forEach(def => el.removeAttribute(def[DIR_FULL]))

export const _promise: BranchDirectiveHandler = (
  ctxRoot,
  elRoot,
  dirRoot,
) => {
  const [expRoot] = dirRoot
  const op = dirRoot[DIR_OP]

  if (!expRoot) {
    return
  }
  let ctx: Context | undefined
  let ptr: WalkableReturn = elRoot

  // Every op other than `*await` is a fetch, named after its HTTP method (`*get` is GET).
  const method = op !== OP_AWAIT && op.slice(1)

  removeDirectives(elRoot, Block.Promise)
  const blkSpecs: BlockSpecs = {
    [Block.Promise]: [elRoot, expRoot]
  }

  const scan = (key: Block, forceWalk: boolean) => {
    if (ptr) {
      if (getDirectives(ptr, filters[Block.Promise]).length) {
        throw ''
      }

      let tpl: BlockSpec | undefined
      const [dir] = getDirectives(ptr, filters[key])
      if (dir) {
        // if (exp && !isValidCamel(exp)) {
        //   throw `${key} invalid name '${exp}'`
        // }

        tpl = blkSpecs[key] = [ptr, dir[DIR_EXP]]
      }
      if (tpl || forceWalk) {
        ptr = nextWalkable(ptr)
      }
      return tpl
    }
  }
  const soft = (key: Block) => scan(key, false)
  const hard = (key: Block) => scan(key, true)

  try {
    if (soft(Block.Then)) {
      soft(Block.Catch)
    } else if (!hard(Block.Catch)) {
      soft(Block.Then)
      soft(Block.Catch)
    }
  } catch (e) {}

  const [parent, anchor] = parentAndAnchor(elRoot)
  ObjectValues(blkSpecs).forEach(([el]) => el.remove())

  if (!parent) {
    return ptr
  }

  const isAwaitOp = op === OP_AWAIT
  const hasResultBlock = !!(blkSpecs[Block.Then] || blkSpecs[Block.Catch])
  if (!isAwaitOp && !hasResultBlock) {
    blkSpecs[Block.Then] = [elRoot, '']
    // A piped result is printed by its receiver instead.  (The response body can only be read once.)
    if (!getDirectives(elRoot, rePipe).length) {
      elRoot.setAttribute('!!', '')
    }
  }
  const hasSeparatePromiseBlock = elRoot !== blkSpecs[Block.Then]?.[0] && elRoot !== blkSpecs[Block.Catch]?.[0]

  let controller: AbortController | undefined

  // Replace the block on display with `key`'s block, if there is one.
  const show = (key: Block, value?: unknown) => {
    ctx?.teardown()
    ctx = undefined
    if (blkSpecs[key]) {
      const [el, exp] = blkSpecs[key]
      const data: DataRecord = {}
      if (key !== Block.Promise) {
        data[exp || STORE_DEFAULT_INDEX] = value
      }
      try {
        ctx = ctxRoot.scope(el, data).mount(parent, anchor)
      } catch (err) {
        console.error(err)
      }
    }
  }

  // Each run aborts the previous one.  The abort cancels an in-flight fetch, and a run whose signal
  // was aborted never shows a block, so a slower, older result cannot replace a newer one.
  ctxRoot.onTeardown(() => controller?.abort())

  ctxRoot.effect(async () => {
    controller?.abort()
    const {signal} = controller = new AbortController

    try {
      let promise: Promise<unknown>
      if (method) {
        const url = isSimplePath(expRoot) ? expRoot : ctxRoot.eval(expRoot)
        if (!isString(url)) {
          throw `Fetch ${method} URL is not a string`
        }
        promise = fetch(url, {method, signal})
      } else {
        promise = PromiseResolve(ctxRoot.eval(expRoot))
      }

      if (hasSeparatePromiseBlock && await isPromisePending(promise) && !signal.aborted) {
        show(Block.Promise)
      }

      let key: Block = Block.Then
      let value: unknown
      try {
        value = await promise
      } catch (err) {
        key = Block.Catch
        value = err
      }
      if (!signal.aborted) {
        show(key, value)
      }
    } catch (err) {
      console.error(err)
    }
  })

  return ptr
}
