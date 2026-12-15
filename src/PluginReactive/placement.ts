import {
  TEXT_MOD_REPLACE,
  TEXT_MOD_APPEND,
  TEXT_MOD_PREPEND,
} from './reference.ts'
import { ObjectKeys } from '../common.ts'
import type { Receiver } from './registry.ts'

type Mods = Map<string, string | undefined>

// Modifier names are public syntax.  The element method is chosen here, never by modifier name.
const methods = {
  [TEXT_MOD_REPLACE]: 'replaceChildren',
  [TEXT_MOD_APPEND]: 'append',
  [TEXT_MOD_PREPEND]: 'prepend',
} as const

export const hasPlacement = (mods: Mods) => ObjectKeys(methods).some(mod => mods.has(mod))

// Place piped content in its receiver.  Replace is the default.
export const place = (mods: Mods, [el, ctxContent]: Receiver, content: Node | string) => {
  const placement =
    mods.has(TEXT_MOD_APPEND) ? TEXT_MOD_APPEND :
    mods.has(TEXT_MOD_PREPEND) ? TEXT_MOD_PREPEND :
    TEXT_MOD_REPLACE
  // Stop the directives of the content which is about to be removed.
  if (placement === TEXT_MOD_REPLACE) {
    ctxContent.teardown()
  }
  el[methods[placement]](content)
}
