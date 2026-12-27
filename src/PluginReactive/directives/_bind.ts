import type {
  DirectiveHandler,
  PropertyElement,
} from '../reference.ts'
import { trigger, untracked } from '../store.ts'
import { isField, readField } from '../field.ts'
import { withParam } from '../params.ts'
import { componentName, logWarn } from '../../common.ts'
import { _attribute } from './_attribute.ts'

// `?@name` binds in both directions.  It passes a value as `?name` does, and sets the variable when the user
// changes the form field, or when the component changes its parameter.
export const _bind: DirectiveHandler = (ctx, el, def) => {
  _attribute(ctx, el, def)

  const [exp, camel, , , name, full] = def
  const path = exp || camel!
  const assign = ctx.eval(`$value => { ${path} = $value }`) as undefined | ((value: unknown) => void)

  const set = (value: unknown) => {
    // Without a change there is nothing to do, and two components would keep on updating each other.
    if (assign && !Object.is(value, ctx.eval(path))) {
      assign(value)
      // Setting a property of an object, such as `user.name`, is not noticed by itself.
      if (/\W/.test(path)) {
        trigger(() => ctx.eval(path))
      }
    }
  }

  if (name && isField(el, name)) {
    el.addEventListener('input', () => set(readField(el, name)))
  } else {
    withParam(el, name ?? '', param => {
      if (param) {
        // The property can only be followed once the browser has made the element a component.
        customElements.whenDefined(componentName(el)).then(() => ctx.effect(() => {
          const value = (el as PropertyElement)[param[0]]
          untracked(() => set(value))
        }, full))
      } else {
        logWarn(`[${full}] not a form field or a parameter`)
      }
    })
  }
}
