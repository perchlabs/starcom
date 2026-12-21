import {
  TEXT_MOD_REPLACE,
  TEXT_MOD_APPEND,
  TEXT_MOD_PREPEND,
} from './reference.ts'
import { ObjectKeys } from '../common.ts'
import type { DirectiveMods } from '../reference.ts'
import type { Receiver } from './registry.ts'

// Modifier names are public syntax.  The element method is chosen here, never by modifier name.
const methods = {
  [TEXT_MOD_REPLACE]: 'replaceChildren',
  [TEXT_MOD_APPEND]: 'append',
  [TEXT_MOD_PREPEND]: 'prepend',
} as const

export const hasPlacement = (mods: DirectiveMods) => ObjectKeys(methods).some(mod => mod in mods)

// Place piped content in its receiver.  Replace is the default.
export const place = (mods: DirectiveMods, [el, ctxContent]: Receiver, content: Node | string) => {
  const placement =
    TEXT_MOD_APPEND in mods ? TEXT_MOD_APPEND :
    TEXT_MOD_PREPEND in mods ? TEXT_MOD_PREPEND :
    TEXT_MOD_REPLACE
  // Stop the directives of the content which is about to be removed.
  if (placement === TEXT_MOD_REPLACE) {
    ctxContent.teardown()
  }
  el[methods[placement]](content)
}
