import type { DirectiveDef } from '../../reference.ts'
import { DIR_EXP, DIR_OP } from '../../reference.ts'
import type {
  Context,
  NextElement,
} from '../reference.ts'
import { nextWalkable, swapForAnchor } from '../utils.ts'
import { pullDir, warnValueIgnored } from '../../directive.ts'
import type { BranchDirective } from '../directive_handlers.ts'

type Branch = [
  el: Element,
  exp: string
]

// `*else` or `*else-if`, with any modifiers.
const reElse = /^\*else(-if)?(\.|$)/

export const _if = {
  ops: '*if',
  run: (ctxOuter, el, [exp]) => {
    const branches: Branch[] = [[el, exp]]

    // locate else branch
    let elseEl: NextElement
    let elseDir: DirectiveDef | undefined
    while ((elseEl = nextWalkable(el)) && (elseDir = pullDir(elseEl, reElse))) {
      elseEl.remove()
      // Only `*else-if` has a condition.
      let elseExp = ''
      if (elseDir[DIR_OP] === '*else') {
        warnValueIgnored(elseDir)
      } else {
        elseExp = elseDir[DIR_EXP]
      }
      branches.push([elseEl, elseExp])
    }

    const next = nextWalkable(el)
    const anchor = swapForAnchor(el)

    let ctx: Context | undefined
    let activeBranchIndex: number = -1

    ctxOuter.effect(() => {
      // -1 when no branch matches.
      const i = branches.findIndex(([, exp]) => !exp || ctxOuter.eval(exp))
      if (i !== activeBranchIndex) {
        ctx?.teardown()
        ctx = branches[i] && ctxOuter.scope().mount(anchor, branches[i][0])
        activeBranchIndex = i
      }
    })

    return next
  },
} satisfies BranchDirective
