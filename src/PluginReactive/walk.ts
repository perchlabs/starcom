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
import { _event } from './directives/_event.ts'
import { _attribute } from './directives/_attribute.ts'

import { _data } from './directives/_data.ts'
import { _cssprop } from './directives/_cssprop.ts'
import { _data_cssprop } from './directives/_data_cssprop.ts'
import { _effect } from './directives/_effect.ts'
import { _ignored } from './directives/_ignored.ts'
import { _receiver } from './directives/_receiver.ts'
import { _pipe, OP_PIPE_TEXT, OP_PIPE_HTML } from './directives/_pipe.ts'

type HandlerMap = Record<string, DirectiveHandler>
type WalkDefinition = [RegExp, HandlerMap]

type RunDefinition = [DirectiveDef, DirectiveHandler]

export const walk = (ctx: Context, el: Element): WalkableReturn => {
  let def: DirectiveDef | undefined

  let walkDefList: [WalkDefinition, WalkDefinition]

  const isContainer = !isMetaElement(el)
  if (isContainer) {
    for (const [key, handler] of branchDirs) {
      if (def = pullDir(el, key)) {
        ctx.label = def[DIR_FULL]
        return handler(ctx, el, def)
      }
    }
    walkDefList = [containerPreWalk, containerPostWalk]
  } else {
    walkDefList = [voidPreWalk, voidPostWalk]
  }

  const [runPre, runPost] = walkDefList.map(
    ([reFilter, map]: WalkDefinition) =>
    getDirectives(el, reFilter).
    map(def => map[def[DIR_OP]] ? [def, map[def[DIR_OP]]] as RunDefinition : null).
    filter(v => !!v)
  )

  if (isContainer && (runPre.length || runPost.length)) {
    ctx = ctx.scope(el)
  }

  // At this point nothing has been changed yet.
  const run = (runDefs: RunDefinition[]) => runDefs.forEach(([def, handler]) => {
    // Labels the current lifecycle for effect logging.
    ctx.label = def[DIR_FULL]
    handler(ctx, el, def)
  })
  run(runPre)
  if (isContainer) {
    walkChildren(ctx.content ?? ctx, el)
  }
  run(runPost)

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
  new RegExp(`^(${ObjectKeys(map).map(k => RegExp.escape(k)).join('|')})`),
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

const containerPreWalk = makeWalkDefinition({
  $: _data,
  '$--': _data_cssprop,

  '#': _receiver,
  '##': _receiver,

  '%%': _clearOnReplace,
  '!!': _clearOnReplace,
})

// Directives which work the same on a `<meta>` as on any other element.
const sharedPostWalk: HandlerMap = {
  '()': _effect,
  '--': _cssprop,
  '%%': _text,
  '!!': _html,
  [OP_PIPE_TEXT]: _pipe,
  [OP_PIPE_HTML]: _pipe,
}

const containerPostWalk = makeWalkDefinition({
  ...sharedPostWalk,
  '?': _attribute,
  '@': _event,
})

const voidPreWalk = makeWalkDefinition({
  $: _data,
  '$--': _data_cssprop,
})

const voidPostWalk = makeWalkDefinition({
  ...sharedPostWalk,

  '#': _ignored,
  '##': _ignored,
  '?': _ignored,
  '@': _ignored,
  ...ObjectFromEntries(branchDirs.map(([op]) => [op, _ignored])),
})
