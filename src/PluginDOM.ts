import type {
  Plugin,
  PluginParseParams,
  QueryableRoot,
  ComponentBase,
  ComponentManager,
} from './reference.ts'
import {
  COM_ATTR,
} from './reference.ts'
import {
  createComponent,
  queryAll,
  isTemplateElement,
  observeMutations,
  logError,
  getAttr,
  ObjectAssign,
} from './common.ts'
import { componentOf, helpers, ROOT } from './helpers.ts'

ObjectAssign(helpers, {
  $querySelector(v: string) { return componentOf(this)[ROOT].querySelector(v) },
  $querySelectorAll(v: string) { return queryAll(componentOf(this)[ROOT], v) },
})

export default {
  async onStart(man: ComponentManager) {
    // Watch first, so that a template which is added while the others are processed is not missed.
    observeMutations(document, el =>
      processTemplates(man,
        isTemplateElement(el) && el.hasAttribute(COM_ATTR)
        ? [el]
        : queryForTemplates(el)
      )
    )

    await processTemplates(man, queryForTemplates(document))
  },

  async onParse({man, def, frag}: PluginParseParams) {
    await processTemplates(man, queryForTemplates(frag), def)
  },
} as Plugin


const queryForTemplates = (root: QueryableRoot) => queryAll<HTMLTemplateElement>(root, `template[${CSS.escape(COM_ATTR)}]`)

const processTemplates = async (
  man: ComponentManager,
  tplArr: HTMLTemplateElement[],
  // Of the component which the templates are in.
  base?: ComponentBase,
) => Promise.all(tplArr.map(async tpl => {
  // One broken component must not stop the others, or the ones which are added later.
  try {
    const ref = getAttr(tpl, COM_ATTR)
    if (ref) {
      tpl.remove()
    }
    const {name} = await man.define(tpl, ref, base)
    // Without a name or a path, the component takes the place of its template.
    if (!ref) {
      tpl.replaceWith(createComponent(name))
    }
  } catch (e) {
    logError(e)
  }
}))
