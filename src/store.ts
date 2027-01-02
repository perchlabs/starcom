import {
  createReactiveSystem,
  ReactiveFlags,
  type ReactiveNode,
} from './alien-signals/system.ts'
import { isFunction, attempt, logWarn } from './common.ts'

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
  // How often it was given to `$trigger`, for a value which was changed in place.
  touched?: number
  label?: string
  // Only for a signal which `$reset` can set back.
  getDefault?: () => unknown
  // Called after `$reset` and the effects which it ran.
  onReset?: () => void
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
      dropAllDeps(node, ReactiveFlags.Mutable | ReactiveFlags.Dirty)
    }
  },
})

// Remove the dependencies which the last run did not use.
const dropUnusedDeps = (node: StoreNode) => {
  let dep = node.depsTail ? node.depsTail.nextDep : node.deps
  while (dep) {
    dep = unlink(dep, node)
  }
}

const dropAllDeps = (node: StoreNode, flags: ReactiveFlags) => {
  node.depsTail = undefined
  node.flags = flags
  dropUnusedDeps(node)
}

// Nothing here needs a `finally`, because `attempt` catches what `fn` throws.
const run = (node: StoreNode, flags: ReactiveFlags) => {
  const sub = activeSub
  ++cycle
  node.depsTail = undefined
  node.flags = flags | ReactiveFlags.RecursedCheck
  activeSub = node
  ++runDepth
  node.value = attempt(() => node.fn!(node.value), node.label)
  --runDepth
  activeSub = sub
  node.flags &= ~ReactiveFlags.RecursedCheck
  dropUnusedDeps(node)
  // An effect which stopped itself has no flags.
  if (!node.flags) {
    runCleanup(node)
    dropAllDeps(node, ReactiveFlags.None)
  }
}

const needsUpdate = (node: StoreNode) =>
  node.flags & ReactiveFlags.Dirty ||
  node.flags & ReactiveFlags.Pending && checkDirty(node.deps!, node)

const runCleanup = (node: StoreNode) => {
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
      runCleanup(node)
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
  getDefault?: StoreNode['getDefault'],
  onReset?: StoreNode['onReset'],
): StoreNode => ({
  flags,
  value,
  next: value,
  fn,
  touched: 0,
  label,
  getDefault,
  onReset,
  deps: undefined,
  depsTail: undefined,
  subs: undefined,
  subsTail: undefined,
})

const read = (node: StoreNode) => {
  if (needsUpdate(node) && update(node) && node.subs) {
    shallowPropagate(node.subs)
  }
  node.flags &= ~ReactiveFlags.Pending
  if (activeSub) {
    link(node, activeSub, cycle)
  }
  return node.value
}

// The effects which use it only run at the next `flush`.
const write = (node: StoreNode, value: unknown) => {
  if (node.next !== (node.next = value)) {
    node.flags = ReactiveFlags.Mutable | ReactiveFlags.Dirty
    return notifySubs(node)
  }
}

const createAccessor = (node: StoreNode) => (...args: any[]) => {
  if (args.length) {
    if (!node.fn && write(node, args[0])) {
      flush()
    }
  } else {
    return read(node)
  }
}

// Read by calling it without an argument, and written by calling it with one.
export const createSignal = <T>(value?: T, getDefault?: () => unknown, onReset?: () => void) => createAccessor(
  createNode(ReactiveFlags.Mutable, value, undefined, undefined, getDefault, onReset)
) as {
  (): T
  (value: T): void
}

export const createComputed = <T>(fn: (prev?: T) => T, label?: string) => createAccessor(
  createNode(ReactiveFlags.Dirty, undefined, fn, label)
) as () => T

// Returns a function which starts it with `true` and stops it with `false`, also during its own run.  It runs
// when it starts, and again when data it has read changes.  When it is started again after a stop, it only runs
// if that data has changed since, or if its cleanup has run.  So a request is not sent twice.
export const createEffect = (fn: () => unknown, label?: string) => {
  const node = createNode(ReactiveFlags.None, undefined, fn, label)
  // What it had read when it was stopped.
  let seen: [dep: StoreNode, value: unknown, touched?: number][] | undefined

  const stop = () => {
    seen = undefined
    // An effect which is still waiting to run has not used the latest data, and one which stops itself has not
    // finished its run, so they always run again.
    if (
      !isFunction(node.value) &&
      !(node.flags & (ReactiveFlags.Dirty | ReactiveFlags.Pending | ReactiveFlags.RecursedCheck))
    ) {
      seen = []
      let next = node.deps
      while (next) {
        const dep = next.dep as StoreNode
        // Nothing is computed here, because the data may be on its way out.
        seen.push([dep, dep.fn ? dep.value : dep.next, dep.touched])
        next = next.nextDep
      }
    }
    runCleanup(node)
    dropAllDeps(node, ReactiveFlags.None)
  }

  return (on: boolean) => {
    if (on) {
      if (!node.flags) {
        const sub = activeSub
        activeSub = node
        ++cycle
        // Reading the data also subscribes to it again.  This stops at the first change, as the rest may depend
        // on it.
        const same = seen?.every(([dep, value, touched]) => read(dep) === value && dep.touched === touched)
        activeSub = sub
        node.flags = ReactiveFlags.Watching
        if (!same) {
          run(node, ReactiveFlags.Watching)
        }
      }
    } else if (node.flags) {
      stop()
    }
  }
}

// The signals and computed values which `fn` reads itself.
const getDeps = (fn: () => unknown, label: string) => {
  const node = createNode(ReactiveFlags.None, undefined, fn, label)
  const deps: StoreNode[] = []
  run(node, ReactiveFlags.Watching)
  node.flags = ReactiveFlags.None
  let next = node.deps
  while (next) {
    deps.push(next.dep as StoreNode)
    next = unlink(next, node)
  }
  return deps
}

// Rerun what depends on the data which `fn` reads, for a value which was changed in place.
export const trigger = (fn: () => unknown) => {
  getDeps(fn, '$trigger').forEach(dep => {
    dep.touched!++
    const subs = notifySubs(dep)
    if (subs) {
      shallowPropagate(subs)
    }
  })
  flush()
}

// Set the variables which `fn` reads back to their defaults, which are evaluated again.  What depends on them runs once,
// after all of them are set.
export const reset = (fn: () => unknown) => {
  const deps = getDeps(fn, '$reset')
  deps.forEach(dep => {
    if (dep.getDefault) {
      write(dep, untracked(dep.getDefault))
    } else {
      logWarn(`[$reset] no default: ${fn}`)
    }
  })
  flush()
  deps.forEach(dep => dep.onReset?.())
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
