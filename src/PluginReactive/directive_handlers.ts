import type { DirectiveDef } from '../reference.ts'
import { DIR_FULL, DIR_OP } from '../reference.ts'
import type { Context, DirectiveHandler } from './reference.ts'
import { prefixRegExp } from '../common.ts'
import { getDirectives } from '../directive.ts'

type Ops = string | string[]
// A handler with the ops of its directives, such as `*if`.  `prepare` runs before the content of the element is walked.
export type WithOps<Handler> = Handler & {ops: Ops, prepare?: DirectiveHandler}

export const withOps = <Handler extends object>(
  ops: Ops,
  handler: Handler,
  prepare?: DirectiveHandler,
): WithOps<Handler> => Object.assign(handler, {ops, prepare})

export type HandlerMap<Handler = DirectiveHandler> = Record<string, WithOps<Handler>>

// The handlers by each of their ops, in the same order.
export const byOp = <Handler = DirectiveHandler>(handlers: WithOps<Handler>[]): HandlerMap<Handler> =>
  Object.fromEntries(handlers.flatMap(handler => [handler.ops].flat().map(op => [op, handler])))

// Run the handler which `pick` gives for the op of each directive, if any.
export const runDirectives = (
  ctx: Context,
  el: Element,
  dirs: DirectiveDef[],
  pick: (op: string) => DirectiveHandler | undefined,
) => dirs.forEach(dir => {
  const handler = pick(dir[DIR_OP])
  if (handler) {
    // Labels the current lifecycle for effect logging.
    ctx.label = dir[DIR_FULL]
    handler(ctx, el, dir)
  }
})

// For a branch directive which needs the directives of another handler first.  They are removed, so that they do not run
// again when the element is mounted.
export const consumeDirectives = (ctx: Context, el: Element, handler: WithOps<DirectiveHandler>) => {
  const dirs = getDirectives(el, prefixRegExp([handler.ops].flat()))
  dirs.forEach(dir => el.removeAttribute(dir[DIR_FULL]))
  runDirectives(ctx, el, dirs, () => handler)
}
