import { man } from '../../component_manager.ts'
import type {
  Context,
} from '../reference.ts'
import type { ComponentIdentity } from '../../reference.ts'
import {
  attempt,
  attributeEntries,
  cloneTemplateContent,
  createComponent,
  isTemplateElement,
  setAttr,
} from '../../common.ts'
import { walk } from '../walk.ts'
import type { BranchDirective } from '../directive_handlers.ts'

// Load the component of a name or a URL, and give its name once the browser knows it.  Gives nothing for an empty
// value, or for one which cannot be resolved, which is logged.
const load = async ({host}: Context, ref: string): Promise<string | undefined> => {
  const ident = ref && attempt(() => man.resolve(ref, host), '*use') as ComponentIdentity | undefined
  if (ident) {
    const {name} = ident
    // An element which is not from Starcom has no file.
    if (!man.has(name)) {
      man.get(ref, host)
    }
    // It may also be defined later.
    await customElements.whenDefined(name)
    return name
  }
}

export const _use = {
  ops: '*use',
  run: (ctx, el, [exp]) => {
    if (!exp) {
      throw 'empty expression'
    }
    if (!isTemplateElement(el)) {
      throw 'not a template'
    }

    let current: Element | undefined
    // The directives of the current element, which end when it is replaced.
    let currentCtx: Context | undefined
    let latestRun: object | undefined

    ctx.effect(async () => {
      const run = latestRun = {}
      const name = await load(ctx, ctx.eval(exp) as string)

      // While it was loading the value may have changed, or the block of the template may have been removed.
      if (run === latestRun) {
        currentCtx?.teardown()
        current?.remove()
        current = currentCtx = undefined

        if (name) {
          const next = current = createComponent(name)
          attributeEntries(el).forEach(e => setAttr(next, ...e))
          next.append(cloneTemplateContent(el))
          currentCtx = ctx.scope()
          walk(currentCtx, next)
          el.before(next)
        }
      }
    })
    ctx.onTeardown(() => latestRun = undefined)
  },
} satisfies BranchDirective
