import type {
  PassiveHandler,
} from '../reference.ts'
import { MOD_ONCE } from '../reference.ts'
import { DIR_EXP, DIR_MODS } from '../../reference.ts'
import { isFunction } from '../../common.ts'
import { untracked } from '../store.ts'
import { toSimpleOrFunctionExp } from '../expression.ts'
import { withOps } from '../directive_handlers.ts'

export const _effect = withOps<PassiveHandler>('()', (
  ctx,
  _el,
  {
    [DIR_EXP]: exp,
    [DIR_MODS]: mods,
  },
) => {
  const func = ctx.eval(toSimpleOrFunctionExp(exp))
  if (!isFunction(func)) {
    throw `not a function: ${exp}`
  }

  // Nothing is tracked with `.once`, so it never reruns.
  ctx.effect(MOD_ONCE in mods ? () => untracked(func) : func)
})
