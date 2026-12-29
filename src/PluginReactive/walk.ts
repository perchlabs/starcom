import type { DirectiveDef } from '../reference.ts'
import { DIR_FULL, DIR_OP } from '../reference.ts'
import type {
  Context,
  ContextableNode,
  BranchDirectiveHandler,
  NextElement,
} from './reference.ts'
import { isMetaElement, logWarn, ObjectKeys } from '../common.ts'
import { getDirectives } from '../directive.ts'
import type { HandlerMap, HandlerSet } from './directive_handlers.ts'
import { makeHandlerSet, runDirectives } from './directive_handlers.ts'
import { nextWalkable } from './utils.ts'
// Branch Directives
import { _if } from './directives_branch/_if.ts'
import { _each } from './directives_branch/_each.ts'
import { _promise, promiseOps } from './directives_branch/_promise.ts'
import { _use } from './directives_branch/_use.ts'
// Normal Directives
import { _text, _html, _clearContent } from './directives/_text.ts'
import { _event, OP_EVENT_PIPE } from './directives/_event.ts'
import { _attribute } from './directives/_attribute.ts'
import { _bind } from './directives/_bind.ts'
import { _data } from './directives/_data.ts'
import { _cssprop } from './directives/_cssprop.ts'
import { _data_cssprop } from './directives/_data_cssprop.ts'
import { _effect } from './directives/_effect.ts'
import { _contentContext } from './directives/_contentContext.ts'
import { _setting } from './request.ts'
import { _dataPipe, _pipe, _pipeText, _pipeHtml } from './directives/_pipe.ts'

// What runs before and after the children are walked.
const enum Step {
  Pre,
  Post,
}
// Indexed by `Step`.
type WalkHandlerSets = [pre: HandlerSet, post: HandlerSet]

export const walk = (ctx: Context, el: Element): NextElement => {
  const dirs = getDirectives(el, reBranch)
  const dir = firstBranchDir(dirs)
  if (dir) {
    el.removeAttribute(dir[DIR_FULL])
    ctx.label = dir[DIR_FULL]
    return branchHandlers[dir[DIR_OP]](ctx, el, dir)
  }

  // A misspelled name, or one without its opener, such as a `*then` which no promise directive took.
  dirs.forEach(dir => logWarn(`[${dir[DIR_FULL]}] directive ignored`))

  const isContainer = !isMetaElement(el)
  const handlerSets = isContainer ? containerWalk : metaWalk
  const dirLists = handlerSets.map(([reFilter]) => getDirectives(el, reFilter))

  if (isContainer && dirLists.flat().length) {
    ctx = ctx.scope()
  }

  // Both lists were read first, so that no handler can change what is found.
  const run = (step: Step) => runDirectives(ctx, el, dirLists[step], handlerSets[step])
  run(Step.Pre)
  if (isContainer) {
    walkChildren(ctx.content ?? ctx, el)
  }
  run(Step.Post)

  if (!isContainer) {
    const next = nextWalkable(el)
    el.remove()
    return next
  }
}

export const walkChildren = (ctx: Context, node: ContextableNode) => {
  let child: NextElement = node.firstElementChild
  while (child) {
    child = walk(ctx, child) ?? nextWalkable(child)
  }
}

const reBranch = /^\*/

// When an element has several of these, the first one here is used, so the order matters.
const branchHandlers: Record<string, BranchDirectiveHandler> = {
  '*if': _if,
  '*each': _each,
  '*use': _use,
  ...Object.fromEntries(promiseOps.map(op => [op, _promise])),
}
const branchOps = ObjectKeys(branchHandlers)

// Nothing is compared for an element with only one.
const firstBranchDir = (dirs: DirectiveDef[]): DirectiveDef | undefined =>
  dirs.
  filter(dir => dir[DIR_OP] in branchHandlers).
  sort((a, b) => branchOps.indexOf(a[DIR_OP]) - branchOps.indexOf(b[DIR_OP]))[0]

export const hasBranchDir = (el: Element) => !!firstBranchDir(getDirectives(el, reBranch))

// Directives which work the same on a `<meta>` as on any other element.
const sharedPreHandlers: HandlerMap = {
  $: _data,
  '$--': _data_cssprop,
  '$|': _dataPipe,
  '+': _setting,
}
const postWalk = makeHandlerSet({
  '()': _effect,
  '@': _event,
  '?': _attribute,
  '?@': _bind,
  '--': _cssprop,
  '%': _text,
  '%%': _html,
  '|': _pipe,
  '|%': _pipeText,
  '|%%': _pipeHtml,
  [OP_EVENT_PIPE]: _event,
})

const containerWalk: WalkHandlerSets = [
  makeHandlerSet({
    ...sharedPreHandlers,
    '%': _clearContent,
    '%%': _clearContent,
    '|%': _contentContext,
    '|%%': _contentContext,
  }),
  postWalk,
]

// A `<meta>` has no children, but its data is still set up first.
const metaWalk: WalkHandlerSets = [
  makeHandlerSet(sharedPreHandlers),
  postWalk,
]
