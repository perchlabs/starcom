import type {
  DirectiveHandler,
} from '../reference.ts'
import type { DirectiveDef } from '../../reference.ts'
import { DIR_CAMEL, DIR_EXP, DIR_FULL } from '../../reference.ts'
import {
  STORE_DEFAULT_INDEX,
  TEXT_MOD_APPEND,
  TEXT_MOD_PREPEND,
} from '../reference.ts'
import {
  attempt,
  createTemplate,
  isMetaElement,
  logWarn,
  ObjectDefineProperty,
  removeBetween,
} from '../../common.ts'
import { findPipe, pipeAccessor, pipeEffect } from '../pipe.ts'
import { printEffect, toText } from '../print.ts'

const warnValue = (def: DirectiveDef) => {
  if (def[DIR_EXP]) {
    logWarn(`[${def[DIR_FULL]}] value ignored`)
  }
}

// `$|name` declares a pipe as a variable.  The name is the same pipe in every component.
export const _dataPipe: DirectiveHandler = (ctx, _el, def) => {
  const camel = def[DIR_CAMEL]
  warnValue(def)
  if (camel) {
    const accessor = pipeAccessor(camel)
    // This fails when the scope already has a variable of the same name.
    attempt(() => ObjectDefineProperty(ctx.data, camel, {
      get: accessor,
      set: accessor,
      enumerable: true,
    }), def[DIR_FULL])
  }
}

// `|name` sends the value of its expression to a pipe, or the default store value without one.
export const _pipe: DirectiveHandler = (ctx, _el, def) => {
  const [exp, , mods] = def
  const [pipe, limit] = findPipe(ctx, def)
  if (pipe) {
    printEffect(ctx, exp || STORE_DEFAULT_INDEX, mods, value => pipe.send(value, limit))
  }
}

// `%|name` (text) and `%%|name` (html) print the messages of a pipe.  Each one replaces the content, unless
// `.append` or `.prepend` is used.  Directives in the HTML are not processed.
const pipePrintHandler = (isHTML: boolean): DirectiveHandler => (ctx, el, def) => {
  const [, , mods] = def
  const start = new Text
  const end = new Text
  const isMeta = isMetaElement(el)

  warnValue(def)

  // A `<meta>` prints in its own place.
  if (isMeta) {
    el.before(start, end)
  }

  pipeEffect(ctx, def, value => {
    const text = toText(value)
    const content = isHTML ? createTemplate(text).content : text

    // Put the marks around everything in the element, also what was added since the last message.
    if (!isMeta) {
      el.prepend(start)
      el.append(end)
    }
    if (TEXT_MOD_PREPEND in mods) {
      start.after(content)
    } else {
      if (!(TEXT_MOD_APPEND in mods)) {
        // Stop the directives of the content before it is removed.
        ctx.content?.teardown()
        removeBetween(start, end)
      }
      end.before(content)
    }
  })
}

export const _pipeText = pipePrintHandler(false)
export const _pipeHtml = pipePrintHandler(true)

// The content of an element which prints a pipe gets its own context, so that a message can replace it
// without stopping the element.  This must run before the children are walked.
export const _pipeContent: DirectiveHandler = ctx => {
  ctx.content ??= ctx.scope()
}
