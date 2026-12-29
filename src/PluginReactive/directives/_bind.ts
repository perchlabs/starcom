import type {
  DirectiveHandler,
  PropertyElement,
} from '../reference.ts'
import { trigger, untracked } from '../store.ts'
import { isField, readField } from '../field.ts'
import { withProp } from '../props.ts'
import { markupName, logWarn } from '../../common.ts'
import { _attribute } from './_attribute.ts'
import { withOps } from '../directive_handlers.ts'

// `?@name` binds in both directions.  It passes a value as `?name` does, and sets the variable when the user
// changes the form field, or when the component changes its prop.
export const _bind = withOps<DirectiveHandler>('?@', (ctx, el, dir) => {
  _attribute(ctx, el, dir)

  const [exp, camel, , , name, full] = dir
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
    withProp(el, name ?? '', prop => {
      if (prop) {
        // The property can only be followed once the browser has made the element a component.
        customElements.whenDefined(markupName(el)).then(() => ctx.effect(() => {
          const value = (el as PropertyElement)[prop[0]]
          untracked(() => set(value))
        }, full))
      } else {
        logWarn(`[${full}] not a form field or a prop`)
      }
    })
  }
})
