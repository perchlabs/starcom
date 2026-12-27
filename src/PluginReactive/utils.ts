import type {
  // ContextableNode,
  WalkableReturn,
} from './reference.ts'
import {
  createElement,
  isTemplateElement,
  ObjectDefineProperty,
  attributeEntries,
} from '../common.ts'

// export const contextableParent = (el: Node) => el?.parentNode as ContextableNode | null

export const nextWalkable = (el: Element): WalkableReturn => el.nextElementSibling

// Replace an element with a comment which marks its place.
export const swapForAnchor = (el: Element) => {
  const anchor = new Comment
  el.replaceWith(anchor)
  return anchor
}

export const makeElementAs = (el: Element, tagName: string) => {
  const tag = createElement(tagName)
  attributeEntries(el).forEach(e => tag.setAttribute(...e))

  if (isTemplateElement(el)) {
    tag.append((el.cloneNode(true) as HTMLTemplateElement).content)
  } else {
    tag.innerHTML = el.innerHTML
  }

  return tag
}

// Keep the value of a parameter on an element which is not a connected component yet.  The component takes it
// when it connects.  Defined instead of assigned, so that a setter such as the one of `title` does not run.
export const setEarly = (el: Element, camel: string, value: unknown) => {
  ObjectDefineProperty(el, camel, {
    value,
    configurable: true,
    enumerable: true,
    writable: true,
  })
}
