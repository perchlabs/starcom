import type {
  DirectiveHandler,
} from '../reference.ts'

// Gives the content of an element its own context, for a directive which replaces the content while the
// element stays.  Tearing down `ctx.content` then stops the directives of the content, but not those of the
// element.  This must run before the children are walked.
export const _contentContext: DirectiveHandler = ctx => {
  ctx.content ??= ctx.scope()
}
