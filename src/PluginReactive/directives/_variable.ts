import { warnValueIgnored } from '../../directive.ts'
import { DEFAULT_KEY } from '../reference.ts'
import type { VarMods } from '../variable.ts'
import { addVar, makeVar } from '../variable.ts'
import type { PassiveDirective } from '../directive_handlers.ts'

// `$name` declares a variable.  Without a name it sets the default store value, which `%` prints.
export const _variable = {
  ops: '$',
  prepare: (ctx, _el, dir) => {
    const [exp, mods, , camel] = dir
    if (mods.pipe) {
      warnValueIgnored(dir)
    }
    const name = camel ?? DEFAULT_KEY
    addVar(ctx, name, makeVar(ctx, name, () => ctx.eval(exp), mods))
  },
} satisfies PassiveDirective<VarMods>
