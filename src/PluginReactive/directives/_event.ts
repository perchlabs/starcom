import type {
  DirectiveHandler,
} from '../reference.ts'
import { MOD_ONCE } from '../reference.ts'
import { isFunction } from '../../common.ts'
import { reArrowFunction, simplePathRE } from '../expression.ts'

type handlerFunc = ($event: Event) => any

export const _event: DirectiveHandler = (
  ctx,
  el,
  [
    exp,
    camel,
    mods,
  ],
) => {
  if (!camel) {
    return
  }

  let handler: handlerFunc | undefined
  if (simplePathRE.test(exp)) {
    const value = ctx.eval(exp)
    if (isFunction(value)) {
      handler = value
    }
  } else {
    // The braces let every statement run, such as `a++; b++`.
    handler = ctx.eval(reArrowFunction.test(exp) ? exp : `$event => { ${exp} }`) as handlerFunc
  }

  if (handler) {
    el.addEventListener(camel, handler, {once: mods.has(MOD_ONCE)})
    ctx.onTeardown(() => el.removeEventListener(camel, handler))
  }
}
