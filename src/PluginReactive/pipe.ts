import type { Context } from './reference.ts'
import type { DirectiveDef, ModValue } from '../reference.ts'
import { attempt, logWarn, ObjectCreate, toMs } from '../common.ts'
import { toCount } from '../directive.ts'
import { readContent } from './io.ts'
import { createSignal, untracked } from '../store.ts'

export type PipeMods = {
  // How many messages are accepted, such as `.once(3)`, which is one without a value.
  once?: ModValue
  // How long a message is valid for, such as `.expire(5s)`.
  expire?: ModValue
}

export interface Pipe {
  // `expire` is an amount of time, such as `5000` or `'5s'`.
  // Waits for a promise and reads a `Response` as text first, so the message counts as sent after that.
  // Does nothing for `undefined`, such as before there is a result.
  send(value: unknown, expire?: number | string): Promise<void>
  // Passes on the kept messages which are younger than `limit`, and then every new one.  Returns a function
  // which stops it.
  listen(receive: Receive, limit?: number): () => void
}

// Gives the pipe when it is called without an argument.  With one it sends the argument, or uses it when it is a pipe.
type PipeAccessor = (...args: unknown[]) => unknown

type Message = [
  value: unknown,
  // Counts up from 1 in each pipe, so that a listener can tell which messages it has had.
  id: number,
  // When it was sent.
  time: number,
  // For how long it is valid.  Without a limit it is kept until the next message.
  limit?: number,
]
type Receive = (message: Message) => void

// The longest time in milliseconds for which a message with a limit is kept or accepted.
const EXPIRE_MAX = 10000

// The pipes of `.global-pipe` by their name.  It has no prototype, so that a name such as `constructor` is not
// found in it.
const globalPipes: Record<string, Pipe> = ObjectCreate(null)

// To tell a pipe from a message.
const pipes = new WeakSet
const isPipe = (value: any): value is Pipe => pipes.has(value)

// The variable of a pipe, which is a new one unless it is global.  The pipe itself can be replaced, such as when a
// component is given one for its prop.
export const pipeAccessor = (name: string, isGlobal?: boolean): PipeAccessor => {
  const current = createSignal(isGlobal ? globalPipes[name] ??= createPipe(name) : createPipe(name))
  const getCurrent = () => current()
  return (...args) => {
    const [value] = args
    return (
      !args.length ? getCurrent() :
      isPipe(value) ? current(value) :
      untracked(getCurrent).send(value)
    )
  }
}

const createPipe = (name: string): Pipe => {
  const kept = new Set<Message>()
  const listeners = new Set<Receive>()
  let count = 0

  const pipe: Pipe = {
    async send(value, expire) {
      const limit = toLimit(expire, name)
      value = await readContent(await value)
      if (value !== undefined) {
        const message: Message = [value, ++count, performance.now(), limit]
        kept.forEach(old => old[3] ?? kept.delete(old))
        // With a limit of 0 it is also added, but `listen` never passes it on.
        kept.add(message)
        if (limit != null) {
          setTimeout(() => kept.delete(message), limit)
        }
        listeners.forEach(receive => receive(message))
      }
    },

    listen(receive, limit = Infinity) {
      listeners.add(receive)
      kept.forEach(message => {
        const [, , time, limitSent = Infinity] = message
        const age = performance.now() - time
        // Timers can be late, so the limit of the sender is checked here too.
        if (age < limit && age < limitSent) {
          receive(message)
        }
      })
      return () => listeners.delete(receive)
    },
  }

  pipes.add(pipe)
  return pipe
}

// Gives the pipe which a directive names, and its `.expire` limit.  Like any variable, the pipe must have been
// declared in a scope around the directive.  Throws when it has not been.
export const findPipe = (
  ctx: Context,
  [, mods, full, camel]: DirectiveDef<PipeMods>,
): [getPipe: () => Pipe, limit?: number] => {
  const getPipe = () => ctx.data[camel!]
  if (camel && isPipe(untracked(getPipe))) {
    return [getPipe, toLimit(mods.expire && (mods.expire[0] ?? ''), full)]
  }
  throw 'pipe not declared'
}

// Call `handler` with each message of the pipe which a directive names, while the component is in the page.
// When it is put back, it only gets the kept messages which it has not had yet.
export const pipeEffect = (ctx: Context, dir: DirectiveDef<PipeMods>, handler: (value: any) => void) => {
  const [, mods, full] = dir
  const [getPipe, limit] = findPipe(ctx, dir)
  let pipe: Pipe | undefined
  let last = 0
  let left = toCount(mods.once, full)
  const receive: Receive = ([value, id]) => {
    if (left > 0 && id > last) {
      left--
      last = id
      attempt(() => handler(value), full)
    }
  }
  ctx.effect(() => {
    const next = getPipe()
    if (next !== pipe) {
      // Every pipe counts its own messages.
      pipe = next
      last = 0
    }
    return untracked(() => next.listen(receive, limit))
  })
}

const toLimit = (expire: unknown, label: string) => {
  if (expire != null) {
    const limit = toMs(expire, label)
    // This is also true when it is not a valid time.
    if (!(limit <= EXPIRE_MAX)) {
      logWarn(`[${label}] expire lowered to ${EXPIRE_MAX}`)
      return EXPIRE_MAX
    }
    return limit
  }
}
