import type {
  Context,
  DirectiveHandler,
} from '../reference.ts'
import { DIR_EXP, DIR_KEBAB } from '../../reference.ts'
import {
  isObject,
  isString,
  ArrayFrom,
  ObjectEntriesEach,
  camelToKebab,
  split,
  logError,
} from '../../common.ts'

export const _attribute: DirectiveHandler = (
  ctx,
  el,
  {
    [DIR_EXP]: exp,
    [DIR_KEBAB]: attrName,
  },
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

  // General attribute binding
  const exprReal = exp || attrName
  ctx.effect(() => {
    try {
      const value = ctx.eval(exprReal)

      // False, null and undefined remove the attribute.  Other values set it, including 0 and ''.
      if (value == null || value === false) {
        el.removeAttribute(attrName)
      } else {
        el.setAttribute(attrName, value === true ? '' : `${value}`)
      }
    } catch (e) {
      logError(`[?${attrName}] `, e)
    }
  })
}

export const bindClass = (ctx: Context, el: Element, exp: string): undefined => {
  // Store original classes from HTML.  The attribute is used because `className` is not a string on SVG.
  const originalClasses = split(el.getAttribute('class') ?? '')

  ctx.effect(() => {
    try {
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
    } catch (e) {
      logError('[?class] ', e)
    }
  })
}

const bindStyle = (ctx: Context, el: Element & ElementCSSInlineStyle, exp: string): undefined => {
  // Store original inline styles
  const originalStyle = el.getAttribute('style') || ''

  ctx.effect(() => {
    try {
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
            // Convert camelCase to kebab-case (fontSize -> font-size)
            el.style.setProperty(camelToKebab(prop), `${val}`)
          }
        })
      }
    } catch (e) {
      logError('[?style] ', e)
    }
  })
}
