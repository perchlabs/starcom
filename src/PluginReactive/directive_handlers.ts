import type { DirectiveDef } from '../reference.ts'
import { DIR_FULL, DIR_OP } from '../reference.ts'
import type { BranchHandler, Context, PassiveHandler } from './reference.ts'
import { attempt, prefixRegExp, removeAttr } from '../common.ts'
import { getDirectives } from '../directive.ts'

type Ops = string | string[]

// A directive with its ops, such as `%`.  `prepare` runs before the content of the element is walked, so that the
// content can use what it sets up.  `run` comes after that.
export interface PassiveDirective {
  ops: Ops
  prepare?: PassiveHandler
  run?: PassiveHandler
}

// A directive which decides what its element shows, such as `*if`.  It walks the content itself, so it has no `prepare`.
export interface BranchDirective {
  ops: Ops
  run: BranchHandler
}

// The directives by each of their ops.  One with several ops, such as `_promise`, has an entry for each.
// The order is kept, because it decides which branch directive of an element is used.
export const byOp = <T extends PassiveDirective | BranchDirective>(directives: T[]): Record<string, T> =>
  Object.fromEntries(directives.flatMap(directive => [directive.ops].flat().map(op => [op, directive])))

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
export const consumeDirectives = (ctx: Context, el: Element, directive: PassiveDirective) => {
  const dirs = getDirectives(el, prefixRegExp([directive.ops].flat()))
  dirs.forEach(dir => removeAttr(el, dir[DIR_FULL]))
  runDirectives(ctx, el, dirs, () => directive.prepare)
}
