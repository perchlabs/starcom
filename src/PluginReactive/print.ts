import type { DirectiveDef, DirectiveMods } from '../reference.ts'
import type { Context } from './reference.ts'
import { DIR_EXP, DIR_FULL } from '../reference.ts'
import { MOD_ONCE } from './reference.ts'
import { logWarn } from '../common.ts'
import { untracked } from './store.ts'

export const toText = (value: unknown) => String(value ?? '')

// For a directive whose name already says what it uses, such as `%name`.
export const warnValueIgnored = (dir: DirectiveDef) => {
  if (dir[DIR_EXP]) {
    logWarn(`[${dir[DIR_FULL]}] value ignored`)
  }
}

// Evaluate an expression and pass its value to `write`, again on every change unless `.once` is used.
export const printEffect = (
  ctx: Context,
  exp: string | symbol,
  mods: DirectiveMods,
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
      const val = valResolved instanceof Response ? await valResolved.text() : valResolved
      if (run === latestRun) {
        write(val)
      }
    }
  }
  // When nothing is tracked, the value is only written once.
  ctx.effect(MOD_ONCE in mods ? () => untracked(print) : print)
}
