import type {
  WebComponent,
  Plugin,
  PluginParseParams,
  PluginConstructParams,
  QueryableRoot,
  ComponentIdentity,
  ComponentManager,
  ComponentDef,
} from './reference.ts'
import {
  isString,
  ArrayFrom,
  ObjectFromEntries,
  safeNodeName,
  queryAll,
  attributeEntries,
  observeMutations,
  getAttr,
} from './common.ts'

export default {
  async parse({man, def, frag}: PluginParseParams) {
    await importTopLevelElements(man, ArrayFrom(frag.children), def.path)
  },

  construct({man, Com, el, root}: PluginConstructParams): void {
    ;(el as UpgradeComponent).$import = async (ref: unknown) => {
      if (isString(ref)) {
        return man.get(ref, undefined, Com.def.path)
      }
      if (ref instanceof HTMLSlotElement) {
        const dataArr = importTopLevelElements(
          man,
          (ref as HTMLSlotElement).assignedElements?.() ?? ref.children
        )
        loadLazyElements(man, root)
        return dataArr
      }
    }

    observeMutations(root, el => loadLazyElements(man, el))
  },
} as Plugin

// Load the lazy components which are used by `root` or by the elements inside it.
const loadLazyElements = (man: ComponentManager, root: QueryableRoot) => {
  for (const el of [root as Element, ...queryAll(root, ':not(:defined)')]) {
    const item = man.lazy[safeNodeName(el)]
    if (item) {
      man.get(item.path)
    }
  }
}

const importTopLevelElements = async (man: ComponentManager, elArr: Element[], base?: string): Promise<ImportComponentData[]> => {
  let urlPrefix = ''
  let lazy = false

  return elArr.flatMap(el => {
    switch (safeNodeName(el)) {
      case 'base':
        el.remove()
        urlPrefix = getAttr(el, 'href') ?? ''
        lazy = el.hasAttribute('lazy')
        break
      case 'source':
        el.remove()
        const src = getAttr(el, 'src')
        if (src) {
          const ident = man.resolve(urlPrefix + src, base)
          const {name, path} = ident

          if (!man.has(name)) {
            if (lazy || el.hasAttribute('lazy')) {
              man.lazy[name] = ident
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

interface UpgradeComponent extends WebComponent {
  $import(ref: unknown): Promise<ImportComponentData[] | ComponentDef | undefined | void>
}
