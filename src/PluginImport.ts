import type {
  Plugin,
  PluginParseParams,
  PluginCallbackParams,
  QueryableRoot,
  ComponentBase,
  ComponentIdentity,
  WebComponent,
} from './reference.ts'
import {
  isElement,
  isString,
  attempt,
  ArrayFrom,
  ObjectFromEntries,
  lowerNodeName,
  markupName,
  queryAll,
  attributeEntries,
  observeMutations,
  getAttr,
} from './common.ts'
import { man } from './component_manager.ts'
import { helpers, hostOf, ROOT } from './helpers.ts'

helpers.$import = async function (ref: unknown) {
  const el = hostOf(this)
  if (isString(ref)) {
    return man.get(ref, el)
  }
  const isSlot = ref instanceof HTMLSlotElement
  const children = isSlot
    ? ref.assignedElements()
    : (ref instanceof HTMLTemplateElement ? ref.content : ref as ParentNode | undefined)?.children
  if (children) {
    const imported = importElements(
      // A copy, because the elements are removed while they are read.
      ArrayFrom(children),
      // What is given to the component from outside belongs to the component which has this one in its template, or to the
      // page.  The brackets keep the name of the browser's `host`, which the build would shorten.
      isSlot || el.contains(ref as Node)
        ? ((el.getRootNode() as ShadowRoot)['host'] as WebComponent | undefined)?.constructor.def
        : el,
    )
    loadLazyElements(el[ROOT])
    return imported
  }
}

export default {
  async onParse({def, frag}: PluginParseParams) {
    await importElements(ArrayFrom(frag.children), def)
  },

  onConstruct({root}: PluginCallbackParams): void {
    observeMutations(root, loadLazyElements)
  },
} as Plugin

// Load the lazy components which are used by `root` or by the elements inside it.
const loadLazyElements = (root: QueryableRoot) => {
  for (const el of [root as Element, ...queryAll(root, ':not(:defined)')]) {
    // The root can be a shadow root, which has no attributes.
    if (isElement(el)) {
      man.loadLazy(markupName(el))
    }
  }
}

const importElements = async (elements: Element[], base?: ComponentBase): Promise<ImportComponentData[]> => {
  let urlPrefix = ''
  let lazy = false

  return elements.flatMap(el => {
    switch (lowerNodeName(el)) {
      case 'base':
        el.remove()
        urlPrefix = getAttr(el, 'href') ?? ''
        lazy = el.hasAttribute('lazy')
        break
      case 'source':
        el.remove()
        const src = getAttr(el, 'src')
        // One which cannot be resolved is logged and left out.  It must not stop the others, or the component they are in.
        const ident = src && attempt(() => man.resolve(urlPrefix + src, base), '<source>') as ComponentIdentity | undefined
        if (ident) {
          const {name, path} = ident

          if (!man.has(name)) {
            if (lazy || el.hasAttribute('lazy')) {
              man.defer(ident)
            } else {
              man.get(path)
            }
          }

          return {
            ident,
            attributes: ObjectFromEntries(attributeEntries(el))
          }
        }
    }

    return []
  })
}

type ImportComponentData = {
  attributes: Record<string, string | null>,
  ident: ComponentIdentity,
}
