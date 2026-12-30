import type { AnyMods, DirectiveDef } from '../reference.ts'
import { DIR_FULL } from '../reference.ts'
import type { BranchHandler, Context, NextElement, PassiveHandler } from './reference.ts'
import { attempt, prefixRegExp, removeAttr } from '../common.ts'
import { getDirectives } from '../directive.ts'

type Ops = string | string[]

// A directive with its ops, such as `%`.  `prepare` runs before the content of the element is walked, so that the
// content can use what it sets up.  `run` comes after that.
export interface PassiveDirective<Mods extends AnyMods = AnyMods> {
  ops: Ops
  prepare?: PassiveHandler<Mods>
  run?: PassiveHandler<Mods>
}

// A directive which decides what its element shows, such as `*if`.  It walks the content itself, so it has no `prepare`.
export interface BranchDirective<Mods extends AnyMods = AnyMods> {
  ops: Ops
  run: BranchHandler<Mods>
}

// The directives by each of their ops.  One with several ops, such as `_promise`, has an entry for each.
// The order is kept, because it decides which branch directive of an element is used.
export const byOp = <T extends PassiveDirective | BranchDirective>(directives: T[]): Record<string, T> =>
  Object.fromEntries(directives.flatMap(directive => [directive.ops].flat().map(op => [op, directive])))

// Run one step of a directive, if it has that step.  An error is logged, and does not stop the other directives.
// Returns the next element from a branch directive, or nothing after an error, so that the walk goes on as usual.
export const runDirective = (
  ctx: Context,
  el: Element,
  dir: DirectiveDef,
  handler: PassiveHandler | BranchHandler | undefined,
  // Remove the attribute first, so that the directive does not run again when its element is mounted.
  isRemoved?: boolean,
): NextElement => {
  const full = dir[DIR_FULL]
  if (isRemoved) {
    removeAttr(el, full)
  }
  if (handler) {
    // Labels the current lifecycle for effect logging.
    ctx.label = full
    return attempt(() => handler(ctx, el, dir), full) as NextElement
  }
}

// For a branch directive which needs the directives of another handler first.
export const consumeDirectives = (ctx: Context, el: Element, directive: PassiveDirective) =>
  getDirectives(el, prefixRegExp([directive.ops].flat())).
  forEach(dir => runDirective(ctx, el, dir, directive.prepare, true))
