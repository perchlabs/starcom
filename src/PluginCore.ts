import type {
  Plugin,
  PluginDefineParams,
  PluginConstructParams,
} from './reference.ts'
import {
  ObjectAssign,
  isUserKey,
  queryAll,
} from './common.ts'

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

  onConstruct({el, root}: PluginConstructParams): void {
    ObjectAssign(el, {
      $querySelector: (v: string) => root.querySelector(v),
      $querySelectorAll: (v: string) => queryAll(root, v),
    })
  },
} as Plugin
