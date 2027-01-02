import { warnValueIgnored } from '../../directive.ts'
import { DEFAULT_KEY } from '../reference.ts'
import type { VarMods } from '../variable.ts'
import { addVar } from '../variable.ts'
import type { PassiveDirective } from '../directive_handlers.ts'

// `$name` declares a variable.  Without a name it sets the default store value, which `%` prints.
export const _variable = {
  ops: '$',
  prepare: (ctx, _el, dir) => {
    const [exp, mods, , camel] = dir
    if (mods.pipe) {
      warnValueIgnored(dir)
    }
    const getDefault = () => ctx.eval(exp)
    addVar(ctx, camel ?? DEFAULT_KEY, getDefault(), mods, getDefault)
  },
} satisfies PassiveDirective<VarMods>
