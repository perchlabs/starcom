import type {
  Context,
  NextElement,
} from '../reference.ts'
import {
  DEFAULT_KEY,
} from '../reference.ts'
import { DIR_EXP, DIR_KEBAB, DIR_MODS, DIR_OP, DIR_FULL } from '../../reference.ts'
import { _setting, fetchMethods, request } from '../request.ts'
import type { DataRecord, DirectiveDef, ModFlag } from '../../reference.ts'
import type { BranchDirective } from '../directive_handlers.ts'
import { consumeDirectives, runDirective } from '../directive_handlers.ts'
import { _effect } from '../directives/_effect.ts'
import { listenEvent } from '../directives/_event.ts'
import { _pipeSend } from '../directives/_pipe.ts'
import { _variable } from '../directives/_variable.ts'
import { readContent } from '../io.ts'
import { untracked } from '../../store.ts'
import { nextWalkable, swapForAnchor } from '../utils.ts'
import {
  isMetaElement,
  isString,
  lowerNodeName,
  prefixRegExp,
  removeAttr,
  isPromisePending,
  attempt,
  logError,
  logWarn,
  setAttr,
  writeAttr,
} from '../../common.ts'
import {
  getDirectives,
  isDirectiveUrl,
  parseDirective,
  pullDir,
  reAction,
  reNameExp,
  reVariable,
  warnValueIgnored,
} from '../../directive.ts'

// What `*then` gets for a response, instead of its text.
type PromiseMods = {
  // The data of its JSON.
  json?: ModFlag
  // The response itself.
  response?: ModFlag
}

const OP_AWAIT = '*await'
const SUBMIT = 'submit'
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
  // Shown after the block on display instead of replacing it, for `*catch.keep`.
  isKept?: boolean,
]
// Indexed by `Block`.
type BlockSpecs = [pending: BlockSpec, then?: BlockSpec, catch_?: BlockSpec]

// What finds the directive of each result block, with any modifiers.
const blockFilters = {
  [Block.Then]: /^\*then\b/,
  [Block.Catch]: /^\*catch\b/,
}

const rePromise = prefixRegExp(promiseOps)

// `*@name` waits for an event before the promise directive of its element starts.  Without a name it is invalid.
const reTrigger = /^\*@[a-z]/

// Take the directives which match from an element, so that they do not run when it is mounted.
const pullDirs = (el: Element, reFilter: RegExp) => {
  const dirs = getDirectives(el, reFilter)
  dirs.forEach(dir => removeAttr(el, dir[DIR_FULL]))
  return dirs
}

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
    pullDirs(el, rePromise)
    const triggers = pullDirs(el, reTrigger)
    // A fetch directive is the action of a form, so it sends the form instead of starting at once, and the browser does not.
    const isForm = method && lowerNodeName(el) === 'form'
    const isSubmit = (trigger: DirectiveDef) => trigger[DIR_KEBAB] === SUBMIT
    if (isForm) {
      if (!triggers.some(isSubmit)) {
        triggers.push(parseDirective(`*@${SUBMIT}`, '')!)
      }
      triggers.filter(isSubmit).forEach(trigger => trigger[DIR_MODS].prevent = [])
    }
    const isTrigger = !!triggers.length
    const blocks: BlockSpecs = [[el, exp]]

    // The fetch settings on the element are for its own request, and for the content of every block.  The default store
    // value is the result, so it is empty in a block without one, instead of the value from around it.
    const ctxOuter = ctxParent.scope({[DEFAULT_KEY]: undefined})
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
            const name = blockDir[DIR_EXP]
            if (!reNameExp.test(name)) {
              logWarn(`[${blockDir[DIR_FULL]}] not a name: ${name}`)
            }
            block = blocks[key] = [nextEl, name, !!blockDir[DIR_MODS].keep]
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

    // Without a `*then` the element of a fetch or a trigger gets the result itself, as its default store value.
    if (method || isTrigger) {
      blocks[Block.Then] ??= [el, '']
    }
    const hasSeparatePendingBlock = !isTrigger && el !== blocks[Block.Then]?.[0] && el !== blocks[Block.Catch]?.[0]

    let controller: AbortController | undefined

    // An error which is shown after the block on display.
    let ctxKept: Context | undefined

    // Remove the block on display.
    const clear = () => {
      ctx?.teardown()
      ctx = undefined
    }

    // Replace the block on display with `key`'s block, if there is one.
    const show = (key: Block, value?: unknown) => {
      const [blockEl, name, isKept] = blocks[key] ?? []
      if (!isKept) {
        clear()
      }
      if (blockEl) {
        const data: DataRecord = {}
        if (key !== Block.Pending) {
          data[name || DEFAULT_KEY] = value
        }
        attempt(
          () => {
            const ctxBlock = ctxOuter.scope(data).mount(anchor, blockEl)
            if (isKept) {
              ctxKept = ctxBlock
            } else {
              ctx = ctxBlock
            }
          },
          op,
        )
      }
    }

    // What a trigger does with a result, instead of showing a block.
    let onTriggered: ((value: unknown) => void) | undefined

    // Each run aborts the previous one.  The abort cancels an in-flight fetch, and a run whose signal
    // was aborted never shows a block, so a slower, older result cannot replace a newer one.
    ctxOuter.onTeardown(() => controller?.abort())

    const getSource = () => method && isDirectiveUrl(exp) ? exp : ctxOuter.eval(exp)

    const start = async (form?: Parameters<typeof request>[5]) => {
      controller?.abort()
      ctxKept?.teardown()
      const {signal} = controller = new AbortController

      try {
        const source = getSource()
        if (source == null) {
          // There is nothing to wait for yet, or not anymore.  A trigger stays, so that it can be used later.
          if (!isTrigger) {
            clear()
          }
        } else {
          let promise: Promise<unknown>
          if (method) {
            if (!isString(source)) {
              throw `[${op}] URL is not a string`
            }
            promise = request(ctxOuter.data, method, source, undefined, signal, form)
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
            const isError = key === Block.Catch
            const found = blocks[key]?.[0]
            // A trigger stays when no other element takes its place.
            const blockEl = isTrigger && found === el ? undefined : found
            // Without a `*catch` block nothing is shown, so report the error instead of hiding it.
            if (isError && !blockEl) {
              logError(`[${op}] `, value)
            }
            if (!isError) {
              onTriggered?.(value)
            }
            if (!isTrigger || blockEl) {
              show(key, value)
            }
          }
        }
      } catch (err) {
        logError(err)
      }
    }

    if (isTrigger) {
      // These run for each result.  The other directives run when the trigger is shown.
      const actions = pullDirs(el, reAction)
      const [thenEl, name] = blocks[Block.Then]!
      const key = name || DEFAULT_KEY
      const ctxVars = ctxOuter.scope()
      // The actions can use the variables of the trigger too.
      pullDirs(el, reVariable).forEach(varDir => runDirective(ctxVars, el, varDir, _variable.prepare))

      // The trigger shows before there is a result.
      const ctxTrigger = ctx = ctxVars.scope(thenEl === el ? {[key]: undefined} : {})
      ctxTrigger.mount(anchor, el)
      // A `<meta>` is not in the page, and has the events of its container.
      const target = isMetaElement(el) ? el : ctxTrigger.start.nextElementSibling!

      if (isForm) {
        // HTML only has these two methods.  They are for what reads them, and for `form.submit()`, which has no event.
        setAttr(target, 'method', method === 'GET' ? 'get' : 'post')
        ctxTrigger.effect(() => writeAttr(target, 'action', getSource()))
      }

      let ctxActions: Context | undefined
      onTriggered = value => {
        if (thenEl === el) {
          ctxTrigger.data[key] = value
        }
        // A new scope runs them for every result, also for one which is equal to the last.
        ctxActions?.teardown()
        const ctxNew = ctxActions = ctxVars.scope({[key]: value})
        actions.forEach(action => runDirective(
          ctxNew,
          target,
          action,
          action[DIR_OP] === _effect.ops ? _effect.run : _pipeSend.run,
        ))
      }

      triggers.forEach(trigger => {
        ctxTrigger.label = trigger[DIR_FULL]
        warnValueIgnored(trigger)
        attempt(() => listenEvent(
          ctxTrigger,
          target,
          trigger,
          // Another event, such as the click of a button in a form, does not send the form.
          ({submitter, target: source}) => untracked(() => start(
            isForm ? {target, submitter} : isSubmit(trigger) ? {target: source, submitter} : undefined,
          )),
        ), trigger[DIR_FULL])
      })
    } else {
      ctxOuter.effect(start)
    }

    return nextEl
  },
} satisfies BranchDirective<PromiseMods>
