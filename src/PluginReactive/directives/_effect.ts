import type {
  DirectiveHandler,
} from '../reference.ts'
import { MOD_ONCE } from '../reference.ts'
import { DIR_EXP, DIR_MODS } from '../../reference.ts'
import { isFunction, logWarn } from '../../common.ts'
import { simplePathRE } from '../expression.ts'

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
    // TODO: 
    // value()
  } else {
    ctx.effect(func)
  }
}
