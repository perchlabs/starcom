import type {
  Context,
  BranchDirectiveHandler,
  WalkableReturn,
} from '../reference.ts'
import { nextWalkable, swapForAnchor } from '../utils.ts'
import { pullAttr } from '../../common.ts'

type Branch = [
  el: Element,
  exp: string | null
]

export const _if: BranchDirectiveHandler = (
  ctxRoot,
  el,
  [exp],
) => {
  const branches: Branch[] = [[el, exp]]

  // locate else branch
  let elseEl: WalkableReturn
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

  const removeActiveContext = () => {
    ctx?.teardown()
    ctx = undefined
  }

  ctxRoot.effect(() => {
    for (let i = 0; i < branches.length; i++) {
      const [el, exp] = branches[i]
      if (!exp || ctxRoot.eval(exp)) {
        if (i !== activeBranchIndex) {
          removeActiveContext()
          ctx = ctxRoot.scope(el).mount(anchor)
          activeBranchIndex = i
        }
        return
      }
    }
    // no matched branch.
    activeBranchIndex = -1
    removeActiveContext()
  })

  return next
}
