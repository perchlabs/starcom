import type {
  DirectiveDef,
} from '../reference.ts'
import { DIR_FULL, DIR_OP } from '../reference.ts'
import type {
  Context,
  ContextableNode,
  BranchDirectiveHandler,
  DirectiveHandler,
  WalkableReturn,
} from './reference.ts'
import {
  isMetaElement,
  ObjectFromEntries,
  ObjectKeys,
} from '../common.ts'
import {
  getDirectives,
  pullDir,
} from '../directive.ts'
import {
  nextWalkable,
} from './utils.ts'

import { _if } from './directives_branch/_if.ts'
import { _each } from './directives_branch/_each.ts'
import {
  _promise,
  promiseOps,
} from './directives_branch/_promise.ts'
import { _use } from './directives_branch/_use.ts'

import { _text, _html, _clearOnReplace } from './directives/_text.ts'
import { _event, OP_EVENT_PIPE } from './directives/_event.ts'
import { _attribute } from './directives/_attribute.ts'

import { _data } from './directives/_data.ts'
import { _cssprop } from './directives/_cssprop.ts'
import { _data_cssprop } from './directives/_data_cssprop.ts'
import { _effect } from './directives/_effect.ts'
import { _ignored } from './directives/_ignored.ts'
import { _dataPipe, _pipe, _pipeText, _pipeHtml, _pipeContent } from './directives/_pipe.ts'

type HandlerMap = Record<string, DirectiveHandler>
type WalkDefinition = [RegExp, HandlerMap]
// What runs before and after the children are walked.
type WalkDefinitions = [pre: WalkDefinition, post: WalkDefinition]

export const walk = (ctx: Context, el: Element): WalkableReturn => {
  let def: DirectiveDef | undefined

  const isContainer = !isMetaElement(el)
  if (isContainer) {
    for (const [key, handler] of branchDirs) {
      if (def = pullDir(el, key)) {
        ctx.label = def[DIR_FULL]
        return handler(ctx, el, def)
      }
    }
  }

  const walkDefList = isContainer ? containerWalk : voidWalk
  const defLists = walkDefList.map(([reFilter]) => getDirectives(el, reFilter))

  if (isContainer && defLists.flat().length) {
    ctx = ctx.scope()
  }

  // At this point nothing has been changed yet.
  const run = (step: number) => defLists[step].forEach(def => {
    // Labels the current lifecycle for effect logging.
    ctx.label = def[DIR_FULL]
    // Branch directives are literal names, but the filter only checks how a name starts.
    // So on a `<meta>` it also finds names such as `*iffy`, which is no directive and has no handler.
    walkDefList[step][1][def[DIR_OP]]?.(ctx, el, def)
  })
  run(0)
  if (isContainer) {
    walkChildren(ctx.content ?? ctx, el)
  }
  run(1)

  if (!isContainer) {
    const next = nextWalkable(el)
    el.remove()
    return next
  }
}

export const walkChildren = (ctx: Context, node: ContextableNode) => {
  let child: WalkableReturn = node.firstElementChild
  while (child) {
    child = walk(ctx, child) ?? nextWalkable(child)
  }
}

const makeWalkDefinition = (map: HandlerMap): WalkDefinition => [
  new RegExp(`^(${ObjectKeys(map).map(RegExp.escape).join('|')})`),
  map,
]

// These directives must match exact string
const branchDirs: [string, BranchDirectiveHandler][] = [
  ['*if', _if],
  ['*each', _each],
  ['*use', _use],

  ...promiseOps.map((op): [string, BranchDirectiveHandler] => [op, _promise]),
]

export const hasBranchDir = (el: Element) => branchDirs.some(([key]) => el.hasAttribute(key))

// Directives which work the same on a `<meta>` as on any other element.
const sharedPostWalk: HandlerMap = {
  '()': _effect,
  '--': _cssprop,
  '%': _text,
  '%%': _html,
  '|': _pipe,
  '%|': _pipeText,
  '%%|': _pipeHtml,
  [OP_EVENT_PIPE]: _event,
}

const containerWalk: WalkDefinitions = [
  makeWalkDefinition({
    $: _data,
    '$--': _data_cssprop,
    '$|': _dataPipe,

    '%': _clearOnReplace,
    '%%': _clearOnReplace,
    '%|': _pipeContent,
    '%%|': _pipeContent,
  }),
  makeWalkDefinition({
    ...sharedPostWalk,
    '?': _attribute,
    '@': _event,
  }),
]

// A `<meta>` has no children, but its data is still set up first.
const voidWalk: WalkDefinitions = [
  makeWalkDefinition({
    $: _data,
    '$--': _data_cssprop,
    '$|': _dataPipe,
  }),
  makeWalkDefinition({
    ...sharedPostWalk,
    '?': _ignored,
    '@': _ignored,
    ...ObjectFromEntries(branchDirs.map(([op]) => [op, _ignored])),
  }),
]
