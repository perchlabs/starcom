import {
  createReactiveSystem,
  ReactiveFlags,
  type ReactiveNode,
} from './alien-signals/system.ts'
import { isFunction, attempt } from '../common.ts'

// Signals, computed values and effects, built on the core of alien-signals.  Its files are unchanged
// copies, so that they can be updated.  Its `index.ts` is not used.
//
// Left out, because nothing here needs them: batches, effect scopes and effects inside effects.  An effect
// which is created inside another one is not stopped with it.

// A signal, a computed value or an effect.
interface StoreNode extends ReactiveNode {
  // The value of a signal or a computed value, or what an effect returned.
  value?: any
  // The latest value written to a signal.  It becomes `value` when the signal is next read.
  next?: any
  // Only for a computed value or an effect.
  fn?: (prev?: any) => any
  label?: string
}

// Tells the links made by one run apart from those of another.
let cycle = 0
let runDepth = 0
// The computed value or effect which is running.
let activeSub: StoreNode | undefined
let queueIndex = 0
// Effects which are waiting to run.
const queue: StoreNode[] = []

const update = (node: StoreNode) => {
  const prev = node.value
  if (node.fn) {
    run(node, ReactiveFlags.Mutable)
  } else {
    node.flags = ReactiveFlags.Mutable
    node.value = node.next
  }
  return prev !== node.value
}

const {
  link,
  unlink,
  propagate,
  checkDirty,
  shallowPropagate,
} = createReactiveSystem({
  update,
  notify(node) {
    node.flags &= ~ReactiveFlags.Watching
    queue.push(node)
  },
  unwatched(node) {
    if (node.depsTail) {
      clear(node, ReactiveFlags.Mutable | ReactiveFlags.Dirty)
    }
  },
})

// Remove the dependencies which the last run did not use.
const purge = (node: StoreNode) => {
  let dep = node.depsTail ? node.depsTail.nextDep : node.deps
  while (dep) {
    dep = unlink(dep, node)
  }
}

const clear = (node: StoreNode, flags: ReactiveFlags) => {
  node.depsTail = undefined
  node.flags = flags
  purge(node)
}

// Nothing here needs a `finally`, because `attempt` catches what `fn` throws.
const run = (node: StoreNode, flags: ReactiveFlags) => {
  const sub = activeSub
  // The first run stays in the current cycle.  An effect starts with no flags and a computed value with
  // only `Dirty`.
  if (node.flags && node.flags !== ReactiveFlags.Dirty) {
    ++cycle
  }
  node.depsTail = undefined
  node.flags = flags | ReactiveFlags.RecursedCheck
  activeSub = node
  ++runDepth
  node.value = attempt(() => node.fn!(node.value), node.label)
  --runDepth
  activeSub = sub
  node.flags &= ~ReactiveFlags.RecursedCheck
  purge(node)
}

const needsUpdate = (node: StoreNode) =>
  node.flags & ReactiveFlags.Dirty ||
  node.flags & ReactiveFlags.Pending && checkDirty(node.deps!, node)

const cleanup = (node: StoreNode) => {
  const {value} = node
  node.value = undefined
  // Only a function is a cleanup.  Anything else, such as a promise, is ignored.
  if (isFunction(value)) {
    untracked(() => attempt(value, node.label))
  }
}

const flush = () => {
  let node: StoreNode
  while (node = queue[queueIndex++]) {
    const dirty = needsUpdate(node)
    if (dirty) {
      cleanup(node)
    }
    // The flags are empty once it is stopped, which its own cleanup may have done.
    if (node.flags) {
      if (dirty) {
        run(node, ReactiveFlags.Watching)
      } else {
        node.flags = ReactiveFlags.Watching
      }
    }
  }
  queue.length = queueIndex = 0
}

const notifySubs = ({subs}: ReactiveNode) => {
  if (subs) {
    propagate(subs, !!runDepth)
    return subs
  }
}

// Every field is set, because reading is slower when nodes differ in shape.
const createNode = (
  flags: ReactiveFlags,
  value?: any,
  fn?: StoreNode['fn'],
  label?: string,
): StoreNode => ({
  flags,
  value,
  next: value,
  fn,
  label,
  deps: undefined,
  depsTail: undefined,
  subs: undefined,
  subsTail: undefined,
})

const createAccessor = (node: StoreNode) => (...args: any[]) => {
  if (args.length) {
    if (!node.fn && node.next !== (node.next = args[0])) {
      node.flags = ReactiveFlags.Mutable | ReactiveFlags.Dirty
      if (notifySubs(node)) {
        flush()
      }
    }
  } else {
    if (node.flags & (ReactiveFlags.Dirty | ReactiveFlags.Pending)) {
      if (needsUpdate(node)) {
        if (update(node) && node.subs) {
          shallowPropagate(node.subs)
        }
      } else {
        node.flags &= ~ReactiveFlags.Pending
      }
    }
    if (activeSub) {
      link(node, activeSub, cycle)
    }
    return node.value
  }
}

// Read by calling it without an argument, and written by calling it with one.
export const createSignal = <T>(value?: T) => createAccessor(
  createNode(ReactiveFlags.Mutable, value)
) as {
  (): T
  (value: T): void
}

export const createComputed = <T>(fn: (prev?: T) => T, label?: string) => createAccessor(
  createNode(ReactiveFlags.Dirty, undefined, fn, label)
) as () => T

// Runs now, and again when data it has read changes.  Returns a function which stops it.
export const createEffect = (fn: () => unknown, label?: string) => {
  const node = createNode(ReactiveFlags.None, undefined, fn, label)
  run(node, ReactiveFlags.Watching)
  return () => {
    cleanup(node)
    clear(node, ReactiveFlags.None)
  }
}

// Rerun what depends on the data which `fn` reads, for a value which was changed in place.
export const trigger = (fn: () => unknown) => {
  const node = createNode(ReactiveFlags.None, undefined, fn, '$trigger')
  run(node, ReactiveFlags.Watching)
  node.flags = ReactiveFlags.None
  let next = node.deps
  while (next) {
    const {dep} = next
    next = unlink(next, node)
    const subs = notifySubs(dep)
    if (subs) {
      shallowPropagate(subs)
    }
  }
  flush()
}

// Run `fn` without subscribing the current effect to the data it reads.
//
// Branch directives add and remove their content inside an effect.  Without this, an `*if` would also
// rerun when data changes which only its content has read, such as in a `connectedCallback`.
export const untracked = <T>(fn: () => T) => {
  const sub = activeSub
  activeSub = undefined
  try {
    return fn()
  } finally {
    activeSub = sub
  }
}
