import { toMs } from '../common.ts'
import type { ModValue } from '../reference.ts'
import type { Context } from './reference.ts'

// Both take the time to wait, such as `.debounce(300)` or `.debounce(1s)`.
export type TimingMods = {
  debounce?: ModValue
  throttle?: ModValue
}

type Listener = (value: any) => void

// Gives a function which calls `run` when `.debounce` or `.throttle` allow it, or `run` itself without them.
export const withTiming = (ctx: Context, run: Listener, mods: TimingMods, label: string): Listener => {
  const wait = toMs(mods.debounce?.[0] ?? mods.throttle?.[0] ?? 250, label)
  let timer: number | undefined
  ctx.onTeardown(() => clearTimeout(timer))

  return (
    // Every call starts the wait again, and only the last one is handled.
    mods.debounce ? value => {
      clearTimeout(timer)
      timer = setTimeout(run, wait, value)
    } :
    // The first call is handled, and the ones during the wait are ignored.
    mods.throttle ? value => {
      if (!timer) {
        timer = setTimeout(() => timer = 0, wait)
        run(value)
      }
    } :
    run
  )
}
