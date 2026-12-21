import type {
  ComponentManager,
  RawComponentConstructor,
  WebComponent,
  WebComponentConstructor,
  Plugin,
  PluginDefineParams,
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
  ObjectAssign,
  ObjectKeys,
  ObjectEntriesEach,
  isUserKey,
  uniqueArr,
  logWarn,
  getAttr,
} from '../common.ts'
import {
  createComputed,
  createSignal as $signal,
  trigger as $trigger,
} from './store.ts'
import {
  ObjectDefineProperty,
  ObjectDescriptors,
} from '../common.ts'
import { createRootContext } from './context.ts'
import { evaluate } from './expression.ts'
import { walkChildren } from './walk.ts'

// Proto and constructor constants.
const FunctionsIndex = Symbol()
const PropsIndex = Symbol()

//////////////////////////
// Instance constants.
//////////////////////////
const DataIndex = '$data'
const ContextIndex = Symbol()
// Of one connection, for `$effect`, because `connectedCallback` runs again when the element is put back.
const ConnectionIndex = Symbol()

// const PROP_REFLECT_DEFAULT = true

export default {
  async define({Com, Raw, params}: PluginDefineParams) {
    const Upgrade = Com as UpgradeComponentConstructor
    const proto = Upgrade.prototype
    const rawProto = Raw.prototype

    // From user custom prototype.
    const funcs: FunctionRecord = {}
    // Descriptors are used because reading a getter here would run it without an element.
    ObjectEntriesEach(ObjectDescriptors(rawProto), ([k, {value}]) => {
      if (isUserKey(k) && isFunction(value)) {
        funcs[k] = value
      }
    })

    const propDefs = parseParams(params)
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
      $computed: <T>(fn: (prev?: T) => T) => createComputed(fn, '$computed'),
      $signal,
      $trigger,
    })
  },

  [ATTRIBUTE_CHANGED](
    {Com, el}: UpgradedPluginCallbackParams,
    kebab: string,
    _oldValue: string | null,
    newValue: string | null,
  ) {
    const data = el[DataIndex]
    // The component class may also observe attributes which are not a `<param>`.
    const def = Com[PropsIndex][kebab]

    if (data && def) {
      const [camel, pipe] = def
      data[camel] = pipe(newValue)
    }
  },

  [CONNECTED]({Com, man, el, content}: UpgradedPluginCallbackParams) {
    let ctx = el[ContextIndex]
    if (ctx) {
      // It was removed and put back.  The data and the elements are still there.
      ctx.checkConnection()
    } else {
      ctx = createRootContext(man, el, makeContextData(Com, el))
      ObjectAssign(el, {
        [ContextIndex]: ctx,
        [DataIndex]: ctx.data,
        $effect(fn: EffectFunc) { el[ConnectionIndex].effect(fn, '$effect') }
      })
      walkChildren(ctx, content)
    }
    el[ConnectionIndex] = ctx.scope()
  },

  [DISCONNECTED]({el}: UpgradedPluginCallbackParams) {
    el[ConnectionIndex]?.teardown()
    el[ContextIndex]?.checkConnection()
  },
} as Plugin

const parseParams = (params: ComponentParams): PropDefs => {
  const propDefs: PropDefs = {}

  for (const dir of params) {
    const [exp, camel, mods, op, kebab, full] = dir

    if (op === '$' && kebab) {
      params.delete(dir)

      // A default is a simple value, so it cannot use the data or the functions of the component.
      let pipe: (v: any) => any

      if ('bool' in mods) {
        if (exp) {
          logWarn(`<param> [${full}] bool default not allowed.`)
        }
        // Like a boolean attribute: any value is true, even '' or 'false'.
        // Only a missing attribute (null), or a property set to false, null or undefined, is false.
        pipe = v => (v ?? false) !== false
      } else {
        const eVal = exp ? evaluate(exp, {}) : ''
        pipe = 'int' in mods
          ? v => Math.round(Number(v ?? eVal) || 0)
          : v => v ?? `${eVal}`
      } 

      propDefs[kebab] = [camel!, pipe]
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
    data[camel] = pipe(getAttr(el, kebab))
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
  [ConnectionIndex]: Context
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

type UpgradedPluginCallbackParams = {
  Com: UpgradeComponentConstructor
  Raw: RawComponentConstructor
  el: UpgradeComponent
  root: ShadowRoot
  content: DocumentFragment
  man: ComponentManager
}
