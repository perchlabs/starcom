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
import { _setting, fetchMethods, request } from '../request.ts'
import { nextWalkable, swapForAnchor } from '../utils.ts'
import {
  isString,
  isSimplePath,
  prefixRegExp,
  isPromisePending,
  attempt,
  logError,
} from '../../common.ts'
import {
  getDirectives,
  pullDir,
} from '../../directive.ts'

const OP_AWAIT = '*await'
export const promiseOps = [OP_AWAIT, ...fetchMethods.map(name => `*${name}`)]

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
// Indexed by `Block`.
type BlockSpecs = [promise: BlockSpec, then?: BlockSpec, catch_?: BlockSpec]

// The directive which marks each result block, indexed by `Block`.  The pending block has none.
const blockOps = ['', '*then', '*catch']

const rePromise = prefixRegExp(promiseOps)

// Everything which prints or sends the result.  `|@name` does neither, because it handles messages.
const rePrint = /^(%|\|(?!@))/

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

  // Remove promise initiators.
  getDirectives(elRoot, rePromise).forEach(def => elRoot.removeAttribute(def[DIR_FULL]))
  const blkSpecs: BlockSpecs = [[elRoot, expRoot]]

  // The fetch settings on the element itself are also for its own request.
  const ctxRequest = ctxRoot.scope()
  getDirectives(elRoot, /^\+/).forEach(def => _setting(ctxRequest, elRoot, def))

  // Scanning stops for good at an element which starts its own promise directive.
  let done = false
  // Takes `ptr` as `key`'s block if it has that block's directive (removing the directive), and
  // moves on to the next element when it does or when `forceWalk` is set.
  const scan = (key: Block.Then | Block.Catch, forceWalk?: boolean) => {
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

  if (scan(Block.Then)) {
    scan(Block.Catch)
  } else if (!scan(Block.Catch, true)) {
    scan(Block.Then)
    scan(Block.Catch)
  }

  const anchor = swapForAnchor(elRoot)
  blkSpecs.forEach(spec => spec?.[0].remove())

  if (method && !blkSpecs[Block.Then] && !blkSpecs[Block.Catch]) {
    blkSpecs[Block.Then] = [elRoot, '']
    // A result which is sent to a pipe is printed by the listeners instead.  (The response body can only be read once.)
    if (!getDirectives(elRoot, rePrint).length) {
      elRoot.setAttribute('%%', '')
    }
  }
  const hasSeparatePromiseBlock = elRoot !== blkSpecs[Block.Then]?.[0] && elRoot !== blkSpecs[Block.Catch]?.[0]

  let controller: AbortController | undefined

  // Remove the block on display.
  const clear = () => {
    ctx?.teardown()
    ctx = undefined
  }

  // Replace the block on display with `key`'s block, if there is one.
  const show = (key: Block, value?: unknown) => {
    clear()
    if (blkSpecs[key]) {
      const [el, exp] = blkSpecs[key]
      const data: DataRecord = {}
      if (key !== Block.Promise) {
        data[exp || STORE_DEFAULT_INDEX] = value
      }
      attempt(
        () => ctx = ctxRoot.scope(data).mount(anchor, el),
        op,
      )
    }
  }

  // Each run aborts the previous one.  The abort cancels an in-flight fetch, and a run whose signal
  // was aborted never shows a block, so a slower, older result cannot replace a newer one.
  ctxRoot.onTeardown(() => controller?.abort())

  ctxRoot.effect(async () => {
    controller?.abort()
    const {signal} = controller = new AbortController

    try {
      const source = method && isSimplePath(expRoot) ? expRoot : ctxRequest.eval(expRoot)
      if (source == null) {
        // There is nothing to wait for yet, or not anymore.
        clear()
      } else {
        let promise: Promise<unknown>
        if (method) {
          if (!isString(source)) {
            throw `[${op}] URL is not a string`
          }
          promise = request(ctxRequest.data, method, source, undefined, signal)
        } else {
          promise = Promise.resolve(source)
        }

        if (hasSeparatePromiseBlock && await isPromisePending(promise) && !signal.aborted) {
          show(Block.Promise)
        }

        let key = Block.Then as Block
        const value = await promise.catch(err => {
          key = Block.Catch
          return err
        })
        if (!signal.aborted) {
          // Without a `*catch` block nothing is shown, so report the error instead of hiding it.
          if (key === Block.Catch && !blkSpecs[key]) {
            logError(`[${op}] `, value)
          }
          show(key, value)
        }
      }
    } catch (err) {
      logError(err)
    }
  })

  return ptr
}
