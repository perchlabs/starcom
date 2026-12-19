import type {
  Plugin,
  PluginParseParams,
  QueryableRoot,
  ComponentManager,
} from './reference.ts'
import {
  SYS_CODE,
} from './reference.ts'
import {
  createElement,
  isValidComponentName,
  queryAll,
  isTemplateElement,
  observeMutations,
  logError,
} from './common.ts'

export default {
  async start(man: ComponentManager) {
    await processTemplates(man, queryForTemplates(document))

    observeMutations(document, el =>
      processTemplates(man,
        isTemplateElement(el) && el.hasAttribute(SYS_CODE)
        ? [el]
        : queryForTemplates(el)
      )
    )
  },

  async parse({man, frag}: PluginParseParams) {
    await processTemplates(man, queryForTemplates(frag))
  },
} as Plugin


const queryForTemplates = (root: QueryableRoot) => queryAll<HTMLTemplateElement>(root, `template[${CSS.escape(SYS_CODE)}]`)

const processTemplates = async (
  man: ComponentManager,
  tplArr: HTMLTemplateElement[],
) => Promise.all(tplArr.map(async tpl => {
  // One broken component must not stop the others, or the ones which are added later.
  try {
    const ref = tpl.getAttribute(SYS_CODE)

    if (ref) {
      tpl.remove()
      const method = isValidComponentName(ref) ? man.define : man.get
      await method(ref, tpl)
    } else {
      // Annonymous bootstrap app
      const ident = await man.define(null, tpl)
      if (ident) {
        tpl.replaceWith(createElement(ident.name))
      }
    }
  } catch (e) {
    logError(e)
  }
}))
