import type {
  PropDef,
  PropDefs,
} from './reference.ts'
import { ObjectCreate, markupName } from '../common.ts'

type PropCallback = (prop?: PropDef) => void

// The props of every component by its name.  It has no prototype, so that a name is only found when it was
// added.
export const propsByComponent: Record<string, PropDefs> = ObjectCreate(null)

// What waits for a component which is not loaded yet, by its name.
const waiting: Record<string, ((defs?: PropDefs) => void)[]> = ObjectCreate(null)

// Called before the browser knows the component, so what waits for it can still pass a value to its elements
// before their own code runs.
export const registerProps = (name: string, defs: PropDefs) => {
  propsByComponent[name] = defs
  waiting[name]?.forEach(fn => fn(defs))
  delete waiting[name]
}

// Call `fn` with the prop which an attribute name stands for, or with nothing when there is none.  This is
// done at once when the element is known, and otherwise as soon as it is.
export const withProp = (el: Element, attrName: string, fn: PropCallback) => {
  const name = markupName(el)
  const done = (defs?: PropDefs) => fn(defs?.[attrName])

  if (propsByComponent[name] || el.matches(':defined')) {
    done(propsByComponent[name])
  } else {
    (waiting[name] ??= []).push(done)
    // A custom element which is not from Starcom has no props, and is never added to the registry.
    customElements.whenDefined(name).then(() => propsByComponent[name] || done())
  }
}
