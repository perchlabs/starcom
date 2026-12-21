import type {
  DirectiveHandler,
} from '../reference.ts'
import {
  isObject,
  ObjectEntriesEach,
  logWarn,
} from '../../common.ts'
import {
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
  ],
) => {
  const store = ctx[storeMods.find(mod => mod in mods) ?? STORE_MOD_VAR]

  try {
    const v = ctx.eval(exp)
    if (camel) {
      store([camel, v])
    } else if (isObject(v)) {
      ObjectEntriesEach(v, store)
    } else {
      throw ''
    }
  } catch (e) {
    logWarn(`[$${camel}]`, e)
  }
}
