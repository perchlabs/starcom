import type {
  Plugin,
  PluginParseParams,
  QueryableRoot,
  ComponentBase,
  ComponentManager,
} from './reference.ts'
import {
  SYS_CODE,
} from './reference.ts'
import {
  createComponent,
  isValidComponentName,
  queryAll,
  isTemplateElement,
  observeMutations,
  logError,
  getAttr,
} from './common.ts'

export default {
  async start(man: ComponentManager) {
    // Watch first, so that a template which is added while the others are processed is not missed.
    observeMutations(document, el =>
      processTemplates(man,
        isTemplateElement(el) && el.hasAttribute(SYS_CODE)
        ? [el]
        : queryForTemplates(el)
      )
    )

    await processTemplates(man, queryForTemplates(document))
  },

  async parse({man, def, frag}: PluginParseParams) {
    await processTemplates(man, queryForTemplates(frag), def)
  },
} as Plugin


const queryForTemplates = (root: QueryableRoot) => queryAll<HTMLTemplateElement>(root, `template[${CSS.escape(SYS_CODE)}]`)

const processTemplates = async (
  man: ComponentManager,
  tplArr: HTMLTemplateElement[],
  // Of the component which the templates are in.
  base?: ComponentBase,
) => Promise.all(tplArr.map(async tpl => {
  // One broken component must not stop the others, or the ones which are added later.
  try {
    const ref = getAttr(tpl, SYS_CODE)

    if (ref) {
      tpl.remove()
      await (isValidComponentName(ref) ? man.define(ref, tpl, base) : man.get(ref, tpl, base))
    } else {
      // Annonymous bootstrap app
      const ident = await man.define(null, tpl, base)
      if (ident) {
        tpl.replaceWith(createComponent(ident.name))
      }
    }
  } catch (e) {
    logError(e)
  }
}))
