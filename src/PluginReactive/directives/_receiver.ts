import type {
  DirectiveHandler,
} from '../reference.ts'
import { registryFor } from '../registry.ts'
import type { Receiver } from '../registry.ts'
import { untracked } from '../store.ts'
import { logWarn } from '../../common.ts'

// Receiver directives `#name` (local) and `##name` (global).
//
// The name becomes the element id and the registry name.  This must be called on the walked element
// (after branch directives) so that clones made by `*if`, `*each`, etc. are the elements registered.
export const _receiver: DirectiveHandler = (
  ctx,
  el,
  [
    exp,
    ,
    ,
    op,
    kebab,
    full,
  ],
) => {
  if (!kebab) {
    logWarn(`[${full}] no name`)
    return
  }
  if (exp) {
    logWarn(`[${full}] value ignored`)
  }
  if (el.id && el.id !== kebab) {
    logWarn(`[${full}] replaces id '${el.id}'`)
  }
  el.id = kebab

  // The content gets its own context, so that a pipe can replace it without stopping the receiver.
  ctx.content = ctx.scope()

  // The same receiver is registered each time, so that a pipe knows what it already has.
  const receiver: Receiver = [el, ctx.content]
  ctx.effect(() => untracked(() => registryFor(ctx, op).register(kebab, receiver)))
}
