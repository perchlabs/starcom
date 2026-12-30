import type {
  Plugin,

  RawComponentConstructor,
  WebComponent,
  ModuleExports,
  ComponentBase,
  ComponentIdentity,
  WebComponentConstructor,
  PluginManager,
  ComponentManager,
  ComponentDef,
  DataRecord,

  PluginCallbackParams,
  AttributeChangedCallback,
  // FormAssociatedCallback,
  // FormDisabledCallback,
  // FormStateRestoreCallback,
} from './reference.ts'
import {
  FILE_POSTFIX,

  ATTRIBUTE_CHANGED,
  CONNECTED,
  CONNECTED_MOVE,
  DISCONNECTED,
  // FORM_ASSOCIATED,
  // FORM_DISABLED,
  // FORM_RESET,
  // FORM_STATE_RESTORE,
  STATIC_OBSERVED_ATTRIBUTES,
} from './reference.ts'
import {
  ArrayFrom,
  createTemplate,
  isElement,
  isString,
  cloneTemplateContent,
  lowerNodeName,
  reComponentPath,
  hashContent,
  camelToKebab,
  listen,
  logError,
  logWarn,
  ObjectAssign,
  ObjectEntriesEach,
  ObjectCreate,
} from './common.ts'
import { DATA, helpers, HOST, INTERNALS, noData, ROOT } from './helpers.ts'
import { getDirectives } from './directive.ts'
import plugMan from './plugin_manager.ts'

const AUTO_NAME_PREFIX = 'starcom'

// The URL of a base, or of the page without one.  An element is told apart by its type, because it can have a
// `path` prop.
const baseURL = (base: ComponentBase = document.baseURI) =>
  isString(base) ? base : (isElement(base as Node) ? (base as WebComponent).constructor.def : base as ComponentDef).path

// Create the component manager, and start the plugins once the page is read.
export default async (pluginsRaw: Plugin[]) => {
  const plugins = plugMan(pluginsRaw)

  const defs: Record<string, Promise<ComponentDef>> = {}
  // The paths of lazy components by their name, until they are loaded.
  const lazy: Record<string, string> = {}

  const defineNow = (path: string, name: string, tpl: HTMLTemplateElement) => {
    delete lazy[name]
    return defineComponent(man, plugins, {path, name, tpl})
  }

  const man: ComponentManager = {
    // Remember where a lazy component is, for when it is used.
    defer({name, path}: ComponentIdentity) {
      lazy[name] = path
    },

    // Load a component if it is a lazy one.
    loadLazy(name: string) {
      if (lazy[name]) {
        man.get(name)
      }
    },

    // The name must be in lower case, as `resolve` gives it.
    has(name: string): boolean {
      return name in defs || !!customElements.get(name)
    },

    // Give the name and the path of a component.  `ref` is its URL, or only its name, which stands for a file next to
    // the base.  The base is normally the component which it is used in, and the page when there is none.
    resolve(ref: string, base?: ComponentBase): ComponentIdentity {
      const matches = reComponentPath.exec(ref)
      if (!matches) {
        throw Error(`Resolve '${ref}'`)
      }

      const [,name,, postfix] = matches
      // `/my-component` is `/my-component.html`, and `/my-component/` is `/my-component/my-component.html`.
      if (postfix !== FILE_POSTFIX) {
        ref += (postfix ? name : '') + FILE_POSTFIX
      }

      return {
        name: name.toLowerCase(),
        // `import.meta.resolve` alone would use the location of this script.  It is needed for import maps, which
        // only apply to a URL with a folder, such as `@com/my-component`.
        path: import.meta.resolve(/^([./]|[^/]*$)/.test(ref) ? new URL(ref, baseURL(base)).href : ref),
      }
    },

    // Define a component from a template.  `ref` is what `*com` contains: a name, a URL or nothing.  With a URL the
    // component is the same as if it was loaded from that file, so a server can include (inline) it in the page.
    async define(tpl: HTMLTemplateElement, ref?: string | null, base?: ComponentBase) {
      const {name, path} = ref ? man.resolve(ref, base) : {
        // Without a name, one is made from a hash of the contents and the folder path, because the same contents can import other
        // files in another folder.
        name: `${AUTO_NAME_PREFIX}-${hashContent((base ? new URL('.', baseURL(base)) : '') + tpl.innerHTML)}`,
        path: baseURL(base),
      }
      return defs[name] ??= defineNow(path, name, tpl)
    },

    // Give the component of a name or a URL, and download it first if needed.
    async get(ref: string, base?: ComponentBase) {
      try {
        const {name, path} = man.resolve(ref, base)
        const file = lazy[name] ?? path
        // Saved before the download finishes, so that other requests share it.
        return await (defs[name] ??= fetchTemplate(file).then(
          tpl => defineNow(file, name, tpl),
          e => {
            // Forget a failed download, so that a later request tries again.
            delete defs[name]
            throw e
          },
        ))
      } catch (e) {
        logError(e)
      }
    },
  }

  if (document.readyState === 'loading') {
    await new Promise(resolve => listen(document, 'DOMContentLoaded', resolve))
  }
  plugins.onStart(man)
}

const fetchTemplate = async (path: string): Promise<HTMLTemplateElement> => {
  const res = await fetch(path)
  let text = ''
  // Why the file cannot be used, if so.  The content is only read when the rest is right.
  const reason =
    !res.ok ? `Status ${res.status}` :
    !res.headers.get('Content-Type')?.startsWith('text/html') ? 'Content-Type is not text/html' :
    /^\s*<!doctype/i.test(text = await res.text()) ? 'Content started with <!DOCTYPE' :
    ''
  if (reason) {
    throw Error(`Component '${path}', ${reason}`)
  }

  return createTemplate(text)
}

const defineComponent = async (man: ComponentManager, plugins: PluginManager, def: ComponentDef) => {
  const {name, path, tpl} = def

  // Copy the fragment so that the original version will be available for printing.
  const frag = cloneTemplateContent(tpl)

  await plugins.onParse({man, def, frag})

  const script = frag.querySelector('script')
  script?.remove()

  const blobURL = URL.createObjectURL(
    // Overwrite the path that paths are resolved against within this module.
    new Blob([
      `import.meta.url=${JSON.stringify(path)};\n`,
      script?.text ?? '',
    ], {type: 'text/javascript'})
  )
  const module = await import(
    /* @vite-ignore */
    blobURL
  )
  URL.revokeObjectURL(blobURL)

  const {
    default: Raw = class extends HTMLElement {} as RawComponentConstructor,
    ...exports
  } = module as {default: RawComponentConstructor} & ModuleExports

  const paramArr = ArrayFrom(frag.children)
    .filter(el => lowerNodeName(el) === 'param')
    .flatMap(el => {
      el.remove()
      return getDirectives(el)
    })

  const params = new Set(paramArr)

  const options: Record<string, string | undefined> = {}
  for (const dir of params) {
    const [exp, , , camel, , op] = dir

    if (op === '+' && camel) {
      params.delete(dir)
      options[camel] = exp
    }
  }

  // For an option with two possible values.  Any other value would make every instance fail, so it gives the
  // default instead.
  const choose = <T extends string>(key: string, preset: T, other: T): T => {
    const value = options[key]
    if (key in options && value !== preset && value !== other) {
      logWarn(`<${name}> +${camelToKebab(key)} must be "${preset}" or "${other}"`)
    }
    return value === other ? other : preset
  }

  const shadowRootOpts: ShadowRootInit = {
    mode: choose<ShadowRootMode>('mode', 'closed', 'open'),
    slotAssignment: choose<SlotAssignmentMode>('slotAssignment', 'named', 'manual'),
    delegatesFocus: 'delegatesFocus' in options,
  }

  const Com = class extends Raw implements WebComponent {
    // Only a type, because TypeScript gives every class a plain `Function` here.  The brackets are needed, as
    // without them it would be the constructor method.
    declare ['constructor']: WebComponentConstructor

    static [STATIC_OBSERVED_ATTRIBUTES] = Raw[STATIC_OBSERVED_ATTRIBUTES] ?? []

    static def = def

    #live = false
    #content = frag.cloneNode(true) as DocumentFragment
    readonly [ROOT] = this.attachShadow(shadowRootOpts)
    readonly [INTERNALS] = 'internals' in options ? this.attachInternals() : undefined
    // The variables at the top of the component.  They are only added once it connects.
    readonly [DATA]: DataRecord = ObjectCreate(noData, {[HOST]: {value: this}})
    $data = this[DATA]

    constructor() {
      super()

      plugins.onConstruct(this.#pluginParams)
    }

    async [ATTRIBUTE_CHANGED](...args: Parameters<AttributeChangedCallback>) {
      plugins.onAttributeChanged(this.#pluginParams, ...args)
      await super[ATTRIBUTE_CHANGED]?.(...args)
    }

    async [CONNECTED]() {
      if (!this.#live) {
        this.#live = true
        plugins.onConnected(this.#pluginParams)
        // Add the content after the plugins have set up its directives.  Adding it connects the child
        // components, which then already have the values passed to them with `?`.  When the element is put
        // back after a removal, the content is already in place and this adds nothing.
        this[ROOT].append(this.#content)
        await super[CONNECTED]?.()
      } else {
        // A browser with `moveBefore` calls this itself when the component has one.
        await super[CONNECTED_MOVE]?.()
      }
    }

    // An element which is moved is already connected again at this point, so nothing has to stop.
    async [DISCONNECTED]() {
      if (!this.isConnected) {
        this.#live = false
        plugins.onDisconnected(this.#pluginParams)
        await super[DISCONNECTED]?.()
      }
    }

    // async [FORM_ASSOCIATED](...args: Parameters<FormAssociatedCallback>) {
    //   plugins.onFormAssociated(this.#pluginParams, ...args)
    //   await super[FORM_ASSOCIATED]?.(...args)
    // }

    // async [FORM_DISABLED](...args: Parameters<FormDisabledCallback>) {
    //   plugins.onFormDisabled(this.#pluginParams, ...args)
    //   await super[FORM_DISABLED]?.(...args)
    // }

    // async [FORM_RESET]() {
    //   plugins.onFormReset(this.#pluginParams)
    //   await super[FORM_RESET]?.()
    // }

    // async [FORM_STATE_RESTORE](...args: Parameters<FormStateRestoreCallback>) {
    //   plugins.onFormStateRestore(this.#pluginParams, ...args)
    //   await super[FORM_STATE_RESTORE]?.(...args)
    // }

    get #pluginParams(): PluginCallbackParams {
      return {
        Com,
        man,
        el: this,
        root: this[ROOT],
        content: this.#content,
      }
    }
  }

  // What the script exports belongs to the class, as its own methods do.
  ObjectAssign(Raw.prototype, exports)
  await plugins.onDefine({man, Com, Raw, frag, params})
  // After the plugins have read the functions of the component, which can replace a helper.
  ObjectEntriesEach(helpers, ([name, fn]) => (Raw.prototype as DataRecord)[name] ??= fn)
  customElements.define(name, Com, {
    extends: options.extends,
  })

  return def
}
