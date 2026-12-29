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
    async onStart(man: ComponentManager) {
      await Promise.all(plugins.map(v => v.onStart?.(man)))
    },
    async onParse(params: PluginParseParams) {
      for (const p of plugins) await p.onParse?.(params)
    },
    async onDefine(params: PluginDefineParams) {
      for (const p of plugins) await p.onDefine?.(params)
    },
    onConstruct(params: PluginConstructParams): void {
      plugins.forEach(p => p.onConstruct?.(params))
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
