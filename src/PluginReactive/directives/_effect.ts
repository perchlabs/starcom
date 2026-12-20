import type {
  DirectiveHandler,
} from '../reference.ts'
import { MOD_ONCE } from '../reference.ts'
import { DIR_EXP, DIR_MODS } from '../../reference.ts'
import { isFunction, logWarn } from '../../common.ts'
import { untracked } from '../store.ts'
import { reArrowFunction, simplePathRE } from '../expression.ts'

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

  // Nothing is tracked with `.once`, so it never reruns.
  ctx.effect(mods.has(MOD_ONCE) ? () => untracked(func) : func)
}
