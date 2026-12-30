import { isFunction } from '../../common.ts'
import { untracked } from '../../store.ts'
import { toSimpleOrFunctionExp } from '../expression.ts'
import type { ModFlag } from '../../reference.ts'
import type { PassiveDirective } from '../directive_handlers.ts'

type EffectMods = {
  once?: ModFlag
}

export const _effect = {
  ops: '()',
  run: (ctx, _el, [exp, mods]) => {
    const func = ctx.eval(toSimpleOrFunctionExp(exp))
    if (!isFunction(func)) {
      throw `not a function: ${exp}`
    }

    // Nothing is tracked with `.once`, so it never reruns.
    ctx.effect(mods.once ? () => untracked(func) : func)
  },
} satisfies PassiveDirective<EffectMods>
