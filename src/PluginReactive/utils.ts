import type {
  // ContextableNode,
  WalkableReturn,
} from './reference.ts'
import {
  createElement,
  isTemplateElement,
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
