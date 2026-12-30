import { MOD_ONCE } from '../reference.ts'
import { isFunction } from '../../common.ts'
import { untracked } from '../store.ts'
import { toSimpleOrFunctionExp } from '../expression.ts'
import type { PassiveDirective } from '../directive_handlers.ts'

export const _effect = {
  ops: '()',
  run: (ctx, _el, [exp, mods]) => {
    const func = ctx.eval(toSimpleOrFunctionExp(exp))
    if (!isFunction(func)) {
      throw `not a function: ${exp}`
    }

    // Nothing is tracked with `.once`, so it never reruns.
    ctx.effect(MOD_ONCE in mods ? () => untracked(func) : func)
  },
} satisfies PassiveDirective
