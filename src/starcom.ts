import start from './component_manager.ts'
import pluginDOM from './PluginDOM.ts'
import pluginRelative from './PluginRelative.ts'
import pluginImport from './PluginImport.ts'
import pluginStyle from './PluginStyle.ts'
import pluginReactive from './PluginReactive'

start([
  pluginDOM,
  pluginRelative,
  pluginStyle,
  pluginReactive,
  pluginImport,
])
