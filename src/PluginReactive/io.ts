import type { ModFlag } from '../reference.ts'
import type { Context } from './reference.ts'
import { untracked } from '../store.ts'

// For every directive which uses `printEffect`.
export type PrintMods = {
  once?: ModFlag
}

// The content of a response, or any other value as it is.  What reads a response owns it, as it can only be read once.
// TODO: Read a `clone()` of the response if it ever has to be read more than once.
export const readContent = (value: unknown, isJson?: boolean): unknown =>
  value instanceof Response ? value[isJson ? 'json' : 'text']() : value

export const toText = (value: unknown) => String(value ?? '')

// Evaluate an expression and pass its value to `write`, again on every change unless `.once` is used.
export const printEffect = (
  ctx: Context,
  exp: string | symbol,
  mods: PrintMods,
  write: (value: unknown) => void,
) => {
  // Each evaluation takes a ticket.  A result is only written if no newer evaluation has started
  // while it was awaiting, and teardown makes any pending result stale.
  let latestRun = 0
  ctx.onTeardown(() => latestRun++)

  const print = async () => {
    const run = ++latestRun
    const valResolved = await ctx.eval(exp)
    if (run === latestRun) {
      const val = await readContent(valResolved)
      if (run === latestRun) {
        write(val)
      }
    }
  }
  // When nothing is tracked, the value is only written once.
  ctx.effect(mods.once ? () => untracked(print) : print)
}
