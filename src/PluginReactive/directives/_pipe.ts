import type {
  DirectiveHandler,
} from '../reference.ts'
import {
  STORE_DEFAULT_INDEX,
  TEXT_MOD_APPEND,
  TEXT_MOD_PREPEND,
} from '../reference.ts'
import {
  createDocumentFragment,
  PromiseResolve,
  logWarn,
} from '../../common.ts'
import { KEBAB } from '../../directive.ts'
import { registryFor } from '../registry.ts'

export const OP_PIPE_TEXT = '|%%'
export const OP_PIPE_HTML = '|!!'

// A pipe target is a receiver name: `#name` (local) or `##name` (global).
const reTarget = new RegExp(`^(?<op>##?)(?<name>${KEBAB})$`)

// Pipe directives `|%%name="#target"` (text) and `|!!name="##target"` (html).
//
// Sends the value of `name` (or the default store value when unnamed) to a receiver declared with
// `#target` (local) or `##target` (global).  Receiver content is replaced unless the `.append` or
// `.prepend` modifier is used.  Piped HTML is inserted as-is; its directives are not processed.
export const _pipe: DirectiveHandler = (
  ctx,
  _el,
  [exp, camel, mods, op, , full],
) => {
  const {op: targetOp, name} = exp.match(reTarget)?.groups ?? {}
  if (!name) {
    logWarn(`Pipe '${full}' target '${exp}' must be '#name' or '##name'`)
    return
  }
  const registry = registryFor(ctx, targetOp)

  const isHTML = op === OP_PIPE_HTML
  const method: 'append' | 'prepend' | 'replaceChildren' =
    mods.has(TEXT_MOD_APPEND) ? 'append' :
    mods.has(TEXT_MOD_PREPEND) ? 'prepend' :
    'replaceChildren'

  // The latest value is kept so that a receiver which registers later (or replaces the previous one)
  // still receives it.  Each value is delivered at most once per receiver so that `.append` and
  // `.prepend` do not repeat content.
  let latest: string | undefined
  let version = 0
  const delivered = new WeakMap<Element, number>()

  const deliver = (receiver: Element | undefined) => {
    if (receiver && latest !== undefined && delivered.get(receiver) !== version) {
      delivered.set(receiver, version)
      receiver[method](isHTML ? createDocumentFragment(latest) : latest)
    }
  }

  // Each evaluation takes a ticket.  A result is only delivered if no newer evaluation has started
  // while it was awaiting, and teardown makes any pending result stale.
  let latestRun = 0
  ctx.onTeardown(() => latestRun++)

  // Value side.  The receiver is read after an `await`, so the read is not tracked here.
  ctx.effect(async () => {
    const run = ++latestRun
    const valResolved = await PromiseResolve(ctx.eval(camel ?? STORE_DEFAULT_INDEX))
    if (run === latestRun) {
      const val = valResolved instanceof Response ? await valResolved.text() : valResolved
      if (run === latestRun) {
        latest = String(val ?? '')
        version++
        deliver(registry.get(name))
      }
    }
  })

  // Receiver side.  Tracked, so it reruns when a receiver registers or is replaced.
  ctx.effect(() => deliver(registry.get(name)))
}
