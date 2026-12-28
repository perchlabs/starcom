import type {
  DirectiveHandler,
} from '../reference.ts'
import {
  isObject,
  ObjectEntriesEach,
  logWarn,
  toMs,
} from '../../common.ts'
import {
  STORE_MOD_CACHE,
  STORE_MOD_SAVE,
  STORE_MOD_VAR,
  storeMods,
} from '../reference.ts'

export const _data: DirectiveHandler = (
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
    const v = ctx.eval(exp)
    if (camel) {
      store([camel, v], limit)
    } else if (isObject(v)) {
      ObjectEntriesEach(v, entry => store(entry, limit))
    } else {
      throw ''
    }
  } catch (e) {
    logWarn(`[$${camel}]`, e)
  }
}
