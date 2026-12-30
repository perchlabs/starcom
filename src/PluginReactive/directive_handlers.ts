import type { DirectiveDef } from '../reference.ts'
import { DIR_FULL, DIR_OP } from '../reference.ts'
import type { BranchHandler, Context, PassiveHandler } from './reference.ts'
import { attempt, prefixRegExp, removeAttr } from '../common.ts'
import { getDirectives } from '../directive.ts'

type DirectiveHandler = PassiveHandler | BranchHandler
type Ops = string | string[]

// A handler with the ops of its directives, such as `*if`.  `prepare` runs before the content of the element is walked.
export type WithOps<T extends DirectiveHandler> = T & {ops: Ops, prepare?: PassiveHandler}

export const withOps = <T extends DirectiveHandler>(
  ops: Ops,
  handler: T,
  prepare?: PassiveHandler,
): WithOps<T> => Object.assign(handler, {ops, prepare})

export type HandlerMap<T extends DirectiveHandler> = Record<string, WithOps<T>>

// The handlers by each of their ops.  A handler with several ops, such as `_promise`, has an entry for each.
// The order is kept, because it decides which branch directive of an element is used.
export const byOp = <T extends DirectiveHandler = PassiveHandler>(handlers: WithOps<T>[]): HandlerMap<T> =>
  Object.fromEntries(handlers.flatMap(handler => [handler.ops].flat().map(op => [op, handler])))

// Run the handler which `pick` gives for the op of each directive, if any.
export const runDirectives = (
  ctx: Context,
  el: Element,
  dirs: DirectiveDef[],
  pick: (op: string) => PassiveHandler | undefined,
) => dirs.forEach(dir => {
  const handler = pick(dir[DIR_OP])
  if (handler) {
    // Labels the current lifecycle for effect logging.
    ctx.label = dir[DIR_FULL]
    // An error in one directive is logged, and does not stop the others.
    attempt(() => handler(ctx, el, dir), dir[DIR_FULL])
  }
})

// For a branch directive which needs the directives of another handler first.  They are removed, so that they do not run
// again when the element is mounted.
export const consumeDirectives = (ctx: Context, el: Element, handler: WithOps<PassiveHandler>) => {
  const dirs = getDirectives(el, prefixRegExp([handler.ops].flat()))
  dirs.forEach(dir => removeAttr(el, dir[DIR_FULL]))
  runDirectives(ctx, el, dirs, () => handler)
}
