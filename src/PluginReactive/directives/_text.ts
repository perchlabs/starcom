import type {
  DirectiveHandler,
} from '../reference.ts'
import {
  isMetaElement,
  createDocumentFragment,
  PromiseResolve,
  deleteRange,
  logWarn,
} from '../../common.ts'
import {
  STORE_DEFAULT_INDEX,
  MOD_ONCE,
  TEXT_MOD_PREPEND,
  TEXT_MOD_REPLACE,
} from '../reference.ts'
import { hasPlacement } from '../placement.ts'

// Shared by `%%` (text) and `!!` (html).  Whether content is HTML is fixed by the operator, never
// by a modifier.
const textHandler = (isHTML: boolean): DirectiveHandler => (
  ctx,
  elRoot,
  [exp, camel, mods, , , full],
) => {
  const exprReal = camel ?? exp

  const [start, end] = [new Text, new Text]
  // A `<meta>` prints in its own place, as it has no content to place anything in.
  if (isMetaElement(elRoot)) {
    if (hasPlacement(mods)) {
      logWarn(`Placement of '${full}' is ignored on <meta>`)
    }
    elRoot.before(start, end)
  } else {
    // With `.replace` the existing content has already been removed by `_clearOnReplace`.
    elRoot[mods.has(TEXT_MOD_PREPEND) ? 'prepend' : 'append'](start, end)
  }

  // Each evaluation takes a ticket.  A result is only written if no newer evaluation has started
  // while it was awaiting, and teardown makes any pending result stale.
  let latestRun = 0
  ctx.onTeardown(() => latestRun++)

  // Outside an effect nothing is tracked, so the value is only printed once.
  const schedule: (fn: () => Promise<void>) => void = mods.has(MOD_ONCE) ? setTimeout : ctx.effect
  schedule(async () => {
    const run = ++latestRun
    const valResolved = await PromiseResolve(ctx.eval(exprReal || STORE_DEFAULT_INDEX))
    if (run === latestRun) {
      const val = valResolved instanceof Response ? await valResolved.text() : valResolved
      if (run === latestRun) {
        const text = String(val ?? '')
        if (isHTML) {
          deleteRange(start, end, false)
          end.before(createDocumentFragment(text))
        } else {
          start.nodeValue = text
        }
      }
    }
  })
}

export const _text = textHandler(false)
export const _html = textHandler(true)

// Remove the content of an element which prints with `.replace`.  This must run before the children
// are walked.  Otherwise their directives would be left running without their elements.
export const _clearOnReplace: DirectiveHandler = (_ctx, el, [, , mods]) => {
  if (mods.has(TEXT_MOD_REPLACE)) {
    el.replaceChildren()
  }
}
