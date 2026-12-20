import type {
  Context,
} from './reference.ts'
import { createSignal } from './store.ts'
import { logWarn } from '../common.ts'

// A registry of named receiver elements which pipe directives (`|%%`, `|!!`) send content to.
//
// Each name is backed by a signal holding a stack of elements, so that a sender's effect which reads
// a receiver before it exists will rerun once the receiver registers.  When more than one element
// registers under the same name the newest one wins.  The previous one is restored if the newest
// unregisters.
//
// A receiver is registered with the context of its content, so that a pipe which replaces the content
// can tear its directives down.
export type Receiver = [el: Element, content: Context]

export interface Registry {
  register(name: string, receiver: Receiver): () => void
  get(name: string): Receiver | undefined
}

export const createRegistry = (label: string): Registry => {
  const slots = new Map<string, ReturnType<typeof createSignal<Receiver[]>>>()

  const slot = (name: string) => {
    let $stack = slots.get(name)
    if (!$stack) {
      slots.set(name, $stack = createSignal<Receiver[]>([]))
    }
    return $stack
  }

  return {
    register(name, receiver) {
      const $stack = slot(name)
      if ($stack().length) {
        logWarn(`${label} receiver '${name}' is already registered.  The newest one will receive.`)
      }
      $stack([...$stack(), receiver])

      return () => $stack($stack().filter(v => v !== receiver))
    },

    get(name) {
      return slot(name)().at(-1)
    },
  }
}

// The local registry is one per component instance: see `ctx.registry` and `createContext`.
// Global registry: one per page.  There is only ever one component manager.
const globalRegistry = createRegistry('Global')

export const RECEIVER_LOCAL = '#'
export const RECEIVER_GLOBAL = '##'

export const registryFor = (ctx: Context, op: string) =>
  op === RECEIVER_GLOBAL ? globalRegistry : ctx.registry
