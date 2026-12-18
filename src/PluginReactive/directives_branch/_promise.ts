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
  PromiseReject,
  PromiseResolve,
} from '../../common.ts'
import {
  getDirectives,
  pullDir,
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

const makeDirectiveFilter = (opArr: string[]) =>
  new RegExp('^' + ObjectValues(opArr).map(RegExp.escape).join('|'))
const rePromise = makeDirectiveFilter([OP_AWAIT, OP_GET, OP_QUERY, OP_POST, OP_PUT, OP_PATCH, OP_DELETE])
// The directive which marks each result block.
const blockOps = {
  [Block.Then]: OP_THEN,
  [Block.Catch]: OP_CATCH,
}
const rePrint = /^\|?(%%|!!)/


const removePromiseDirectives = (el: Element) =>
  getDirectives(el, rePromise).forEach(def => el.removeAttribute(def[DIR_FULL]))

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
  const method = op !== OP_AWAIT && op.slice(1).toUpperCase()

  removePromiseDirectives(elRoot)
  const blkSpecs: BlockSpecs = {
    [Block.Promise]: [elRoot, expRoot]
  }

  // Scanning stops for good at an element which starts its own promise directive.
  let done = false
  // Takes `ptr` as `key`'s block if it has that block's directive (removing the directive), and
  // moves on to the next element when it does or when `forceWalk` is set.
  const scan = (key: Block.Then | Block.Catch, forceWalk: boolean) => {
    let tpl: BlockSpec | undefined
    if (ptr && !done) {
      if (getDirectives(ptr, rePromise).length) {
        done = true
      } else {
        const dir = pullDir(ptr, blockOps[key])
        if (dir) {
          tpl = blkSpecs[key] = [ptr, dir[DIR_EXP]]
        }
        if (tpl || forceWalk) {
          ptr = nextWalkable(ptr)
        }
      }
    }
    return tpl
  }
  const soft = (key: Block.Then | Block.Catch) => scan(key, false)
  const hard = (key: Block.Then | Block.Catch) => scan(key, true)

  if (soft(Block.Then)) {
    soft(Block.Catch)
  } else if (!hard(Block.Catch)) {
    soft(Block.Then)
    soft(Block.Catch)
  }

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
    if (!getDirectives(elRoot, rePrint).length) {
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
        // An HTTP error rejects with its response, so that `*catch` can read the status and the body.
        promise = fetch(url, {method, signal}).then(res => res.ok ? res : PromiseReject(res))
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
        // Without a `*catch` block nothing is shown, so report the error instead of hiding it.
        if (key === Block.Catch && !blkSpecs[key]) {
          console.error(`[${op}] `, value)
        }
        show(key, value)
      }
    } catch (err) {
      console.error(err)
    }
  })

  return ptr
}
