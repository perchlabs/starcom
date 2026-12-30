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

export default (plugins: Plugin[]): PluginManager  => {
  // Make the function which runs a lifecycle step of every plugin, which `pick` gives.  It is async for each plugin,
  // so that an error in one does not stop the others.
  const run = <K extends PluginCallbackKey>(pick: (p: Plugin) => PluginCallbacks[K] | undefined) =>
    (params: PluginCallbackParams, ...args: PluginCallbackArgs[K]) =>
      plugins.forEach(async p => pick(p)?.(params, ...args))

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

    onAttributeChanged: run(p => p.onAttributeChanged),
    onConnected: run(p => p.onConnected),
    onDisconnected: run(p => p.onDisconnected),
    // onFormAssociated: run(p => p.onFormAssociated),
    // onFormDisabled: run(p => p.onFormDisabled),
    // onFormReset: run(p => p.onFormReset),
    // onFormStateRestore: run(p => p.onFormStateRestore),
  }
}
