import {
  createElement,
  isMetaElement,
} from '../../common.ts'
import { INVALID } from '../../directive.ts'
import type { ModFlag } from '../../reference.ts'
import type { PassiveDirective } from '../directive_handlers.ts'

// `.escape` writes the value as a quoted text.
export type CssPropMods = {escape: ModFlag}

export const _cssprop = {
  ops: '--',
  run: (ctx, el, [exp, mods, , camel, kebab]) => {
    if (!kebab) {
      throw INVALID
    }

    const expOrName = exp || camel
    const cssName = `--${kebab}`

    let style: HTMLStyleElement
    if (isMetaElement(el)) {
      style = createElement('style')
      el.before(style)
    }

    ctx.effect(() => {
      const raw = ctx.eval(expOrName)
      const hasValue = raw != null
      let value = hasValue ? `${raw}` : ''
      if (hasValue && mods.escape) {
        // The quotes make this a value even when the text is empty.
        value = `"${CSS.escape(value)}"`
      }

      // An empty value removes the variable, so that a default in a style or the fallback of `var()` is used.
      if (style) {
        let css = ''
        if (value) {
          const rule = `{ ${cssName}: ${value}; }`
          // In a container, `@scope` limits the rule to the parent of the `<meta>`.
          //
          // At the top of a component the parent is the shadow root, which is not an element.  `:host` is used
          // there, because `@scope` has two problems with the component itself:
          // - Safari before 26.2 and Firefox before 146 do not find it.  See "Implicit @scope as direct child of
          //   shadow root" in the results of the web platform tests:
          //   https://wpt.fyi/results/css/css-cascade/scope-shadow.html?label=stable
          // - In Chromium (seen in 156) it wins over the styles of the page, so `my-card { --name: ... }` could
          //   not theme the component from outside.
          //
          // `:scope` and `:not(a)` let both win over a default in the styles of the component, such as
          // `:host { --name: ... }`, wherever those styles are.  The test is `test-theme.html`.
          css = style.parentElement ? `@scope { :scope ${rule} }` : `:host(:not(a)) ${rule}`
        }
        style.textContent = css
      } else {
        (el as HTMLElement).style.setProperty(cssName, value)
      }
    })
  },
} satisfies PassiveDirective<CssPropMods>
