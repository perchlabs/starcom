import {
  FILE_POSTFIX,
  CONSTRUCTOR,
} from './reference.ts'
import type {
  QueryableRoot,
} from './reference.ts'

export const isString = (v: unknown): v is string => typeof v === 'string'
export const isSymbol = (v: unknown): v is symbol => typeof v === 'symbol'
export const isFunction = (v: unknown): v is ((...args: any[]) => any) => typeof v === 'function'
export const isArray = Array.isArray
export const isObject = (v: unknown): v is Record<any, any> =>
  typeof v === 'object' && v !== null && !isArray(v)
// export const isNumber = (v: unknown): v is number => typeof v === 'number'
// export const isBoolean = (v: unknown): v is boolean => typeof v === 'boolean'
// export const isPromise = (v: unknown): v is Promise<any> => v instanceof Promise

export const isElement = (v: Node): v is Element => v?.nodeType === 1
export const isMetaElement = (v: Node): v is HTMLMetaElement => v?.nodeName === 'META'
export const isTemplateElement = (v: Node): v is HTMLTemplateElement => v?.nodeName === 'TEMPLATE'
// export const isShadowRoot = (v: unknown): v is ShadowRoot => v instanceof ShadowRoot

export const ArrayFrom = Array.from
export const {
  assign: ObjectAssign,
  keys: ObjectKeys,
  entries: ObjectEntries,
  fromEntries: ObjectFromEntries,
  defineProperty: ObjectDefineProperty,
  create: ObjectCreate,
  getOwnPropertyDescriptors: ObjectDescriptors,
  // values: ObjectValues,
} = Object
// The console is looked up for each message, so that a test can replace its functions while it runs.
export const logWarn = (...args: unknown[]) => console.warn(...args)
export const logError = (...args: unknown[]) => console.error(...args)

// Run `fn` and log its error, so that it cannot stop other effects or a teardown.  A returned promise is
// ignored.  The store calls every computed value, effect and cleanup with this, and relies on it not
// to throw.
export const attempt = (fn: () => unknown, label?: string) => {
  try {
    return fn()
  } catch (e) {
    if (label) {
      logError(`[${label}]`, e)
    } else {
      logError(e)
    }
  }
}

export const createElement = document.createElement.bind(document)

// Create the element of a component.  It must be defined already, so wait for that first.
// Its class knows whether the element is `<my-component>` or, with `+extends`,
// `<p is="my-component">`.
export const createComponent = (name: string) => {
  const el = new (customElements.get(name)!)
  if (el.localName !== name) {
    setAttr(el, 'is', name)
  }
  return el
}

export const lowerNodeName = (node: Node) => node.nodeName.toLowerCase()

// The name which the HTML gives an element: its `is` attribute, or else its tag.  It may not be a component, and
// an `is` which was given to `createElement` is not found.  For a finished component use `def.name` of its class.
export const markupName = (el: Element) => getAttr(el, 'is') ?? lowerNodeName(el)

export const ObjectEntriesEach = <T>(
  obj: Record<string, T>,
  each: (entry: [k: string, v: T]) => void,
): void => ObjectEntries(obj).forEach(each)


// The last group is the postfix: `.html` or nothing for a file, and `/` for a directory.
// Matches a URL of a component, and also a name alone.
export const reComponentPath = new RegExp(`.*?([a-z][a-z0-9]*(\-[a-z0-9]+)+)(${FILE_POSTFIX}|/)?$`, 'i')
export const isUrlPath = (v: string) => /^\.?\//.test(v)

// Matches a text which starts with one of these prefixes.
export const prefixRegExp = (prefixes: string[]) =>
  new RegExp(`^(${prefixes.map(RegExp.escape).join('|')})`)

export const isUserKey = (k: string) => k !== CONSTRUCTOR && !k.startsWith('$')

export const getAttr = (el: Element, name: string) => el.getAttribute(name)
export const setAttr = (el: Element, name: string, value: string) => el.setAttribute(name, value)
export const removeAttr = (el: Element, name: string) => el.removeAttribute(name)

// The text of a value in an attribute, or null when it has none.  False, null and undefined have none.  Other
// values do, including 0 and ''.
export const toAttrText = (value: unknown) =>
  value == null || value === false ? null : value === true ? '' : `${value}`

export const writeAttr = (el: Element, name: string, value: unknown) => {
  const text = toAttrText(value)
  if (text === null) {
    removeAttr(el, name)
  } else {
    setAttr(el, name, text)
  }
}

export const pullAttr = (el: Element, name: string) => {
  let val = getAttr(el, name)
  if (val != null) {
    removeAttr(el, name)
    val = val.trim()
  }
  return val
}

// Whether an attribute name is what the user changes in a form field.  Its attribute is only the initial value,
// which has no effect once the user has changed it, so the property is used instead.
export const isField = (el: Element, name: string) =>
  /^(value|checked)$/.test(name) && el.matches('input,select,textarea')

export const writeField = (el: Element, name: string, value: unknown) => {
  const target = el as any
  const current = target[name]
  const next = name === 'value' ? toAttrText(value) ?? '' : !!value
  // Writing an equal value would disturb a number which is only half typed, such as `-` or `1.0`.
  const isSame = current === next || current && +current === value
  if (!isSame) {
    target[name] = next
  }
}

// A number field gives a number, or null when it is empty.
export const readField = (el: Element, name: string) => {
  const {type, value} = el as HTMLInputElement
  return /^(number|range)$/.test(type)
    ? value ? +value : null
    : (el as any)[name]
}

export const listen = (
  target: EventTarget,
  name: string,
  fn: (event: any) => unknown,
  options?: AddEventListenerOptions,
) => target.addEventListener(name, fn, options)

export const attributeEntries = (el: Element): [k: string, v: string][] =>
  ArrayFrom(el.attributes, ({name, value}) => [name, value])

export const cloneTemplateContent = (tpl: HTMLTemplateElement) =>
  tpl.content.cloneNode(true) as DocumentFragment

export const queryAll = <T extends Element>(root: QueryableRoot, selector: string) =>
  ArrayFrom(root.querySelectorAll<T>(selector))

export const camelToKebab = (v: string) => v.replace(/[A-Z]/g, '-$&').toLowerCase()
export const kebabToCamel = (v: string) => v.replace(/-./g, m => m[1].toUpperCase())

export const splitWords = (v: string) => v.split(' ').filter(c => c)

const timeUnits: Record<string, number> = {ms: 1, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000}

// The milliseconds of an amount of time, such as `300`, `300ms`, `5s`, `10m`, `2h` or `7d`.  Anything else logs a
// warning and gives `NaN`.
export const toMs = (time: unknown, label: string) => {
  const [, amount, unit = 'ms'] = `${time}`.match(/^([\d.]+)(ms|[smhd])?$/) ?? []
  const ms = +amount * timeUnits[unit]
  if (isNaN(ms)) {
    logWarn(`[${label}] invalid time`)
  }
  return ms
}

export const hashContent = (text: string): number =>
  ArrayFrom(text)
    .reduce((hash, char) => char.charCodeAt(0) + (hash << 6) + (hash << 16) - hash, 0)

export const createTemplate = (html: string) => {
  const tpl = createElement('template')
  tpl.innerHTML = html
  return tpl
}

// Remove the nodes between two siblings.  A `Range` for each row makes long lists several times slower.
export const removeBetween = (start: Node, end: Node) => {
  let node: ChildNode | null
  while ((node = start.nextSibling) && node !== end) {
    node.remove()
  }
}

// Calls back with each element which is added anywhere inside the target.
export const observeMutations = (target: Node, callback: (el: Element) => void) =>
  new MutationObserver(muts =>
    muts.
    flatMap(v => [...v.addedNodes]).
    filter(isElement).
    forEach(callback)
  )
    .observe(target, {
      childList: true,
      subtree: true,
    })


export const isPromisePending = (p: Promise<any>) => {
  const t = {}
  return Promise
    .race([p, t])
    .then(
      v => v === t,
      () => false,
    )
}
