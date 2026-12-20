import type { DirectiveMods } from '../reference.ts'
import type { Context } from './reference.ts'
import { MOD_ONCE } from './reference.ts'

// Evaluate an expression and pass its text to `write`, again on every change unless `.once` is used.
export const printEffect = (
  ctx: Context,
  exp: string | symbol,
  mods: DirectiveMods,
  write: (text: string) => void,
) => {
  // Each evaluation takes a ticket.  A result is only written if no newer evaluation has started
  // while it was awaiting, and teardown makes any pending result stale.
  let latestRun = 0
  ctx.onTeardown(() => latestRun++)

  // Outside an effect nothing is tracked, so the value is only written once.
  const schedule: (fn: () => Promise<void>) => void = MOD_ONCE in mods ? ctx.schedule : ctx.effect
  schedule(async () => {
    const run = ++latestRun
    const valResolved = await ctx.eval(exp)
    if (run === latestRun) {
      const val = valResolved instanceof Response ? await valResolved.text() : valResolved
      if (run === latestRun) {
        write(String(val ?? ''))
      }
    }
  })
}
