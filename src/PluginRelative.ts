import type {
  PluginParseParams,
  Plugin,
  QueryableRoot,
} from './reference.ts'
import { COM_ATTR } from './reference.ts'
import { ArrayFrom, isTemplateElement, queryAll } from './common.ts'

// `~/` is the folder of the component.  It is found at the start of an attribute or of a text in quotes, in a `url()`, and
// after a comma, such as in a `srcset`.
const reHome = /((?:^|["'`(,])\s*)~\//g

// The start of a path in an `import` or an `export`.  Text which looks the same is changed too, such as `'from "/a"'`.
const reImport = /((?<![\w$.])(?:from|import\s*\(?)\s*["'`])(\/\/[^/]+\/|\.{0,2}\/)/g

export default {
  // This is done once, before the component has any elements.
  async onParse({frag, def: {path}}: PluginParseParams) {
    const home = new URL('.', path)
    const replace = (text: string) => text.replace(reHome, (_, start) => start + home)

    const walk = (root: QueryableRoot) => queryAll(root, '*').forEach(el => {
      ArrayFrom(el.attributes).forEach(attr => attr.value = replace(attr.value))
      if (el.matches('script,style')) {
        el.textContent = replace(el.textContent!)
      }
      // A component in this one can have another folder, and is parsed on its own.
      if (isTemplateElement(el) && !el.hasAttribute(COM_ATTR)) {
        walk(el.content)
      }
    })
    walk(frag)

    // Any other path is relative to the page.  The browser does that itself, except in a script, which runs from a blob.
    queryAll(frag, 'script').forEach(el => {
      el.textContent = el.textContent!.replace(reImport, (_, start, folder) => start + new URL(folder, document.baseURI))
    })
  },
} as Plugin
