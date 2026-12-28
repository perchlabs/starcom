import type {
  BranchDirectiveHandler,
  Context,
} from '../reference.ts'
import {
  attributeEntries,
  cloneTemplateContent,
  createComponent,
  isString,
  isTemplateElement,
  isValidComponentName,
  logWarn,
  reComponentPath,
} from '../../common.ts'
import { walk } from '../walk.ts'

// Load the component of a name or a path, and give its name once the browser knows it.  Gives nothing when the
// value is neither, or when a path fails, which the component manager logs.
const load = async ({man, host}: Context, value: unknown): Promise<string | undefined> => {
  if (isString(value)) {
    if (isValidComponentName(value)) {
      const name = value.toLowerCase()
      man.load(name)
      // It may also be defined later, or be an element which is not from Starcom.
      await customElements.whenDefined(name)
      return name
    }
    if (reComponentPath.test(value)) {
      // Relative to the file of the component which has the `*use`, as for a `<source>`.
      return (await man.get(value, undefined, host))?.name
    }
  }
}

export const _use: BranchDirectiveHandler = (
  ctx,
  el,
  [exp],
) => {
  if (!exp) {
    logWarn(`[*use] empty expression`)
    return
  }
  if (!isTemplateElement(el)) {
    logWarn(`[*use] not a template`)
    return
  }

  let current: Element | undefined
  // The directives of the current element, which end when it is replaced.
  let currentCtx: Context | undefined
  let lastRun: object | undefined

  ctx.effect(async () => {
    const run = lastRun = {}
    const name = await load(ctx, ctx.eval(exp))

    // While it was loading the value may have changed, or the block of the template may have been removed.
    if (run === lastRun) {
      currentCtx?.teardown()
      current?.remove()
      current = currentCtx = undefined

      if (name) {
        const next = current = createComponent(name)
        attributeEntries(el).forEach(e => next.setAttribute(...e))
        next.append(cloneTemplateContent(el))
        currentCtx = ctx.scope()
        walk(currentCtx, next)
        el.before(next)
      }
    }
  })
  ctx.onTeardown(() => lastRun = undefined)
}
