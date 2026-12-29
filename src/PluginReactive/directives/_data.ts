import type {
  DirectiveHandler,
} from '../reference.ts'
import {
  logWarn,
  toMs,
} from '../../common.ts'
import {
  DEFAULT_KEY,
  STORE_MOD_CACHE,
  STORE_MOD_SAVE,
  STORE_MOD_VAR,
  storeMods,
} from '../reference.ts'
import { withOps } from '../directive_handlers.ts'

// `$name` declares a variable.  Without a name it sets the default store value, which `%` prints.
export const _data = withOps<DirectiveHandler>('$', (
  ctx,
  _el,
  [
    exp,
    camel,
    mods,
    ,
    ,
    full,
  ],
) => {
  const store = ctx[storeMods.find(mod => mod in mods) ?? STORE_MOD_VAR]
  const time = mods[STORE_MOD_SAVE] ?? mods[STORE_MOD_CACHE]
  const limit = time ? toMs(time, full) : undefined

  try {
    store([camel ?? DEFAULT_KEY, ctx.eval(exp)], limit)
  } catch (e) {
    logWarn(`[${full}]`, e)
  }
})
