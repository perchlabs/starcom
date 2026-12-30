import type {
  Context,
  PropDef,
  PropertyElement,
} from '../reference.ts'
import { setBeforeConnect } from '../utils.ts'
import { isField, writeField } from '../field.ts'
import { withProp } from '../props.ts'
import { writeAttr } from '../../common.ts'
import { bindClass, bindStyle } from './_classStyle.ts'
import { INVALID } from '../../directive.ts'
import type { PassiveDirective } from '../directive_handlers.ts'

// `?name` passes a value to its element: to a form field, to a prop of a component, or to an attribute.
export const _attribute = {
  ops: '?',
  run: (ctx, el, [exp, , full, camel, name]) => {
    if (!name) {
      throw INVALID
    }
    if (name === 'class') {
      bindClass(ctx, el, exp)
    } else if (name === 'style') {
      bindStyle(ctx, el as Element & ElementCSSInlineStyle, exp)
    } else {
      const read = () => ctx.eval(exp || camel)

      if (isField(el, name)) {
        bindField(ctx, el, name, read)
      } else {
        withProp(el, name, prop => ctx.effect(
          () => prop ? writeProp(el, prop, read()) : writeAttribute(el, name, read()),
          full,
        ))
      }
    }
  },
} satisfies PassiveDirective

const bindField = (ctx: Context, el: Element, name: string, read: () => unknown) => {
  let value: unknown
  const write = () => writeField(el, name, value)

  ctx.effect(() => {
    value = read()
    write()
  })

  if (el.matches('select')) {
    // A value can only be selected once its option is there, and those of an `*each` are added or filled later.
    new MutationObserver(write).observe(el, {childList: true, subtree: true, characterData: true})
  }
}

// The value is passed as it is, so it can be an object or a function.
const writeProp = (el: Element, [camel]: PropDef, value: unknown) => {
  if (el.matches(':defined')) {
    (el as PropertyElement)[camel] = value
  } else {
    // The component takes it when it connects, before its own code runs.
    setBeforeConnect(el, camel, value)
  }
}

const writeAttribute = (el: Element, name: string, value: unknown) => {
  // ARIA needs the text "true" or "false", where other attributes are only present or missing.
  const isAriaValue = name.startsWith('aria-') && value != null
  writeAttr(el, name, isAriaValue ? `${value}` : value)
}
