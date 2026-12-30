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
} from '../reference.ts'
import { warnValueIgnored } from '../../directive.ts'
import type { PrintMods } from '../io.ts'
import { printEffect, toText } from '../io.ts'
import type { ModFlag } from '../../reference.ts'
import type { PassiveDirective } from '../directive_handlers.ts'

// Content is appended by default.
type TextMods = PrintMods & {
  replace?: ModFlag
  append?: ModFlag
  prepend?: ModFlag
}

const placements = ['replace', 'append', 'prepend'] as const

// Shared by `%` (text) and `%%` (html).  Whether content is HTML is fixed by the operator, never
// by a modifier.
const textHandler = (isHTML: boolean): PassiveHandler<TextMods> => (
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
    if (placements.some(mod => mods[mod])) {
      logWarn(`'${full}' is ignored on <meta>`)
    }
    el.before(start, end)
  } else {
    // With `.replace` the existing content has already been removed by `clearContent`.
    el[mods.prepend ? 'prepend' : 'append'](start, end)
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
const clearContent: PassiveHandler<TextMods> = (_ctx, el, [, mods]) => {
  if (mods.replace) {
    el.replaceChildren()
  }
}

export const _text = {
  ops: '%',
  prepare: clearContent,
  run: textHandler(false),
} satisfies PassiveDirective<TextMods>
export const _html = {
  ops: '%%',
  prepare: clearContent,
  run: textHandler(true),
} satisfies PassiveDirective<TextMods>
