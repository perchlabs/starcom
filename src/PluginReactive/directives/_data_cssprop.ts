import type {
  DirectiveHandler,
} from '../reference.ts'
import { DIR_EXP } from '../../reference.ts'
import { _data } from './_data.ts'
import { _cssprop } from './_cssprop.ts'
import { withOps } from '../directive_handlers.ts'

export const _data_cssprop = withOps<DirectiveHandler>('$--', (
  ctx,
  el,
  dir,
) => {
  _data(ctx, el, dir)
  _cssprop(ctx, el, dir.with(DIR_EXP, '') as typeof dir)
})
