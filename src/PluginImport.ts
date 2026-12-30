import type {
  Plugin,
  PluginParseParams,
  PluginConstructParams,
  QueryableRoot,
  ComponentBase,
  ComponentIdentity,
  ComponentManager,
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
import { componentOf, helpers, ROOT } from './helpers.ts'

export default {
  async onStart(man: ComponentManager) {
    // It is only added now, because it needs the component manager.
    helpers.$import = async function (ref: unknown) {
      const el = componentOf(this)
      if (isString(ref)) {
        return man.get(ref, el)
      }
      const isSlot = ref instanceof HTMLSlotElement
      const children = isSlot
        ? ref.assignedElements()
        : (ref instanceof HTMLTemplateElement ? ref.content : ref as ParentNode | undefined)?.children
      if (children) {
        const imported = importElements(
          man,
          // A copy, because the elements are removed while they are read.
          ArrayFrom(children),
          // What is given to the component from outside does not belong to its file.
          isSlot || el.contains(ref as Node) ? undefined : el,
        )
        loadLazyElements(man, el[ROOT])
        return imported
      }
    }
  },

  async onParse({man, def, frag}: PluginParseParams) {
    await importElements(man, ArrayFrom(frag.children), def)
  },

  onConstruct({man, root}: PluginConstructParams): void {
    observeMutations(root, el => loadLazyElements(man, el))
  },
} as Plugin

// Load the lazy components which are used by `root` or by the elements inside it.
const loadLazyElements = (man: ComponentManager, root: QueryableRoot) => {
  for (const el of [root as Element, ...queryAll(root, ':not(:defined)')]) {
    // The root can be a shadow root, which has no attributes.
    if (isElement(el)) {
      man.loadLazy(markupName(el))
    }
  }
}

const importElements = async (man: ComponentManager, elements: Element[], base?: ComponentBase): Promise<ImportComponentData[]> => {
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
