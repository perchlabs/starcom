import type {
  ComponentManager,
  RawComponentConstructor,
  WebComponent,
  WebComponentConstructor,
  Plugin,
  PluginDefineParams,
  PluginCallbackBuilderParams,
  ComponentParams,
  // AttributeChangedCallback,
  // ConnectedCallback,
  // DisconnectedCallback,
} from '../reference.ts'
import type {
  Context,
  DataRecord,
  EffectFunc,
} from './reference.ts'
import {
  ATTRIBUTE_CHANGED,
  CONNECTED,
  DISCONNECTED,
  STATIC_OBSERVED_ATTRIBUTES,
} from '../reference.ts'
import {
  isFunction,
  ArrayFrom,
  ObjectAssign,
  ObjectKeys,
  ObjectEntriesEach,
  isUserKey,
  uniqueArr,
  logWarn,
  attempt,
} from '../common.ts'
import {
  computed as $computed,
  signal as $signal,
  trigger as $trigger,
} from './alien-signals'
import {
  ObjectDefineProperty,
} from '../common.ts'
import { createContext } from './context.ts'
import { evaluate } from './expression.ts'
import { walkChildren } from './walk.ts'

// Proto and constructor constants.
const FunctionsIndex = Symbol()
const PropsIndex = Symbol()
// Instance constants.
const ContextIndex = Symbol()
const DataIndex = '$data'

// const PROP_REFLECT_DEFAULT = true

export default {
  async define({Com, Raw, params}: PluginDefineParams) {
    const Upgrade = Com as UpgradeComponentConstructor
    const proto = Upgrade.prototype
    const rawProto = Raw.prototype

    // From user custom prototype.
    const funcs: FunctionRecord = {}
    // Descriptors are used because reading a getter here would run it without an element.
    ObjectEntriesEach(Object.getOwnPropertyDescriptors(rawProto), ([k, {value}]) => {
      if (isUserKey(k) && isFunction(value)) {
        funcs[k] = value
      }
    })

    const propDefs = parseParams(funcs, params)
    ObjectAssign(Upgrade, {
      [FunctionsIndex]: funcs,
      [PropsIndex]: propDefs,
    })

    Com[STATIC_OBSERVED_ATTRIBUTES] = uniqueArr(
      Com[STATIC_OBSERVED_ATTRIBUTES],
      ObjectKeys(propDefs),
    )

    ObjectEntriesEach(propDefs, ([_kebab, [camel, pipe]]) => {
      ObjectDefineProperty(proto, camel, {
        get() {
          return this[DataIndex][camel]
        },
        set(newValue) {
          this[DataIndex][camel] = pipe(newValue)
        },
        // set(newValue) {
        //   if (propDefs[k].reflect) {
        //     this.setAttribute(k, newValue)
        //   } else {
        //     this[DataIndex][k] = pipe(newValue)
        //   }
        // },
      })

    })

    ObjectAssign(proto, {
      $computed: <T>(fn: (prev?: T) => T) => $computed(prev => attempt(() => fn(prev as T), '$computed')),
      $signal,
      $trigger,
    })
  },

  [ATTRIBUTE_CHANGED]({Com, el}: UpgradedPluginCallbackBuilderParams) {
    const {[PropsIndex]: propDefs} = Com

    return (kebab: string, _oldValue: string | null, newValue: string | null) => {
      const data = (el as UpgradeComponent)[DataIndex]
      // The component class may also observe attributes which are not a `<param>`.
      const def = propDefs[kebab]

      if (data && def) {
        const [camel, pipe] = def
        data[camel] = pipe(newValue)
      }
    }
  },

  [CONNECTED]({Com, man, el, root, content}: UpgradedPluginCallbackBuilderParams) {
    return () => {
      const ctx = createContext(man, el, root, makeContextData(Com, el))
      ObjectAssign(el, {
        [ContextIndex]: ctx,
        get [DataIndex]() { return ctx.data },
        $effect(fn: EffectFunc) { ctx.effect(fn, '$effect') }
      })

      // The content moves to the root after the first connect, so look there if the element was removed and
      // put back.
      walkChildren(ctx, root.hasChildNodes() ? root : content)
    }
  },

  [DISCONNECTED]({el}: PluginCallbackBuilderParams) {
    return () => (el as UpgradeComponent)[ContextIndex]?.teardown()
  },
} as Plugin

const parseParams = (funcs: FunctionRecord, params: ComponentParams): PropDefs => {
  const propDefs: PropDefs = {}

  for (const dir of ArrayFrom(params)) {
    const [exp, camel, mods, op, kebab] = dir

    if (op === '$' && kebab && camel) {
      params.delete(dir)

      const eVal = exp ? evaluate(exp, {}, funcs) : undefined
      let pipe: (v: any) => any

      if (mods.has('int')) {
        pipe = v => Math.round(Number(v ?? eVal) || 0)
      } else if (mods.has('bool')) {
        if (exp) {
          logWarn(`bool parameter '${camel}' cannot have default value`)
        }
        pipe = v => v != null
      } else {
        pipe = isFunction(eVal) ? eVal : v => v ?? eVal
      }

      propDefs[kebab] = [camel, pipe]
    }
  }

  return propDefs
}

const makeContextData = (
  {
    [FunctionsIndex]: funcs,
    [PropsIndex]: propDefs,
  }: UpgradeComponentConstructor,
  el: UpgradeComponent,
) => {
  const data: DataRecord = {...funcs}
  ObjectEntriesEach(propDefs, ([kebab, [camel, pipe]]) => {
    data[camel] = pipe(el.getAttribute(kebab))
  })
  return data
}

type FunctionRecord = Record<string, (...args: any[]) => any>

type PropDefs = Record<string, PropDef>
type PropDef = [
  camel: string,
  pipe: (v: string | null) => any,
]

interface UpgradeComponent extends WebComponent {
  [ContextIndex]: Context
  [DataIndex]: DataRecord
  $computed: () => any
  $effect: (fn: EffectFunc) => any
  $signal: () => any
  $trigger: () => any
}

interface UpgradeComponentConstructor extends WebComponentConstructor {
  new (...args: any[]): UpgradeComponent
  [FunctionsIndex]: FunctionRecord
  [PropsIndex]: PropDefs
}

type UpgradedPluginCallbackBuilderParams = {
  Com: UpgradeComponentConstructor
  Raw: RawComponentConstructor
  el: UpgradeComponent
  root: ShadowRoot
  content: DocumentFragment
  man: ComponentManager
}
