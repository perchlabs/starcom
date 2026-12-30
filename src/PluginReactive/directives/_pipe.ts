import type {
  PassiveHandler,
} from '../reference.ts'
import { DIR_CAMEL } from '../../reference.ts'
import {
  DEFAULT_KEY,
} from '../reference.ts'
import {
  createTemplate,
  isArray,
  isFunction,
  isMetaElement,
  logWarn,
  ObjectDefineProperty,
  removeBetween,
} from '../../common.ts'
import { toSimpleOrFunctionExp } from '../expression.ts'
import { trigger } from '../store.ts'
import type { TimingMods } from '../timing.ts'
import { withTiming } from '../timing.ts'
import type { PipeMods } from '../pipe.ts'
import { findPipe, pipeAccessor, pipeEffect } from '../pipe.ts'
import { INVALID, warnValueIgnored } from '../../directive.ts'
import type { PrintMods } from '../io.ts'
import { printEffect, toText } from '../io.ts'
import type { ModFlag } from '../../reference.ts'
import type { PassiveDirective } from '../directive_handlers.ts'

type PipeSendMods = PipeMods & PrintMods

type PipeEventMods = PipeMods & TimingMods

// A message replaces the content by default.
type PipePrintMods = PipeMods & {
  append?: ModFlag
  prepend?: ModFlag
}

// `$|name` declares a pipe as a variable.  The name is the same pipe in every component.
export const _pipeData = {
  ops: '$|',
  prepare: (ctx, _el, dir) => {
    const camel = dir[DIR_CAMEL]
    warnValueIgnored(dir)
    if (!camel) {
      throw INVALID
    }
    const accessor = pipeAccessor(camel)
    // This fails when the scope already has a variable of the same name.
    ObjectDefineProperty(ctx.data, camel, {
      get: accessor,
      set: accessor,
      enumerable: true,
    })
  },
} satisfies PassiveDirective

// `|name` sends the value of its expression to a pipe, or the default store value without one.
export const _pipeSend = {
  ops: '|',
  run: (ctx, _el, dir) => {
    const [exp, mods] = dir
    const [pipe, limit] = findPipe(ctx, dir)
    printEffect(ctx, exp || DEFAULT_KEY, mods, value => pipe.send(value, limit))
  },
} satisfies PassiveDirective<PipeSendMods>

// `|@name` handles the messages of a pipe.
export const _pipeEvent = {
  ops: '|@',
  run: (ctx, el, dir) => {
    const [exp, mods, full, camel] = dir
    if (!camel) {
      throw INVALID
    }
    const evalExp = () => ctx.eval(toSimpleOrFunctionExp(exp, '$msg'))
    const value = evalExp()

    // Anything except a function is a path to an array, which each message is added to.  It is read again each time,
    // because the variable can be replaced.
    const handler = isFunction(value) ? value.bind(el) : (msg: unknown) => {
      const list = evalExp()
      if (isArray(list)) {
        list.push(msg)
        trigger(evalExp)
      } else {
        logWarn(`[${full}] not an array`)
      }
    }
    pipeEffect(ctx, dir, withTiming(ctx, handler, mods, full))
  },
} satisfies PassiveDirective<PipeEventMods>

// `|%name` (text) and `|%%name` (html) print the messages of a pipe.  Each one replaces the content, unless
// `.append` or `.prepend` is used.  Directives in the HTML are not processed.
const pipePrintHandler = (isHTML: boolean): PassiveHandler<PipePrintMods> => (ctx, el, dir) => {
  const [, mods] = dir
  const start = new Text
  const end = new Text
  const isMeta = isMetaElement(el)

  warnValueIgnored(dir)

  // A `<meta>` prints in its own place.
  if (isMeta) {
    el.before(start, end)
  }

  pipeEffect(ctx, dir, value => {
    const text = toText(value)
    const content = isHTML ? createTemplate(text).content : text

    // Put the marks around everything in the element, also what was added since the last message.
    if (!isMeta) {
      el.prepend(start)
      el.append(end)
    }
    if (mods.prepend) {
      start.after(content)
    } else {
      if (!mods.append) {
        // Stop the directives of the content before it is removed.
        ctx.content?.teardown()
        removeBetween(start, end)
      }
      end.before(content)
    }
  })
}

// Gives the content of an element its own context, because a message can replace the content while the element stays.
// Tearing down `ctx.content` then stops the directives of the content, but not those of the element.  This must run
// before the children are walked.
const contentContext: PassiveHandler = (ctx, el) => {
  // A `<meta>` has no content, and `ctx` is the context around it.
  if (!isMetaElement(el)) {
    ctx.content ??= ctx.scope()
  }
}

export const _pipeText = {
  ops: '|%',
  prepare: contentContext,
  run: pipePrintHandler(false),
} satisfies PassiveDirective<PipePrintMods>
export const _pipeHtml = {
  ops: '|%%',
  prepare: contentContext,
  run: pipePrintHandler(true),
} satisfies PassiveDirective<PipePrintMods>
