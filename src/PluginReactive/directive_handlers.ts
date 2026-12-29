import type { DirectiveDef } from '../reference.ts'
import { DIR_FULL, DIR_OP } from '../reference.ts'
import type { Context, DirectiveHandler } from './reference.ts'
import { ObjectKeys, prefixRegExp } from '../common.ts'
import { getDirectives } from '../directive.ts'

export type HandlerMap = Record<string, DirectiveHandler>
// Handlers by the op of their directive, and what finds those directives on an element.
export type HandlerSet = [reFilter: RegExp, handlers: HandlerMap]

export const makeHandlerSet = (handlers: HandlerMap): HandlerSet => [
  prefixRegExp(ObjectKeys(handlers)),
  handlers,
]

export const runDirectives = (ctx: Context, el: Element, dirs: DirectiveDef[], [, handlers]: HandlerSet) =>
  dirs.forEach(dir => {
    // Labels the current lifecycle for effect logging.
    ctx.label = dir[DIR_FULL]
    handlers[dir[DIR_OP]](ctx, el, dir)
  })

// For a branch directive which needs other directives of its element first.  They are removed, so that they do not run
// again when the element is mounted.
export const consumeDirectives = (ctx: Context, el: Element, handlerSet: HandlerSet) => {
  const dirs = getDirectives(el, handlerSet[0])
  dirs.forEach(dir => el.removeAttribute(dir[DIR_FULL]))
  runDirectives(ctx, el, dirs, handlerSet)
}
