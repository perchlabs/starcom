import type {
  PropDef,
  PropDefs,
} from './reference.ts'
import { ObjectCreate, componentName } from '../common.ts'

type ParamCallback = (param?: PropDef) => void

// The parameters of every component by its name.  It has no prototype, so that a name is only found when it was
// added.
const registry: Record<string, PropDefs> = ObjectCreate(null)

// What waits for a component which is not loaded yet, by its name.
const waiting: Record<string, Set<(defs?: PropDefs) => void>> = ObjectCreate(null)

// Called before the browser knows the component, so what waits for it can still pass a value to its elements
// before their own code runs.
export const setParams = (name: string, defs: PropDefs) => {
  registry[name] = defs
  waiting[name]?.forEach(fn => fn(defs))
  delete waiting[name]
}

// Call `fn` with the parameter which an attribute name stands for, or with nothing when there is none.  This is
// done at once when the element is known, and otherwise as soon as it is.
export const withParam = (el: Element, attrName: string, fn: ParamCallback) => {
  const name = componentName(el)
  const done = (defs?: PropDefs) => fn(defs && Object.hasOwn(defs, attrName) ? defs[attrName] : undefined)

  if (registry[name] || el.matches(':defined')) {
    done(registry[name])
  } else {
    const callbacks = waiting[name] ??= new Set
    callbacks.add(done)
    // A custom element which is not from Starcom has no parameters, and is never added to the registry.
    customElements.whenDefined(name).then(() => callbacks.delete(done) && !registry[name] && done())
  }
}
