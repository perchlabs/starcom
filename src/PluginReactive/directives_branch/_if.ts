import type {
  Context,
  BranchDirectiveHandler,
  NextElement,
} from '../reference.ts'
import { nextWalkable, swapForAnchor } from '../utils.ts'
import { pullAttr } from '../../common.ts'
import { withOps } from '../directive_handlers.ts'

type Branch = [
  el: Element,
  exp: string | null
]

export const _if = withOps<BranchDirectiveHandler>('*if', (
  ctxOuter,
  el,
  [exp],
) => {
  const branches: Branch[] = [[el, exp]]

  // locate else branch
  let elseEl: NextElement
  let elseExp: string | null
  while (elseEl = nextWalkable(el)) {
    elseExp = null
    if (
      pullAttr(elseEl, '*else') === '' ||
      (elseExp = pullAttr(elseEl, '*else-if'))
    ) {
      elseEl.remove()
      branches.push([elseEl, elseExp])
    } else {
      break
    }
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
})
