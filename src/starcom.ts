import start from './component_manager.ts'
import pluginDOM from './PluginDOM.ts'
import pluginRelative from './PluginRelative.ts'
import pluginImport from './PluginImport.ts'
import pluginStyle from './PluginStyle.ts'
import pluginReactive from './PluginReactive'

start([
  // Before the others, because they use the paths which it replaces.
  pluginRelative,
  pluginDOM,
  pluginStyle,
  pluginReactive,
  pluginImport,
])
