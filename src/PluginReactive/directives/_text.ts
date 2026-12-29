import type {
  DirectiveHandler,
} from '../reference.ts'
import {
  isMetaElement,
  createTemplate,
  removeBetween,
  logWarn,
} from '../../common.ts'
import {
  DEFAULT_KEY,
  TEXT_MOD_APPEND,
  TEXT_MOD_PREPEND,
  TEXT_MOD_REPLACE,
} from '../reference.ts'
import { printEffect, toText, warnValueIgnored } from '../print.ts'

const placements = [TEXT_MOD_REPLACE, TEXT_MOD_APPEND, TEXT_MOD_PREPEND]

// Shared by `%` (text) and `%%` (html).  Whether content is HTML is fixed by the operator, never
// by a modifier.
const textHandler = (isHTML: boolean): DirectiveHandler => (
  ctx,
  el,
  dir,
) => {
  const [exp, camel, mods, , , full] = dir
  const expOrName = camel ?? exp
  if (camel) {
    warnValueIgnored(dir)
  }

  const start = new Text
  const end = new Text
  // A `<meta>` prints in its own place, as it has no content to place anything in.
  if (isMetaElement(el)) {
    if (placements.some(mod => mod in mods)) {
      logWarn(`Placement of '${full}' is ignored on <meta>`)
    }
    el.before(start, end)
  } else {
    // With `.replace` the existing content has already been removed by `_clearContent`.
    el[TEXT_MOD_PREPEND in mods ? 'prepend' : 'append'](start, end)
  }

  printEffect(ctx.content ?? ctx, expOrName || DEFAULT_KEY, mods, value => {
    const text = toText(value)
    if (isHTML) {
      removeBetween(start, end)
      end.before(createTemplate(text).content)
    } else {
      start.nodeValue = text
    }
  })
}

export const _text = textHandler(false)
export const _html = textHandler(true)

// Remove the content of an element which prints with `.replace`.  This must run before the children
// are walked.  Otherwise their directives would be left running without their elements.
export const _clearContent: DirectiveHandler = (_ctx, el, [, , mods]) => {
  if (TEXT_MOD_REPLACE in mods) {
    el.replaceChildren()
  }
}
