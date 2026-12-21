import type {
  DirectiveHandler,
} from '../reference.ts'
import {
  createElement,
  isMetaElement,
} from '../../common.ts'

export const _cssprop: DirectiveHandler = (
  ctx,
  el,
  [
    exp,
    camel,
    mods,
    ,
    kebab,
  ],
) => {
  if (!kebab) {
    return
  }

  const exprReal = exp || camel!
  const propName = `--${kebab}`

  let style: HTMLStyleElement
  if (isMetaElement(el)) {
    style = createElement('style')
    el.before(style)
  }

  ctx.effect(() => {
    let value = ctx.eval(exprReal) as string
    if ('escape' in mods) {
      value = `"${CSS.escape(value)}"`
    }

    if (style) {
      const rule = `{ ${propName}: ${value}; }`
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
      // This cannot be chosen earlier, as the content is still in a fragment while it is walked.
      //
      // `:scope` and `:not(a)` let both win over a default in the styles of the component, such as
      // `:host { --name: ... }`, wherever those styles are.  The test is `test-theme.html`.
      style.textContent = style.parentElement ? `@scope { :scope ${rule} }` : `:host(:not(a)) ${rule}`
    } else {
      (el as HTMLElement).style.setProperty(propName, value)
    }
  })
}
