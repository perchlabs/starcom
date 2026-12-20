import type {
  PluginManager,
  Plugin,
  ComponentManager,
  PluginParseParams,
  PluginDefineParams,
  PluginConstructParams,
  PluginCallbackKey,
  PluginCallbackArgs,
  PluginCallbackParams,
  PluginCallbacks,
} from './reference.ts'
import {
  ATTRIBUTE_CHANGED,
  CONNECTED,
  DISCONNECTED,
  // FORM_ASSOCIATED,
  // FORM_DISABLED,
  // FORM_RESET,
  // FORM_STATE_RESTORE,
} from './reference.ts'

export default (plugins: Plugin[]): PluginManager  => {
  // Make the function which runs a lifecycle callback of every plugin.  It is async for each plugin, so that
  // an error in one does not stop the others.
  const run = <K extends PluginCallbackKey>(key: K) =>
    (params: PluginCallbackParams, ...args: PluginCallbackArgs[K]) =>
      plugins.forEach(async (p: Partial<PluginCallbacks>) => p[key]?.(params, ...args))

  return {
    async start(man: ComponentManager) {
      await Promise.all(plugins.map(v => v.start?.(man)))
    },
    async parse(params: PluginParseParams) {
      for (const p of plugins) await p.parse?.(params)
    },
    async define(params: PluginDefineParams) {
      for (const p of plugins) await p.define?.(params)
    },
    construct(params: PluginConstructParams): void {
      plugins.forEach(p => p.construct?.(params))
    },

    [ATTRIBUTE_CHANGED]: run(ATTRIBUTE_CHANGED),
    [CONNECTED]: run(CONNECTED),
    [DISCONNECTED]: run(DISCONNECTED),
    // [FORM_ASSOCIATED]: run(FORM_ASSOCIATED),
    // [FORM_DISABLED]: run(FORM_DISABLED),
    // [FORM_RESET]: run(FORM_RESET),
    // [FORM_STATE_RESTORE]: run(FORM_STATE_RESTORE),
  }
}
