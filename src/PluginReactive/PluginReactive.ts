import type {
  WebComponent,
  WebComponentConstructor,
  Plugin,
  PluginDefineParams,
  ComponentParams,
  DataRecord,
  DirectiveDef,
  ModFlag,
  // AttributeChangedCallback,
  // ConnectedCallback,
  // DisconnectedCallback,
} from '../reference.ts'
import type {
  Context,
  EffectFunc,
  PropDefs,
} from './reference.ts'
import {
  STATIC_OBSERVED_ATTRIBUTES,
} from '../reference.ts'
import {
  ObjectAssign,
  ObjectKeys,
  ObjectEntriesEach,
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
  reset as $reset,
  trigger as $trigger,
  untracked,
} from '../store.ts'
import {
  ObjectDefineProperty,
  ObjectCreate,
  ObjectHasOwn,
} from '../common.ts'
import { makeContext } from './context.ts'
import { setBeforeConnect } from './utils.ts'
import { propsByComponent, registerProps } from './props.ts'
import { evaluate } from './expression.ts'
import { DATA, helpers, hostOf } from '../helpers.ts'
import { walkChildren } from './walk.ts'

//////////////////////////
// Instance constants.
//////////////////////////
const CONTEXT_KEY = Symbol()
// Of one connection, for `$effect`, because `connectedCallback` runs again when the element is put back.
const CONNECTION_KEY = Symbol()

ObjectAssign(helpers, {
  $computed: <T>(fn: (prev?: T) => T) => createComputed(fn, '$computed'),
  $signal,
  $reset,
  $trigger,
  $effect(fn: EffectFunc) { hostOf(this)[CONNECTION_KEY].effect(fn, '$effect') },
})

export default {
  async onDefine({Com, params}: PluginDefineParams) {
    const Upgrade = Com as UpgradeComponentConstructor
    const proto = Upgrade.prototype

    const propDefs = takeProps(params)
    registerProps(Com.def.name, propDefs)

    // A name may be in it twice, because the browser only checks if it contains the name.
    Com[STATIC_OBSERVED_ATTRIBUTES] = Com[STATIC_OBSERVED_ATTRIBUTES].concat(ObjectKeys(propDefs))

    ObjectEntriesEach(propDefs, ([_kebab, [camel, toProp]]) => {
      ObjectDefineProperty(proto, camel, {
        get() {
          return this[DATA]?.[camel]
        },
        set(value) {
          const data = this[DATA]
          if (this[CONTEXT_KEY]) {
            const next = toProp(value)
            // The same object again means that it was changed in place, which the signal does not notice.
            if (Object(next) === next && next === untracked(() => data[camel])) {
              $trigger(() => data[camel])
            } else {
              data[camel] = next
            }
          } else {
            // Not connected yet, so keep it for `onConnected`.
            // This allows programmatic creation of elements with assigned props
            // before they're connected, which would otherwise be ignored.
            setBeforeConnect(this, camel, value)
          }
        },
      })
    })
  },

  onAttributeChanged(
    {Com, el}: UpgradedPluginCallbackParams,
    kebab: string,
    _oldValue: string | null,
    newValue: string | null,
  ) {
    const data = el[DATA]
    // The component class may also observe attributes which do not belong to a prop.
    const def = propsByComponent[Com.def.name][kebab]

    if (el[CONTEXT_KEY] && def) {
      const [camel, toProp, toAttr] = def
      // Nothing changes when the attribute already matches, as when `.reflect` has just written it.  Its text
      // must not replace the real value.
      if (toAttr(untracked(() => data[camel])) !== newValue) {
        data[camel] = toProp(newValue)
      }
    }
  },

  onConnected({Com, el, content, vars}: UpgradedPluginCallbackParams) {
    let ctx = el[CONTEXT_KEY]
    if (ctx) {
      // It was removed and put back.  The data and the elements are still there.
      ctx.updateEffects()
    } else {
      const props = propsByComponent[Com.def.name]
      // A prop replaces a function of the same name.
      ObjectEntriesEach(props, ([kebab, [camel, toProp]]) => {
        // A property which was set before now is on the element itself, where it hides the one of the class.  It
        // wins over the attribute.
        vars[camel] = toProp(ObjectHasOwn(el, camel) ? (el as DataRecord)[camel] : getAttr(el, kebab))
        delete (el as DataRecord)[camel]
      })
      ctx = makeContext(el, vars, el[DATA])
      el[CONTEXT_KEY] = ctx
      walkChildren(ctx, content)
      ObjectEntriesEach(props, ([kebab, [camel, , toAttr, isReflected]]) => {
        if (isReflected) {
          ctx.effect(() => writeAttr(el, kebab, toAttr(ctx.data[camel])), kebab)
        }
      })
    }
    el[CONNECTION_KEY] = ctx.scope()
  },

  onDisconnected({el}: UpgradedPluginCallbackParams) {
    el[CONNECTION_KEY]?.teardown()
    el[CONTEXT_KEY]?.updateEffects()
  },
} as Plugin

// How the attribute of a prop is read.
type PropMods = {
  flag?: ModFlag
  int?: ModFlag
  num?: ModFlag
  json?: ModFlag
  // Also write the prop to its attribute.
  reflect?: ModFlag
}

// Take the props out of the params of a component, which are all the directives on its `<param>` elements.  What is
// left is for other plugins.
const takeProps = (params: ComponentParams): PropDefs => {
  const propDefs: PropDefs = ObjectCreate(null)

  for (const dir of params) {
    const [exp, mods, full, camel, kebab, op]: DirectiveDef<PropMods> = dir

    if (op === '$' && kebab) {
      params.delete(dir)

      // A default cannot use the data or the functions of the component.  It is evaluated each time, so that
      // instances do not share one array or object.
      const getDefault = () => exp ? evaluate(exp) : ''
      const isJson = mods.json
      let toProp: (v: any) => any

      if (mods.flag) {
        if (exp) {
          logWarn(`<param> [${full}] flag default not allowed.`)
        }
        // Like a boolean attribute: any value is true, even '' or 'false'.
        // Only a missing attribute (null), or a property set to false, null or undefined, is false.
        toProp = v => (v ?? false) !== false
      } else {
        // Only text is parsed, because `?` passes the value itself.  Invalid JSON is logged and gives the default.
        const parse = (v: any) => isJson && isString(v) ? attempt(() => JSON.parse(v), full) : v
        const toValue = (v: any) => parse(v) ?? getDefault()
        const toNumber = (v: any) => Number(toValue(v)) || 0
        toProp = mods.int
          ? v => Math.round(toNumber(v))
          : mods.num ? toNumber : toValue
      }

      propDefs[kebab] = [
        camel,
        toProp,
        isJson ? v => JSON.stringify(v) ?? null : toAttrText,
        !!mods.reflect,
      ]
    }
  }

  return propDefs
}

interface UpgradeComponent extends WebComponent {
  [CONTEXT_KEY]: Context
  [CONNECTION_KEY]: Context
}

interface UpgradeComponentConstructor extends WebComponentConstructor {
  new (...args: any[]): UpgradeComponent
}

type UpgradedPluginCallbackParams = {
  Com: UpgradeComponentConstructor
  el: UpgradeComponent
  root: ShadowRoot
  content: DocumentFragment
  vars: DataRecord
}
