import {
  toMs,
} from '../../common.ts'
import {
  DEFAULT_KEY,
} from '../reference.ts'
import type { ModFlag, ModValue } from '../../reference.ts'
import type { PassiveDirective } from '../directive_handlers.ts'

// How the variable is kept.
export type DataMods = {
  calc?: ModFlag
  sync?: ModFlag
  // Both are kept in the local storage, and can have a time after which the value is forgotten, such as `.save(30d)`.
  // It counts from the last page load for `.save`, and from the last change for `.cache`.
  save?: ModValue
  cache?: ModValue
}

// The first one which a directive has is used, and `var` when it has none.
const storeMods: (keyof DataMods)[] = ['calc', 'sync', 'save', 'cache']

// `$name` declares a variable.  Without a name it sets the default store value, which `%` prints.
export const _data = {
  ops: '$',
  prepare: (ctx, _el, [exp, mods, full, camel]) => {
    const store = ctx[storeMods.find(mod => mods[mod]) ?? 'var']
    const time = mods.save?.[0] ?? mods.cache?.[0]
    const limit = time ? toMs(time, full) : undefined

    store([camel ?? DEFAULT_KEY, ctx.eval(exp)], limit)
  },
} satisfies PassiveDirective<DataMods>
