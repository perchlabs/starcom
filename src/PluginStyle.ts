import type {
  ComponentManager,
  PluginConstructParams,
  Plugin,
} from './reference.ts'
import {
  queryAll,
  ArrayFrom,
  attempt,
} from './common.ts'
import {
  COM_ATTR,
} from './reference.ts'

// Empty until every theme has loaded.  Components which are made before then miss the themes.
let sheets: CSSStyleSheet[] = []

export default {
  async start(_man: ComponentManager) {
    sheets = await loadSheets()
  },

  construct({root}: PluginConstructParams): void {
    root.adoptedStyleSheets.push(...sheets)
  },
} as Plugin

// TODO: Revisit when Safari supports CSS imports "with {type: 'css'}".
// https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/import/with#browser_compatibility
// Note: Constructed stylesheet asynchronous replace method no longer handles CSS @import rules as of 2025.
const loadSheets = async (): Promise<CSSStyleSheet[]> => {
  // The themes of the document head: <style *com>` and `<link *com>`.
  const loading = queryAll<HTMLStyleElement | HTMLLinkElement>(document.head, `:is(style,link)[${CSS.escape(COM_ATTR)}]`)
    .map(async el => el.sheet ??
      new Promise((resolve, reject) => {
        el.addEventListener('load', () => resolve(el.sheet))
        el.addEventListener('error', reject)
      })
    )

  return (await Promise.allSettled(loading))
    // A theme which failed to load has no `value`, and is left out.
    .flatMap(v => (v as PromiseFulfilledResult<CSSStyleSheet>).value ?? [])
    .map(domSheet => {
      // Shadowdom can only use constructable style sheets.
      const sheet = new CSSStyleSheet()
      // The rules of another origin cannot be read without CORS.  One such theme must not stop the others.
      attempt(
        () => sheet.replaceSync(ArrayFrom(domSheet.cssRules, v => v.cssText).join(' ')),
        domSheet.href!,
      )
      return sheet
    })
}
