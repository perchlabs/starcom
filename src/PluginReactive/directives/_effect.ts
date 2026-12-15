import type {
  DirectiveHandler,
} from '../reference.ts'
import { MOD_ONCE } from '../reference.ts'
import { DIR_EXP, DIR_MODS } from '../../reference.ts'
import { isFunction, logWarn } from '../../common.ts'
import { simplePathRE } from '../expression.ts'

// FIXME: This does not match async arrows.  `()="async () => { ... }"` is wrapped in another function
// below, so the async function is created but never called.  Naming a function, `()="fn"`, avoids this.
const reArrowFunction = /^\(\s*\)\s*=>/

export const _effect: DirectiveHandler = (
  ctx,
  _el,
  {
    [DIR_EXP]: exp,
    [DIR_MODS]: mods,
  },
) => {
  const value = simplePathRE.test(exp) || reArrowFunction.test(exp)
    ? exp
    : `() => { ${exp} }`
  const func = ctx.eval(value)

  if (!isFunction(func)) {
    logWarn(`(): cannot create function from '${value}'`)
    return
  }

  if (mods.has(MOD_ONCE)) {
    // Outside an effect nothing is tracked, so this never reruns.
    ctx.schedule(() => {
      const cleanup = func()
      if (isFunction(cleanup)) {
        ctx.onTeardown(cleanup)
      }
    })
  } else {
    ctx.effect(func)
  }
}
