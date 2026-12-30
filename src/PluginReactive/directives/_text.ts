import type {
  PassiveHandler,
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
import { warnValueIgnored } from '../../directive.ts'
import { printEffect, toText } from '../print.ts'
import type { PassiveDirective } from '../directive_handlers.ts'

const placements = [TEXT_MOD_REPLACE, TEXT_MOD_APPEND, TEXT_MOD_PREPEND]

// Shared by `%` (text) and `%%` (html).  Whether content is HTML is fixed by the operator, never
// by a modifier.
const textHandler = (isHTML: boolean): PassiveHandler => (
  ctx,
  el,
  dir,
) => {
  const [exp, mods, full, camel] = dir
  const expOrName = camel ?? exp
  // If a name was specified then ignore the expression value.
  if (camel) {
    warnValueIgnored(dir)
  }

  const start = new Text
  const end = new Text
  // A `<meta>` prints in its own place, as it has no content to place anything in.
  if (isMetaElement(el)) {
    if (placements.some(mod => mod in mods)) {
      logWarn(`'${full}' is ignored on <meta>`)
    }
    el.before(start, end)
  } else {
    // With `.replace` the existing content has already been removed by `clearContent`.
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

// Remove the content of an element which prints with `.replace`.  This must run before the children
// are walked.  Otherwise their directives would be left running without their elements.
const clearContent: PassiveHandler = (_ctx, el, [, mods]) => {
  if (TEXT_MOD_REPLACE in mods) {
    el.replaceChildren()
  }
}

export const _text = {
  ops: '%',
  prepare: clearContent,
  run: textHandler(false),
} satisfies PassiveDirective
export const _html = {
  ops: '%%',
  prepare: clearContent,
  run: textHandler(true),
} satisfies PassiveDirective
