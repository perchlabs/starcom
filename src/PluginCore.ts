import type {
  Plugin,
  PluginDefineParams,
} from './reference.ts'
import {
  ObjectAssign,
  isUserKey,
  queryAll,
} from './common.ts'
import { componentOf, helpers } from './helpers.ts'

ObjectAssign(helpers, {
  $querySelector(v: string) { return componentOf(this)._root.querySelector(v) },
  $querySelectorAll(v: string) { return queryAll(componentOf(this)._root, v) },
})

export default {
  async onDefine({
    Raw: {prototype: rawProto},
    exports,
  }: PluginDefineParams): Promise<void> {
    for (const k in exports) {
      if (isUserKey(k)) {
        rawProto[k] = exports[k]
      }
    }
  },
} as Plugin
