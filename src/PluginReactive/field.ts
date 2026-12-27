import type {
  PropertyElement,
} from './reference.ts'
import { toAttrText } from '../common.ts'

// Whether an attribute name is what the user changes in a form field.  Its attribute is only the initial value,
// which has no effect once the user has changed it, so the property is used instead.
export const isField = (el: Element, name: string) =>
  /^(value|checked)$/.test(name) && el.matches('input,select,textarea')

export const writeField = (el: Element, name: string, value: unknown) => {
  const target = el as PropertyElement
  const current = target[name]
  const next = name === 'value' ? toAttrText(value) ?? '' : !!value
  // Writing an equal value would disturb a number which is only half typed, such as `-` or `1.0`.
  const isSame = current === next || current && typeof value === 'number' && Number(current) === value
  if (!isSame) {
    target[name] = next
  }
}

// A number field gives a number, or null when it is empty.
export const readField = (el: Element, name: string) => {
  const {type, value} = el as HTMLInputElement
  return /^(number|range)$/.test(type)
    ? value ? Number(value) : null
    : (el as PropertyElement)[name]
}
