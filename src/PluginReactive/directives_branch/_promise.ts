import type {
  Context,
  NextElement,
} from '../reference.ts'
import {
  DEFAULT_KEY,
} from '../reference.ts'
import { DIR_EXP, DIR_OP, DIR_FULL } from '../../reference.ts'
import { _setting, fetchMethods, request } from '../request.ts'
import type { DataRecord, ModFlag } from '../../reference.ts'
import type { BranchDirective } from '../directive_handlers.ts'
import { consumeDirectives } from '../directive_handlers.ts'
import { readContent } from '../io.ts'
import { nextWalkable, swapForAnchor } from '../utils.ts'
import {
  isString,
  prefixRegExp,
  removeAttr,
  setAttr,
  isPromisePending,
  attempt,
  logError,
} from '../../common.ts'
import {
  getDirectives,
  isDirectiveUrl,
  pullDir,
} from '../../directive.ts'

// What `*then` gets for a response, instead of its text.
type PromiseMods = {
  // The data of its JSON.
  json?: ModFlag
  // The response itself.
  response?: ModFlag
}

const OP_AWAIT = '*await'
const promiseOps = [OP_AWAIT, ...fetchMethods.map(name => `*${name}`)]

// The blocks of a promise directive: the pending block, and the `*then` and `*catch` result blocks.
const enum Block {
  Pending,
  Then,
  Catch,
}

// A block element and the name its value is bound to (empty for the default store value).
type BlockSpec = [
  el: Element,
  exp: string,
]
// Indexed by `Block`.
type BlockSpecs = [pending: BlockSpec, then?: BlockSpec, catch_?: BlockSpec]

// What finds the directive of each result block, with any modifiers.
const blockFilters = {
  [Block.Then]: /^\*then\b/,
  [Block.Catch]: /^\*catch\b/,
}

const rePromise = prefixRegExp(promiseOps)

// Everything which prints or sends the result.  `|@name` does neither, because it handles messages.
const rePrint = /^(%|\|(?!@))/

export const _promise = {
  ops: promiseOps,
  run: (ctxParent, el, dir) => {
    const [exp, mods] = dir
    const op = dir[DIR_OP]

    if (!exp) {
      throw 'empty expression'
    }
    let ctx: Context | undefined
    let nextEl: NextElement = el

    // Every op other than `*await` is a fetch, named after its HTTP method (`*get` is GET).
    const method = op !== OP_AWAIT && op.slice(1).toUpperCase()

    // Remove promise initiators.
    getDirectives(el, rePromise).forEach(promiseDir => removeAttr(el, promiseDir[DIR_FULL]))
    const blocks: BlockSpecs = [[el, exp]]

    // The fetch settings on the element are for its own request, and for the content of every block.
    const ctxOuter = ctxParent.scope()
    consumeDirectives(ctxOuter, el, _setting)
    ctxOuter.label = dir[DIR_FULL]

    // Scanning stops for good at an element which starts its own promise directive.
    let done = false
    // Takes `nextEl` as `key`'s block if it has that block's directive (removing the directive), and
    // moves on to the next element when it does or when `alwaysAdvance` is set.
    const scan = (key: Block.Then | Block.Catch, alwaysAdvance?: boolean) => {
      let block: BlockSpec | undefined
      if (nextEl && !done) {
        if (getDirectives(nextEl, rePromise).length) {
          done = true
        } else {
          const blockDir = pullDir(nextEl, blockFilters[key])
          if (blockDir) {
            block = blocks[key] = [nextEl, blockDir[DIR_EXP]]
          }
          if (block || alwaysAdvance) {
            nextEl = nextWalkable(nextEl)
          }
        }
      }
      return block
    }

    if (scan(Block.Then)) {
      scan(Block.Catch)
    } else if (!scan(Block.Catch, true)) {
      scan(Block.Then)
      scan(Block.Catch)
    }

    const anchor = swapForAnchor(el)
    blocks.forEach(spec => spec?.[0].remove())

    if (method && !blocks[Block.Then] && !blocks[Block.Catch]) {
      blocks[Block.Then] = [el, '']
      // A result which is sent to a pipe is printed by the listeners instead.  (The response body can only be read once.)
      if (!getDirectives(el, rePrint).length) {
        setAttr(el, '%%', '')
      }
    }
    const hasSeparatePendingBlock = el !== blocks[Block.Then]?.[0] && el !== blocks[Block.Catch]?.[0]

    let controller: AbortController | undefined

    // Remove the block on display.
    const clear = () => {
      ctx?.teardown()
      ctx = undefined
    }

    // Replace the block on display with `key`'s block, if there is one.
    const show = (key: Block, value?: unknown) => {
      clear()
      if (blocks[key]) {
        const [blockEl, name] = blocks[key]
        const data: DataRecord = {}
        if (key !== Block.Pending) {
          data[name || DEFAULT_KEY] = value
        }
        attempt(
          () => ctx = ctxOuter.scope(data).mount(anchor, blockEl),
          op,
        )
      }
    }

    // Each run aborts the previous one.  The abort cancels an in-flight fetch, and a run whose signal
    // was aborted never shows a block, so a slower, older result cannot replace a newer one.
    ctxOuter.onTeardown(() => controller?.abort())

    ctxOuter.effect(async () => {
      controller?.abort()
      const {signal} = controller = new AbortController

      try {
        const source = method && isDirectiveUrl(exp) ? exp : ctxOuter.eval(exp)
        if (source == null) {
          // There is nothing to wait for yet, or not anymore.
          clear()
        } else {
          let promise: Promise<unknown>
          if (method) {
            if (!isString(source)) {
              throw `[${op}] URL is not a string`
            }
            promise = request(ctxOuter.data, method, source, undefined, signal)
          } else {
            promise = Promise.resolve(source)
          }

          if (hasSeparatePendingBlock && await isPromisePending(promise) && !signal.aborted) {
            show(Block.Pending)
          }

          let key = Block.Then as Block
          // The content is read here, so that an error in it goes to `*catch`.
          const value = await promise.
            then(result => mods.response ? result : readContent(result, !!mods.json)).
            catch(err => {
              key = Block.Catch
              return err
            })
          if (!signal.aborted) {
            // Without a `*catch` block nothing is shown, so report the error instead of hiding it.
            if (key === Block.Catch && !blocks[key]) {
              logError(`[${op}] `, value)
            }
            show(key, value)
          }
        }
      } catch (err) {
        logError(err)
      }
    })

    return nextEl
  },
} satisfies BranchDirective<PromiseMods>
