import type {
  ComponentManager,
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
  PropDefs,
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
  logWarn,
  attempt,
  isString,
  getAttr,
  toAttrText,
  writeAttr,
} from '../common.ts'
import {
  createComputed,
  createSignal as $signal,
  trigger as $trigger,
  untracked,
} from './store.ts'
import {
  ObjectDefineProperty,
  ObjectDescriptors,
  ObjectCreate,
} from '../common.ts'
import { makeContext } from './context.ts'
import { setBeforeConnect } from './utils.ts'
import { propsByComponent, registerProps } from './props.ts'
import { evaluate } from './expression.ts'
import { fetchHelpers } from './request.ts'
import { walkChildren } from './walk.ts'

// Proto and constructor constants.
const FunctionsIndex = Symbol()

//////////////////////////
// Instance constants.
//////////////////////////
const DataIndex = '$data'
const ContextIndex = Symbol()
// Of one connection, for `$effect`, because `connectedCallback` runs again when the element is put back.
const ConnectionIndex = Symbol()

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

    const propDefs = takeProps(params)
    registerProps(Com.def.name, propDefs)
    Upgrade[FunctionsIndex] = funcs

    // A name may be in it twice, because the browser only checks if it contains the name.
    Com[STATIC_OBSERVED_ATTRIBUTES] = Com[STATIC_OBSERVED_ATTRIBUTES].concat(ObjectKeys(propDefs))

    ObjectEntriesEach(propDefs, ([_kebab, [camel, convert]]) => {
      ObjectDefineProperty(proto, camel, {
        get() {
          return this[DataIndex]?.[camel]
        },
        set(value) {
          const data = this[DataIndex]
          if (data) {
            const next = convert(value)
            // The same object again means that it was changed in place, which the signal does not notice.
            if (Object(next) === next && next === untracked(() => data[camel])) {
              $trigger(() => data[camel])
            } else {
              data[camel] = next
            }
          } else {
            // Not connected yet, so keep it for `makeContextData`.
            // This allows programmatic creation of elements with assigned attributes
            // before they're connected, which would otherwise be ignored.
            setBeforeConnect(this, camel, value)
          }
        },
      })
    })

    ObjectAssign(proto, {
      $computed: <T>(fn: (prev?: T) => T) => createComputed(fn, '$computed'),
      $signal,
      $trigger,
      ...fetchHelpers,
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
    const def = propsByComponent[Com.def.name][kebab]

    if (data && def) {
      const [camel, convert, , toText] = def
      // Nothing changes when the attribute already matches, as when `.reflect` has just written it.  Its text
      // must not replace the real value.
      if (toText(untracked(() => data[camel])) !== newValue) {
        data[camel] = convert(newValue)
      }
    }
  },

  [CONNECTED]({Com, man, el, content}: UpgradedPluginCallbackParams) {
    let ctx = el[ContextIndex]
    if (ctx) {
      // It was removed and put back.  The data and the elements are still there.
      ctx.updateEffects()
    } else {
      ctx = makeContext(man, el, makeContextData(Com, el))
      ObjectAssign(el, {
        [ContextIndex]: ctx,
        [DataIndex]: ctx.data,
        $effect(fn: EffectFunc) { el[ConnectionIndex].effect(fn, '$effect') }
      })
      walkChildren(ctx, content)
      ObjectEntriesEach(propsByComponent[Com.def.name], ([kebab, [camel, , isReflected, toText]]) => {
        if (isReflected) {
          ctx.effect(() => writeAttr(el, kebab, toText(ctx.data[camel])), kebab)
        }
      })
    }
    el[ConnectionIndex] = ctx.scope()
  },

  [DISCONNECTED]({el}: UpgradedPluginCallbackParams) {
    el[ConnectionIndex]?.teardown()
    el[ContextIndex]?.updateEffects()
  },
} as Plugin

// Take the props out of the params of a component, which are all the directives on its `<param>` elements.  What is
// left is for other plugins.
const takeProps = (params: ComponentParams): PropDefs => {
  const propDefs: PropDefs = ObjectCreate(null)

  for (const dir of params) {
    const [exp, camel, mods, op, kebab, full] = dir

    if (op === '$' && kebab) {
      params.delete(dir)

      // A default cannot use the data or the functions of the component.  It is evaluated each time, so that
      // instances do not share one array or object.
      const getDefault = () => exp ? evaluate(exp) : ''
      const isJson = 'json' in mods
      let convert: (v: any) => any

      if ('flag' in mods) {
        if (exp) {
          logWarn(`<param> [${full}] flag default not allowed.`)
        }
        // Like a boolean attribute: any value is true, even '' or 'false'.
        // Only a missing attribute (null), or a property set to false, null or undefined, is false.
        convert = v => (v ?? false) !== false
      } else {
        // Only text is parsed, because `?` passes the value itself.  Invalid JSON is logged and gives the default.
        const parse = (v: any) => isJson && isString(v) ? attempt(() => JSON.parse(v), full) : v
        const toValue = (v: any) => parse(v) ?? getDefault()
        const toNumber = (v: any) => Number(toValue(v)) || 0
        convert = 'int' in mods
          ? v => Math.round(toNumber(v))
          : 'num' in mods ? toNumber : toValue
      }

      propDefs[kebab] = [
        camel!,
        convert,
        'reflect' in mods,
        isJson ? v => JSON.stringify(v) ?? null : toAttrText,
      ]
    }
  }

  return propDefs
}

const makeContextData = (
  {
    [FunctionsIndex]: funcs,
    def,
  }: UpgradeComponentConstructor,
  el: UpgradeComponent,
) => {
  const data: DataRecord = {...funcs}
  ObjectEntriesEach(propsByComponent[def.name], ([kebab, [camel, convert]]) => {
    // A property which was set before now is on the element itself, where it hides the one of the class.  It
    // wins over the attribute.
    data[camel] = convert(Object.hasOwn(el, camel) ? (el as DataRecord)[camel] : getAttr(el, kebab))
    delete (el as DataRecord)[camel]
  })
  return data
}

type FunctionRecord = Record<string, (...args: any[]) => any>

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
}

type UpgradedPluginCallbackParams = {
  Com: UpgradeComponentConstructor
  el: UpgradeComponent
  root: ShadowRoot
  content: DocumentFragment
  man: ComponentManager
}
