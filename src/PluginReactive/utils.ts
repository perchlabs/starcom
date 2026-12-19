import type {
  ContextableNode,
  WalkableReturn,
} from './reference.ts'
import { setActiveSub } from './alien-signals'
import {
  createElement,
  isTemplateElement,
  attributeEntries,
} from '../common.ts'

// Run `fn` without subscribing the current effect to the data it reads.
//
// Branch directives add and remove their content inside an effect.  Without this, an `*if` would also
// rerun when data changes which only its content has read, such as in a `connectedCallback`.
export const untracked = (fn: () => void) => {
  const sub = setActiveSub()
  try {
    fn()
  } finally {
    setActiveSub(sub)
  }
}

export const contextableParent = (el: Node) => el?.parentNode as ContextableNode | null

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
