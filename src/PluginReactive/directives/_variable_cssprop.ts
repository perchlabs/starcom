import { DIR_EXP } from '../../reference.ts'
import type { VarMods } from '../variable.ts'
import { _variable } from './_variable.ts'
import type { CssPropMods } from './_cssprop.ts'
import { _cssprop } from './_cssprop.ts'
import type { PassiveDirective } from '../directive_handlers.ts'

type VarCssPropMods = VarMods & CssPropMods

export const _variable_cssprop = {
  ops: '$--',
  prepare: (ctx, el, dir) => {
    _variable.prepare(ctx, el, dir)
    _cssprop.run(ctx, el, dir.with(DIR_EXP, '') as typeof dir)
  },
} satisfies PassiveDirective<VarCssPropMods>
