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
  STORE_DEFAULT_INDEX,
  TEXT_MOD_PREPEND,
  TEXT_MOD_REPLACE,
} from '../reference.ts'
import { printEffect } from '../print.ts'
import { hasPlacement } from '../placement.ts'

// Shared by `%%` (text) and `!!` (html).  Whether content is HTML is fixed by the operator, never
// by a modifier.
const textHandler = (isHTML: boolean): DirectiveHandler => (
  ctx,
  elRoot,
  [exp, camel, mods, , , full],
) => {
  const exprReal = camel ?? exp

  const start = new Text
  const end = new Text
  // A `<meta>` prints in its own place, as it has no content to place anything in.
  if (isMetaElement(elRoot)) {
    if (hasPlacement(mods)) {
      logWarn(`Placement of '${full}' is ignored on <meta>`)
    }
    elRoot.before(start, end)
  } else {
    // With `.replace` the existing content has already been removed by `_clearOnReplace`.
    elRoot[TEXT_MOD_PREPEND in mods ? 'prepend' : 'append'](start, end)
  }

  printEffect(ctx.content ?? ctx, exprReal || STORE_DEFAULT_INDEX, mods, text => {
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
export const _clearOnReplace: DirectiveHandler = (_ctx, el, [, , mods]) => {
  if (TEXT_MOD_REPLACE in mods) {
    el.replaceChildren()
  }
}
