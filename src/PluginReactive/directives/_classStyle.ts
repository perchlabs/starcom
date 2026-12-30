import type {
  Context,
} from '../reference.ts'
import {
  isObject,
  isString,
  ArrayFrom,
  ObjectEntriesEach,
  camelToKebab,
  splitWords,
  getAttr,
  setAttr,
} from '../../common.ts'

export const bindClass = (ctx: Context, el: Element, exp: string) => {
  // Store original classes from HTML.  The attribute is used because `className` is not a string on SVG.
  const originalClasses = splitWords(getAttr(el, 'class') ?? '')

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
      splitWords(value).forEach(c => classes.add(c))
    }

    // Apply the final class list
    setAttr(el, 'class', ArrayFrom(classes).join(' '))
  })
}

export const bindStyle = (ctx: Context, el: Element & ElementCSSInlineStyle, exp: string) => {
  // Store original inline styles
  const originalStyle = getAttr(el, 'style') || ''

  ctx.effect(() => {
    const value = ctx.eval(exp)

    // Restore original styles first
    setAttr(el, 'style', originalStyle)

    if (isString(value)) {
      // String: "color: red; font-size: 14px"
      el.style.cssText = `${originalStyle}; ${value}`
    } else if (isObject(value)) {
      // Object: { color: 'red', fontSize: '14px' }
      ObjectEntriesEach(value, ([cssName, val]) => {
        if (val != null) {
          // Convert camelCase to kebab-case (fontSize -> font-size).  The name of a CSS variable is kept, because
          // capitals matter in it.
          el.style.setProperty(cssName.startsWith('--') ? cssName : camelToKebab(cssName), `${val}`)
        }
      })
    }
  })
}
