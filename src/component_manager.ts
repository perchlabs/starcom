import type {
  Plugin,

  RawComponent,
  RawComponentConstructor,
  WebComponent,
  ModuleExports,
  ComponentParams,
  ComponentBase,
  ComponentIdentity,
  WebComponentConstructor,
  PluginManager,
  ComponentManager,
  ComponentDef,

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
  safeNodeName,
  reComponentPath,
  hashContent,
  camelToKebab,
  logError,
  logWarn,
} from './common.ts'
import { getDirectives } from './directive.ts'
import plugMan from './plugin_manager.ts'

const AUTO_NAME_PREFIX = 'starcom'

// The URL of a base, or of the page without one.  An element is told apart by its type, because it can have a
// `path` parameter.
const baseURL = (base: ComponentBase = document.baseURI) =>
  isString(base) ? base : (isElement(base as Node) ? (base as WebComponent).constructor.def : base as ComponentDef).path

export default (pluginsRaw: Plugin[]) => {
  const plugins = plugMan(pluginsRaw)

  const idents: Record<string, Promise<ComponentDef>> = {}
  // The paths of lazy components by their name, until they are loaded.
  const lazy: Record<string, string> = {}

  const defineActual = (path: string, name: string, tpl: HTMLTemplateElement) => {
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

    async start() {
      if (document.readyState === 'loading') {
        await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve))
      }
      return plugins.start(man)
    },

    has(name: string): boolean {
      name = name.toLowerCase()
      return name in idents || !!customElements.get(name)
    },

    // Give the name and the path of a component.  `ref` is its URL, or only its name, which stands for a file next to
    // the base.  The base is normally the component which it is used in, and the page when there is none.
    resolve(ref: string, base?: ComponentBase): ComponentIdentity {
      const matches = reComponentPath.exec(ref)
      if (!matches) {
        throw Error(`Resolve '${ref}'`)
      }

      const [,name,,, postfix] = matches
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
      return idents[name] ??= defineActual(path, name, tpl)
    },

    // Give the component of a name or a URL, and download it first if needed.
    async get(ref: string, base?: ComponentBase) {
      try {
        const {name, path} = man.resolve(ref, base)
        const file = lazy[name] ?? path
        // Saved before the download finishes, so that other requests share it.
        return await (idents[name] ??= fetchTemplate(file).then(
          tpl => defineActual(file, name, tpl),
          e => {
            // Forget a failed download, so that a later request tries again.
            delete idents[name]
            throw e
          },
        ))
      } catch (e) {
        logError(e)
      }
    },
  }

  return man
}

const fetchTemplate = async (path: string): Promise<HTMLTemplateElement> => {
  const res = await fetch(path)
  if (!res.ok) {
    throwFetchError(path, `Status ${res.status}`)
  }
  if (!res.headers.get('Content-Type')?.startsWith('text/html')) {
    throwFetchError(path, 'Content-Type is not text/html')
  }
  const text = await res.text()
  if (/^\s*<!doctype/i.test(text)) {
    throwFetchError(path, 'Content started with <!DOCTYPE')
  }

  return createTemplate(text)
}

const throwFetchError = (path: string, reason: string): never => {
  throw new Error(`Component '${path}', ${reason}`)
}

const defineComponent = async (man: ComponentManager, plugins: PluginManager, def: ComponentDef) => {
  const {name, path, tpl} = def

  // Copy the fragment so that the original version will be available for printing.
  const frag = cloneTemplateContent(tpl)

  await plugins.parse({man, def, frag})

  const [Raw, exports, params] = await processFragment(path, frag)

  const modes: Record<string, string | undefined> = {}
  for (const dir of params) {
    const [exp, camel, , op] = dir

    if (op === '+' && camel) {
      params.delete(dir)
      modes[camel] = exp
    }
  }

  // For an option with two possible values.  Any other value would make every instance fail, so it gives the
  // default instead.
  const choose = <T extends string>(key: string, preset: T, other: T): T => {
    const value = modes[key]
    if (key in modes && value !== preset && value !== other) {
      logWarn(`<${name}> +${camelToKebab(key)} must be "${preset}" or "${other}"`)
    }
    return value === other ? other : preset
  }

  const Com = createComponentConstructor(
    man,
    plugins,
    def,
    Raw,
    frag,
    {
      mode: choose<ShadowRootMode>('mode', 'closed', 'open'),
      slotAssignment: choose<SlotAssignmentMode>('slotAssignment', 'named', 'manual'),
      delegatesFocus: 'delegatesFocus' in modes,
    },
    'internals' in modes,
  )

  await plugins.define({man, Com, Raw, frag, exports, params})
  customElements.define(name, Com, {
    extends: modes.extends,
  })

  return def
}

const processFragment = async (path: string, frag: DocumentFragment): Promise<ParsedFragment> => {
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
    default: Raw = class extends HTMLElement implements RawComponent {},
    ...exports
  } = module as {default: RawComponentConstructor} & ModuleExports

  const paramArr = ArrayFrom(frag.children)
    .filter(el => safeNodeName(el) === 'param')
    .flatMap(el => {
      el.remove()
      return getDirectives(el)
    })

  return [Raw, exports, new Set(paramArr)]
}

const createComponentConstructor = (
  man: ComponentManager,
  plugins: PluginManager,
  def: ComponentDef,
  Raw: RawComponentConstructor,
  frag: DocumentFragment,
  shadowRootOpts: ShadowRootInit,
  hasInternals: boolean,
): WebComponentConstructor => {
  const Com = class extends Raw implements WebComponent {
    // Only a type, because TypeScript gives every class a plain `Function` here.  The brackets are needed, as
    // without them it would be the constructor method.
    declare ['constructor']: WebComponentConstructor

    static [STATIC_OBSERVED_ATTRIBUTES] = Raw[STATIC_OBSERVED_ATTRIBUTES] ?? []

    static def = def

    #live = false
    #content = frag.cloneNode(true) as DocumentFragment
    _root = this.attachShadow(shadowRootOpts)
    _internals = hasInternals ? this.attachInternals() : undefined

    constructor() {
      super()

      plugins.construct(this.#params)
    }

    async [ATTRIBUTE_CHANGED](...params: Parameters<AttributeChangedCallback>) {
      plugins[ATTRIBUTE_CHANGED](this.#params, ...params)
      await super[ATTRIBUTE_CHANGED]?.(...params)
    }

    async [CONNECTED]() {
      if (!this.#live) {
        this.#live = true
        plugins[CONNECTED](this.#params)
        // Add the content after the plugins have set up its directives.  Adding it connects the child
        // components, which then already have the values passed to them with `?`.  When the element is put
        // back after a removal, the content is already in place and this adds nothing.
        this._root.append(this.#content)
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
        plugins[DISCONNECTED](this.#params)
        await super[DISCONNECTED]?.()
      }
    }

    // async [FORM_ASSOCIATED](...params: Parameters<FormAssociatedCallback>) {
    //   plugins[FORM_ASSOCIATED](this.#params, ...params)
    //   await super[FORM_ASSOCIATED]?.(...params)
    // }

    // async [FORM_DISABLED](...params: Parameters<FormDisabledCallback>) {
    //   plugins[FORM_DISABLED](this.#params, ...params)
    //   await super[FORM_DISABLED]?.(...params)
    // }

    // async [FORM_RESET]() {
    //   plugins[FORM_RESET](this.#params)
    //   await super[FORM_RESET]?.()
    // }

    // async [FORM_STATE_RESTORE](...params: Parameters<FormStateRestoreCallback>) {
    //   plugins[FORM_STATE_RESTORE](this.#params, ...params)
    //   await super[FORM_STATE_RESTORE]?.(...params)
    // }

    get #params(): PluginCallbackParams {
      return {
        Com,
        Raw,
        man,
        el: this,
        root: this._root,
        content: this.#content,
      }
    }
  }
  return Com
}

type ParsedFragment = [
  Raw: RawComponentConstructor,
  exports: ModuleExports,
  params: ComponentParams,
]
