# Open tasks

Bugs and improvements which are still to be done.  New features belong in [ROADMAP.md](ROADMAP.md).

- **Only open tasks are listed.**  Delete a task from this file when it is finished.  Git keeps the history.
- **Labels are permanent.**  Never renumber or reuse one.
- **Every bug was reproduced** in headless Firefox against the current build.
- **"Tested fix"** means it was built, type-checked and tried in Firefox, but not applied.  **"Suggested fix"** is only an idea.
- **Sizes** are differences from 22,612 bytes raw and 10,058 gzipped.  Measure again before relying on them.

## Summary

| Label | Task | Effort | Raw / gzip |
| --- | --- | --- | --- |
| [2C](#2c-lazy-components-already-in-the-template-never-load) | Lazy components already in the template never load | Small, tested | −15 / −20 |
| [1I](#1i-as-does-not-stop-the-old-elements-directives) | `*as` does not stop the old element's directives | Small | |
| [1D](#1d-one-broken-component-stops-later-ones) | One broken component stops later ones | Small | |
| [1E](#1e-a-cross-origin-theme-stops-every-component) | A cross-origin theme stops every component | Small | |
| [2E](#2e-absolute-and-relative-imports-break-inline-components) | Absolute and relative imports break inline components | Small | |
| [4A](#4a-elements-with-directives-are-cloned-for-nothing) | Elements with directives are cloned for nothing | Small | |
| [2G](#2g-promise-directives-warn-about-unrelated-attributes) | Promise directives warn about unrelated attributes | Tiny, tested | 0 / −6 |
| [3B–3L](#bundle-size) | Bundle size, total including 2G | Small, tested | −143 / −55 |
| [1C](#1c-branch-directives-directly-inside-a-template-fail) | Branch directives directly inside a template fail | Medium, tested | −119 / −36 |
| [1F](#1f-setting-a-param-property-early-fails) | Setting a param property early fails | Medium, needs a decision | |
| [2D](#2d-import-inside-style-com-is-ignored) | `@import` inside `<style *com>` is ignored | Medium, needs a decision | |
| [2F](#2f-component-options-cannot-be-set) | Component options (`+mode`) cannot be set | Small, needs a decision | |
| [4B](#4b-each-rebuilds-every-row-too-often) | `*each` rebuilds every row too often | Medium, needs a decision | |
| [1B](#1b-moving-a-component-breaks-it) | Moving a component breaks it | Large, needs a decision | |

The table is in suggested order.  Two groups of tasks affect each other:

- **1E, 2D and 3G** all change `loadSheets`.  Start with 1E.
- **2F and 3K**: deleting the component options also removes part of 3K, so decide 2F first.

## Bugs

### 1B. Moving a component breaks it

Moving a connected component, such as with `document.body.append(el)`, leaves it broken.  Its variables are undefined, its effects stop, and `*if` content disappears.

```html
<template *com="my-counter">
  <meta $count=1>
  <button @click="count++">+</button> <i %%count></i>
</template>
```

**Cause:** a move runs `disconnectedCallback`, then `connectedCallback`.  Disconnecting tears down the context.  Connecting makes a new one and walks the shadow root again, but the first walk already removed every `<meta>` and replaced the branch elements.  See the `CONNECTED` and `DISCONNECTED` handlers in [PluginReactive.ts](../src/PluginReactive/PluginReactive.ts) and the end of `walk` in [walk.ts](../src/PluginReactive/walk.ts).

**Decision needed:**

- **Keep state:** delay the teardown, and cancel it if the element reconnects straight away.  This is probably what users expect.  Elements which are put back much later still need an answer.
- **Rebuild:** fill the shadow root from the template again on reconnect.  Simpler, but the component loses its state.

### 1C. Branch directives directly inside a template fail

```html
<template *if="a">
  <span *if="b">Never shown, and throws NotFoundError when b changes</span>
</template>
```

| Placed directly in a template | Result |
| --- | --- |
| `*if` in `*if`, `*each` or `*then` | never shown, and throws `NotFoundError` |
| `*await` and `*then` in `*if` or `*each` | never shown |
| `*each` in `*if` | works |
| Anything inside a normal element, such as `<div><span *if></div>` | works |

**Cause:** [_if.ts](../src/PluginReactive/directives_branch/_if.ts) and [_promise.ts](../src/PluginReactive/directives_branch/_promise.ts) save their parent node at setup.  Inside a template that parent is a temporary fragment, so it is wrong once the content is mounted.  `*each` works because it looks up the parent on each run.

**Tested fix:** `mount` takes only the anchor, and inserts relative to wherever the anchor is now.

1. In [reference.ts](../src/PluginReactive/reference.ts), change the type to `mount(anchor: ChildNode): Context`.
2. In `mount` in [context.ts](../src/PluginReactive/context.ts):
   - When moving mounted nodes, use `anchor.before(node)`.
   - For the first mount of a template, replace the three `insertBefore` calls with `anchor.before(start, walkable, end)`.
   - For other elements, use `anchor.before(walkable)`.
3. In `_if.ts`, call `mount(anchor)` and remove `anchor.remove()`, so that the anchor stays in the page.  `removeActiveContext` becomes:

   ```ts
   ctx?.teardown()
   ctx = undefined
   ```
4. In `_promise.ts` and [_each.ts](../src/PluginReactive/directives_branch/_each.ts), call `mount(anchor)`.  `*each` no longer needs its own parent lookup.
5. Update the `mount` calls in [_each_experimental.ts](../src/PluginReactive/directives_branch/_each_experimental.ts) to match.

**Side effect:** an active `*if` leaves an empty comment node after its content, as `*each` and `*await` already do.

### 1D. One broken component stops later ones

If any component on the page fails to define, such as from a script syntax error, templates added to the page later never register.

**Cause:** `start` in [PluginDOM.ts](../src/PluginDOM.ts) waits for every template before it calls `observeMutations`.  `man.define` rejects for the broken component, so the observer is never set up.

**Suggested fix:** catch and log errors for each template in `processTemplates`, so that one failure does not reject the whole group.

### 1E. A cross-origin theme stops every component

A `<link *com>` stylesheet from another origin without CORS stops directives in every component on the page.

**Cause:** `loadSheets` in [PluginStyle.ts](../src/PluginStyle.ts) reads `cssRules`, which throws a `SecurityError`.  `sheets` is then never assigned, so `construct` throws for each component.

**Suggested fix:** start with `let sheets: CSSStyleSheet[] = []`, and catch and log errors for each stylesheet so that the others still load.  The README could mention that themes from another origin need the `crossorigin` attribute and CORS headers.

### 1F. Setting a param property early fails

**Before the element is connected**, both setting and reading throw a `TypeError`:

```js
const el = document.createElement('my-counter')
el.count = 5
document.body.append(el)
```

**Before the component is defined**, the property stops working for good.  The component shows its default, and setting `el.count = 7` later does nothing.  Lazy components make this more likely.

**Cause:** the accessors defined in [PluginReactive.ts](../src/PluginReactive/PluginReactive.ts) use `$data`, which only exists after `connectedCallback`.  On an undefined element there is no accessor yet, so setting creates an ordinary property which hides it.

**Suggested fix:** keep values which are set early, and use them in `makeContextData` when the element connects.  If the element has its own property of that name, read it and delete it, so that the accessor works again.

**Decision needed:** if both a property and an attribute are set, which one wins?

### 1I. `*as` does not stop the old element's directives

```html
<template *as="which" ()="console.log(tick)"></template>
```

Each time `which` changes, the old element's effects keep running.  After three switches, one change of `tick` runs the effect four times.

**Cause:** the effect in [_as.ts](../src/PluginReactive/directives_branch/_as.ts) removes the old element and walks the new one with the same `ctx`.  Directives belong to that context, which is only torn down with the whole component.

**Suggested fix:** give each element its own child context, and tear it down before making the next one, as `*if` does.

### 2C. Lazy components already in the template never load

```html
<template *com="my-page">
  <source src="/components/my-chart.html" lazy>
  <my-chart></my-chart>  <!-- never loads -->
</template>
```

Elements which appear later, such as from `*if` or `*as`, do load.

**Cause:** `construct` in [PluginImport.ts](../src/PluginImport.ts) only checks elements reported by a `MutationObserver`, and the template content is added before the observer exists.

**Tested fix:** check the shadow root when the component connects, after the branch directives have removed their elements.  A component in a hidden `*if` is then not downloaded until it is shown.

1. In `PluginImport.ts`, replace `processUndefinedElements` and `queryForUndefined` with one function:

   ```ts
   // Load the lazy components which are used by `root` or by the elements inside it.
   const loadLazyElements = (man: ComponentManager, root: QueryableRoot) => {
     for (const el of [root as Element, ...queryAll(root, ':not(:defined)')]) {
       const item = man.lazy[safeNodeName(el)]
       if (item) {
         man.get(item.path)
       }
     }
   }
   ```
2. Call it with `root` in `$import`, and with `el` in the `observeMutations` callback.
3. Add a handler to the plugin:

   ```ts
   [CONNECTED]({man, root}: PluginCallbackBuilderParams) {
     return () => loadLazyElements(man, root)
   },
   ```
4. In [starcom.ts](../src/starcom.ts), move `pluginImport` to the end of the list, so that it runs after `pluginReactive`.

### 2D. `@import` inside `<style *com>` is ignored

The README shows this form, but the imported rules never reach the components.

**Cause:** `loadSheets` in [PluginStyle.ts](../src/PluginStyle.ts) copies rules into a constructed stylesheet, and browsers ignore `@import` there.

**Decision needed:**

- **Support it:** replace each `CSSImportRule` with the rules of its own `styleSheet`, including nested imports.
- **Remove it:** delete the example from the README, and recommend `<link *com>`.

### 2E. Absolute and relative imports break inline components

An inline component is never defined if it contains any of these:

```html
<template *com="my-box">
  <style>@import "/style/test.css";</style>
  <script>import {x} from "/x.js"</script>
  <script>import {x} from "./x.js"</script>
</template>
```

**Cause:** `parse` in [PluginRelative.ts](../src/PluginRelative.ts) resolves paths against the component's own path.  Inline components have an empty path, so `new URL('', '')` throws.

**Suggested fix:** use `document.baseURI` when the path is empty.

### 2F. Component options cannot be set

`<param +mode="open">` logs `Invalid directive '+mode'`.  `+slot-assignment`, `+delegates-focus` and `+internals` fail in the same way, and `+extends` uses the same code.  Every component therefore has a closed shadow root.

**Cause:** `defineComponent` in [component_manager.ts](../src/component_manager.ts) reads directives with the `+` operator, but `reDirectiveExpand` in [directive.ts](../src/directive.ts) does not accept it.

**Decision needed:** add `\+` to the pattern and document the options, or delete the option code and make the bundle smaller.

### 2G. Promise directives warn about unrelated attributes

An attribute which contains `*get` or a similar name, such as `data*get`, logs a false `Invalid directive` warning when it is on an element with a promise directive.

**Cause:** `makeDirectiveFilter` in [_promise.ts](../src/PluginReactive/directives_branch/_promise.ts) builds `^\*await|\*get|...`, so `^` only applies to the first name.

**Tested fix:**

```ts
new RegExp(`^(${opArr.map(RegExp.escape).join('|')})`)
```

## Bundle size

Follow "Reducing bundle size" in [AGENT_NOTES.md](AGENT_NOTES.md), including its limit of 10 points per proposal.  Each saving was measured on its own.  Together with 2G they give **22,469 raw (−143) and 10,003 gzipped (−55)**, and that combined build passed the browser tests.

| Label | Change | Raw | Gzip | Points |
| --- | --- | --- | --- | --- |
| **3B** | Inline `getTopLevelChildren`, which is only used for `param` in `component_manager.ts` | −29 | −11 | 10 |
| **3C** | Inline `isBoolean` (`_attribute.ts`) and `isNumber` (`_each.ts`), which have one active use each | −24 | −1 | 10 |
| **3D** | Replace `createDocumentFragment` with a `createTemplate(html)` which returns the template, and use it in `fetchTemplate` too | −22 | −6 | 10 |
| **3E** | `isValidComponentName`: use the `i` flag instead of `toLowerCase()` | −14 | −4 | 10 |
| **3F** | Replace `attrToggled` with `el.hasAttribute('lazy')` | −12 | −4 | 10 |
| **3G** | Use `ArrayFrom(list, fn)` instead of `ArrayFrom(list).map(fn)` in `attributeEntries` and `loadSheets` | −10 | −2 | 3 |
| **3H** | Use `reComponentPath.test` directly in `_as.ts`, instead of `isValidComponentPath` | −8 | −2 | 3 |
| **3I** | Delete the unused `isValidCamel` and `isPromise`, and the commented-out `kebabToCamel` | −8 | −2 | 3 |
| **3J** | Remove the unused separator parameter of `split` | −6 | −9 | 3 |
| **3K** | Loop over the `params` set directly, without `ArrayFrom`, in `component_manager.ts` and `PluginReactive.ts` | −6 | −5 | 3 |
| **3L** | Drop `?? []` in `queryAll`, because `querySelectorAll` never returns `null` | −4 | 0 | 1 |

**Combining 3B and 3K:** the tested 3B uses `ArrayFrom` in `component_manager.ts`, so keep that import.

## Performance

### 4A. Elements with directives are cloned for nothing

A component inside three nested elements with directives is constructed 4 times instead of once.

**Cause:** `walk` calls `ctx.scope(el)` for each element with directives, and `makeContext` in [context.ts](../src/PluginReactive/context.ts) then runs `ptr.cloneNode(true)`.  Only contexts which are mounted need that clone, and these never are.  Cloning a custom element also runs its constructor.

**Suggested fix:** only make the clone when the context is mounted.  `start` and `walkable` read it, so check those first.

### 4B. `*each` rebuilds every row too often

```html
<div *each="n in arr" $z="outer * n"><input></div>
```

Changing `outer` rebuilds every row, so inputs lose their text and focus.

**Cause:** rows are mounted inside the `*each` effect in [_each.ts](../src/PluginReactive/directives_branch/_each.ts).  Reading `outer` for `$z` during the mount makes the whole loop depend on it.

**Suggested fix:** mount the rows without tracking.

**Decision needed:** `$z` would then keep its first value.  Is that right, with `$z.calc` for a value which stays up to date?

## Testing

There is no automated test suite.  Use small HTML pages in headless Firefox against the built `dist/starcom.js`, and compare each fix with the previous build on the same page.

- Use a new Firefox profile for each page, and delete it afterwards.  Profiles are large, and `/tmp` may be held in memory.
- Shadow roots are closed (see 2F).  To inspect one, wrap `Element.prototype.attachShadow` before Starcom loads.
- Wrap `console.warn` and `console.error` before Starcom loads too, because it keeps the versions which exist at that moment.
- `./build.sh --dev` replaces `dist/starcom.js` with an unminified build.  Run `./build.sh` before measuring, testing or committing the bundle.
- `gzip` stores the file name, so compare gzip sizes of files with the same name.
