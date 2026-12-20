import type {
  BranchDirectiveHandler,
} from '../reference.ts'
import {
  isString,
  isTemplateElement,
  isValidComponentName,
  logWarn,
  reComponentPath,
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

  let current: HTMLElement | undefined

  ctx.effect(() => {
    const value = ctx.eval(exp)
    untracked(() => {
      current?.remove()
      current = undefined

      if (!isString(value)) {
        return
      }

      let tagName: string
      if (isValidComponentName(value)) {
        tagName = value
      } else if (reComponentPath.test(value)) {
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

      current = makeElementAs(el, tagName)
      walk(ctx, current)
      el.before(current)
    })
  })
}
