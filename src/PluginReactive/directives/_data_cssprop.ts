import { DIR_EXP } from '../../reference.ts'
import { _data } from './_data.ts'
import { _cssprop } from './_cssprop.ts'
import type { PassiveDirective } from '../directive_handlers.ts'

export const _data_cssprop = {
  ops: '$--',
  prepare: (ctx, el, dir) => {
    _data.prepare(ctx, el, dir)
    _cssprop.run(ctx, el, dir.with(DIR_EXP, '') as typeof dir)
  },
} satisfies PassiveDirective
