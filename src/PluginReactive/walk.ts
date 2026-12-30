import type { DirectiveDef } from '../reference.ts'
import { DIR_FULL, DIR_OP } from '../reference.ts'
import type {
  Context,
  ContextableNode,
  NextElement,
} from './reference.ts'
import { isMetaElement, ObjectKeys } from '../common.ts'
import { getDirectives, reDirective, warnInvalid } from '../directive.ts'
import type { BranchDirective, PassiveDirective } from './directive_handlers.ts'
import { byOp, runDirective } from './directive_handlers.ts'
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
import { _variable } from './directives/_variable.ts'
import { _cssprop } from './directives/_cssprop.ts'
import { _variable_cssprop } from './directives/_variable_cssprop.ts'
import { _effect } from './directives/_effect.ts'
import { _setting } from './request.ts'
import { _pipeSend, _pipeEvent, _pipeText, _pipeHtml } from './directives/_pipe.ts'

// When an element has several of these, the first one here is used, so the order matters.
const branchHandlers = byOp<BranchDirective>([_if, _each, _use, _promise])
const branchOps = ObjectKeys(branchHandlers)

// When each one runs is up to its `prepare` and `run`.
const handlers = byOp<PassiveDirective>([
  _variable, _variable_cssprop, _setting,
  _effect, _event, _attribute, _bind, _cssprop, _text, _html, _pipeSend, _pipeEvent, _pipeText, _pipeHtml,
])

export const walk = (ctx: Context, el: Element): NextElement => {
  const dirs = getDirectives(el, reDirective)
  const branchDir = firstBranchDir(dirs)
  if (branchDir) {
    return runDirective(ctx, el, branchDir, branchHandlers[branchDir[DIR_OP]].run, true)
  }

  const isContainer = !isMetaElement(el)
  if (isContainer && dirs.length) {
    ctx = ctx.scope()
  }

  // This also sets up the data, so that the children can use it.
  dirs.forEach(dir => runDirective(ctx, el, dir, handlers[dir[DIR_OP]]?.prepare))
  if (isContainer) {
    walkChildren(ctx.content ?? ctx, el)
  }
  dirs.forEach(dir => runDirective(ctx, el, dir, handlers[dir[DIR_OP]]?.run))

  // A misspelled op, or one without its opener, such as a `*else`, `*else-if`, `*then` and `*catch`.
  dirs.forEach(({[DIR_OP]: op, [DIR_FULL]: full}) =>
    op in handlers || warnInvalid(full))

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
