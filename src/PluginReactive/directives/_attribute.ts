import type {
  Context,
  DirectiveHandler,
  PropDefs,
} from '../reference.ts'
import { PropsIndex } from '../reference.ts'
import { setEarly } from '../utils.ts'
import {
  isObject,
  isString,
  ArrayFrom,
  ObjectEntriesEach,
  camelToKebab,
  split,
  getAttr,
  toAttrText,
  writeAttr,
} from '../../common.ts'

export const _attribute: DirectiveHandler = (
  ctx,
  el,
  [exp, camel, , , attrName],
) => {
  if (!attrName) {
    return
  }

  // Special handling for 'class' attribute
  if (attrName === 'class') {
    return bindClass(ctx, el, exp)
  }

  // Special handling for 'style' attribute
  if (attrName === 'style') {
    return bindStyle(ctx, el as Element & ElementCSSInlineStyle, exp)
  }

  const target = el as Element & Record<string, unknown>
  let value: unknown

  type MaybeComponent = {[PropsIndex]?: PropDefs}
  const isParam = () => (el.constructor as MaybeComponent)[PropsIndex]?.[attrName]

  const write = () => {
    if (isParam()) {
      // Passed as it is, so it can be an object or a function.
      target[camel!] = value
    } else if (/^(value|checked)$/.test(attrName) && el.matches('input,select,textarea')) {
      // The attribute is only the initial value, which has no effect once the user has changed it.
      const next = attrName === 'value' ? toAttrText(value) ?? '' : !!value
      // Setting the same value again would remove a number which is only half typed, such as `-`.
      if (target[attrName] !== next) {
        target[attrName] = next
      }
    } else {
      // ARIA needs the text "true" or "false", where other attributes are only present or missing.
      const isAriaBool = attrName.startsWith('aria-') && typeof value === 'boolean'
      writeAttr(el, attrName, isAriaBool ? `${value}` : value)
    }
  }

  ctx.effect(() => {
    value = ctx.eval(exp || camel!)

    if (el.matches(':defined')) {
      write()
    } else {
      // Only the component knows its parameters, and it may still be loading.  It takes this value when it
      // connects, before its own code runs.
      setEarly(el, camel!, value)
      customElements.whenDefined(el.localName).then(() => {
        if (!isParam()) {
          delete target[camel!]
          write()
        }
      })
    }
  })
}

export const bindClass = (ctx: Context, el: Element, exp: string): undefined => {
  // Store original classes from HTML.  The attribute is used because `className` is not a string on SVG.
  const originalClasses = split(getAttr(el, 'class') ?? '')

  ctx.effect(() => {
    const value = ctx.eval(exp)

    // Start with original classes
    const classes = new Set(originalClasses)

    if (isObject(value)) {
      ObjectEntriesEach(value, ([cls, condition]) => {
        if (condition) {
          classes.add(cls)
        }
      })
    } else if (isString(value)) {
      // String (from ternary or direct expression): "bg-blue text-white"
      split(value).forEach(c => classes.add(c))
    }

    // Apply the final class list
    el.setAttribute('class', ArrayFrom(classes).join(' '))
  })
}

const bindStyle = (ctx: Context, el: Element & ElementCSSInlineStyle, exp: string): undefined => {
  // Store original inline styles
  const originalStyle = getAttr(el, 'style') || ''

  ctx.effect(() => {
    const value = ctx.eval(exp)

    // Restore original styles first
    el.setAttribute('style', originalStyle)
      
    if (isString(value)) {
      // String: "color: red; font-size: 14px"
      el.style.cssText = `${originalStyle}; ${value}`
    } else if (isObject(value)) {
      // Object: { color: 'red', fontSize: '14px' }
      ObjectEntriesEach(value, ([prop, val]) => {
        if (val != null) {
          // Convert camelCase to kebab-case (fontSize -> font-size).  The name of a CSS variable is kept, because
          // capitals matter in it.
          el.style.setProperty(prop.startsWith('--') ? prop : camelToKebab(prop), `${val}`)
        }
      })
    }
  })
}
