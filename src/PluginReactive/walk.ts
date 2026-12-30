import type { DirectiveDef } from '../reference.ts'
import { DIR_FULL, DIR_OP } from '../reference.ts'
import type {
  Context,
  ContextableNode,
  BranchHandler,
  NextElement,
} from './reference.ts'
import { attempt, isMetaElement, ObjectKeys, removeAttr } from '../common.ts'
import { getDirectives, reDirective, warnInvalid } from '../directive.ts'
import { byOp, runDirectives } from './directive_handlers.ts'
import { nextWalkable } from './utils.ts'
// Branch Directives
import { _if } from './directives_branch/_if.ts'
import { _each } from './directives_branch/_each.ts'
import { _promise } from './directives_branch/_promise.ts'
import { _use } from './directives_branch/_use.ts'
// Normal Directives
import { _text, _html } from './directives/_text.ts'
import { _event } from './directives/_event.ts'
import { _attribute } from './directives/_attribute.ts'
import { _bind } from './directives/_bind.ts'
import { _data } from './directives/_data.ts'
import { _cssprop } from './directives/_cssprop.ts'
import { _data_cssprop } from './directives/_data_cssprop.ts'
import { _effect } from './directives/_effect.ts'
import { _setting } from './request.ts'
import { _dataPipe, _pipe, _pipeText, _pipeHtml } from './directives/_pipe.ts'

// When an element has several of these, the first one here is used, so the order matters.
const branchHandlers = byOp<BranchHandler>([_if, _each, _use, _promise])
const branchOps = ObjectKeys(branchHandlers)

// These run before the children are walked, so that the children can use what they set up.
const dataHandlers = byOp([_data, _data_cssprop, _dataPipe, _setting])

// These run after the children are walked.
const handlers = byOp([
  _effect, _event, _attribute, _bind, _cssprop, _text, _html, _pipe, _pipeText, _pipeHtml,
])

export const walk = (ctx: Context, el: Element): NextElement => {
  const dirs = getDirectives(el, reDirective)
  const branchDir = firstBranchDir(dirs)
  if (branchDir) {
    removeAttr(el, branchDir[DIR_FULL])
    ctx.label = branchDir[DIR_FULL]
    // After an error the element stays as it is, and the walk goes on with the next one.
    return attempt(() => branchHandlers[branchDir[DIR_OP]](ctx, el, branchDir), branchDir[DIR_FULL]) as NextElement
  }

  const isContainer = !isMetaElement(el)
  if (isContainer && dirs.length) {
    ctx = ctx.scope()
  }

  // A `<meta>` has no content to prepare.
  runDirectives(ctx, el, dirs, op => dataHandlers[op] ?? (isContainer ? handlers[op]?.prepare : undefined))
  if (isContainer) {
    walkChildren(ctx.content ?? ctx, el)
  }
  runDirectives(ctx, el, dirs, op => handlers[op])

  // A misspelled op, or one without its opener, such as a `*else`, `*else-if`, `*then` and `*catch`.
  dirs.forEach(({[DIR_OP]: op, [DIR_FULL]: full}) =>
    op in dataHandlers || op in handlers || warnInvalid(full))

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

// The ops are tried in their order, so the first match is used.
const firstBranchDir = (dirs: DirectiveDef[]): DirectiveDef | undefined =>
  branchOps.
  map(op => dirs.find(dir => dir[DIR_OP] === op)).
  find(dir => dir)

export const hasBranchDir = (el: Element) => !!firstBranchDir(getDirectives(el, /^\*/))
