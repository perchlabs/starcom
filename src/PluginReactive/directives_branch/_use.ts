import type {
  BranchDirectiveHandler,
} from '../reference.ts'
import {
  isString,
  isTemplateElement,
  isValidComponentName,
  isValidComponentPath,
  logWarn,
} from '../../common.ts'
import {
  makeElementAs,
} from '../utils.ts'
import { untracked } from '../store.ts'
import { walk } from '../walk.ts'

export const _use: BranchDirectiveHandler = (
  ctx,
  el,
  [exp],
) => {
  const {man} = ctx
  if (!exp) {
    logWarn(`[*use] empty expression`)
    return
  }
  if (!isTemplateElement(el)) {
    logWarn(`[*use] not a template`)
    return
  }

  let as: HTMLElement | undefined

  ctx.effect(() => {
    const value = ctx.eval(exp)
    untracked(() => {
      as?.remove()
      as = undefined

      if (!isString(value)) {
        return
      }

      let tagName: string
      if (isValidComponentName(value)) {
        tagName = value
      } else if (isValidComponentPath(value)) {
        try {
          const {name, path} = man.resolve(value)
          tagName = name
          if (!man.has(tagName)) {
           man.get(path)
          }
        } catch (e) {
          return
        }
      } else {
        return
      }

      as = makeElementAs(el, tagName)
      walk(ctx, as)
      el.before(as)
    })
  })
}
