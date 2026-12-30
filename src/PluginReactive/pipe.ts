import type { Context } from './reference.ts'
import type { DirectiveDef, ModValue } from '../reference.ts'
import { attempt, logWarn, ObjectCreate, toMs } from '../common.ts'
import { toCount } from '../directive.ts'
import { readContent } from './io.ts'
import { untracked } from '../store.ts'

export type PipeMods = {
  // How many messages are accepted, such as `.once(3)`, which is one without a value.
  once?: ModValue
  // How long a message is valid for, such as `.expire(5s)`.
  expire?: ModValue
}

export interface Pipe {
  // `expire` is an amount of time, such as `5000` or `'5s'`.
  // Waits for a promise and reads a `Response` as text first, so the message counts as sent after that.
  send(value: unknown, expire?: number | string): Promise<void>
  // Passes on the kept messages which are younger than `limit`, and then every new one.  Returns a function
  // which stops it.
  listen(receive: Receive, limit?: number): () => void
}

// Gives the pipe when it is called without an argument, and sends the argument when it is called with one.
type PipeAccessor = (...args: unknown[]) => Pipe | Promise<void>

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

// Every pipe of the page by its name.  It has no prototype, so that a name such as `constructor` is not
// found in it.
const pipes: Record<string, PipeAccessor> = ObjectCreate(null)

export const pipeAccessor = (name: string) => pipes[name] ??= createPipe(name)

const createPipe = (name: string): PipeAccessor => {
  const kept = new Set<Message>()
  const listeners = new Set<Receive>()
  let count = 0

  const pipe: Pipe = {
    async send(value, expire) {
      const limit = toLimit(expire, name)
      value = await readContent(await value)

      const message: Message = [value, ++count, performance.now(), limit]
      kept.forEach(old => old[3] ?? kept.delete(old))
      // With a limit of 0 it is also added, but `listen` never passes it on.
      kept.add(message)
      if (limit != null) {
        setTimeout(() => kept.delete(message), limit)
      }
      listeners.forEach(receive => receive(message))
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

  return (...args) => args.length ? pipe.send(args[0]) : pipe
}

// The pipe which a directive names and its `.expire` limit.  Like any variable, the pipe must have been
// declared in a scope around the directive.  Throws when it has not been.
export const findPipe = (
  ctx: Context,
  [, mods, full, camel]: DirectiveDef<PipeMods>,
): [pipe: Pipe, limit?: number] => {
  const pipe = camel && ctx.data[camel]
  if (pipe && pipe === pipes[camel]?.()) {
    return [pipe, toLimit(mods.expire && (mods.expire[0] ?? ''), full)]
  }
  throw 'pipe not declared'
}

// Call `handler` with each message of the pipe which a directive names, while the component is in the page.
// When it is put back, it only gets the kept messages which it has not had yet.
export const pipeEffect = (ctx: Context, dir: DirectiveDef<PipeMods>, handler: (value: any) => void) => {
  const [, mods, full] = dir
  const [pipe, limit] = findPipe(ctx, dir)
  let last = 0
  let left = toCount(mods.once, full)
  const receive: Receive = ([value, id]) => {
    if (id > last) {
      // When `.once` is used up, no later message is newer than this.
      last = --left > 0 ? id : Infinity
      attempt(() => handler(value), full)
    }
  }
  ctx.effect(() => untracked(() => pipe.listen(receive, limit)))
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
