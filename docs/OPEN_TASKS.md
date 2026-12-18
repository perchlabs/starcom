# Open tasks

Known bugs and improvements found while reviewing the project in December 2026.  New features belong in [ROADMAP.md](ROADMAP.md).

- **Labels are permanent.**  Do not renumber or reuse them.  When a task is finished, move it to [Closed](#closed) with its commit.
- **Code is named by file and function**, because line numbers go out of date.
- **Status words:**
  - *Reproduced*: seen failing in headless Firefox.
  - *From reading*: found in the code, not seen failing.
  - *Fix tested*: a fix was built and tested, but not applied.
  - A suggested fix without *fix tested* is only an idea.
- **Sizes** were measured at commit `f64d44e`: 22,599 bytes raw and 10,040 gzipped.  Measure again before relying on them.

## Summary

| Label | Task | Review effort |
| --- | --- | --- |
| [1B](#1b-moving-a-component-breaks-it) | Moving a component breaks it | Large, needs a design choice |
| [1C](#1c-branch-directives-directly-inside-a-template-fail) | Branch directives directly inside a template fail | Medium, fix tested, parked |
| [1D](#1d-one-broken-component-stops-later-ones) | One broken component stops later ones | Small |
| [1E](#1e-a-cross-origin-theme-stops-every-component) | A cross-origin theme stops every component | Small |
| [1F](#1f-setting-a-param-property-before-connecting-throws) | Setting a param property before connecting throws | Medium |
| [1H](#1h-null-values-fall-through-to-the-outer-scope) | `null` values fall through to the outer scope | Tiny |
| [2A](#2a-arrow-functions-in-event-handlers-do-nothing) | Arrow functions in event handlers do nothing | Small |
| [2B](#2b-only-the-first-statement-of-an-event-handler-runs) | Only the first statement of an event handler runs | Small, do with 2A |
| [2C](#2c-lazy-imports-miss-elements-already-in-the-template) | `lazy` imports miss elements already in the template | Small |
| [2D](#2d-import-inside-style-com-is-dropped) | `@import` inside `<style *com>` is dropped | Medium |
| [2E](#2e-absolute-imports-break-inline-components) | Absolute imports break inline components | Small |
| [2F](#2f-component-options-cannot-be-set) | Component options (`+mode`) cannot be set | Small, restore or delete |
| [2G](#2g-promise-directive-filter-is-not-fully-anchored) | Promise directive filter is not fully anchored | Tiny, fix tested |
| [3A–3L](#3-bundle-size) | Bundle size | Tiny to small, all tested |
| [4A](#4a-elements-with-directives-are-cloned-for-nothing) | Elements with directives are cloned for nothing | Small |
| [4B](#4b-each-rebuilds-every-row-too-often) | `*each` rebuilds every row too often | Medium |
| [4C](#4c-buildsh-can-report-failure-after-a-successful-build) | `build.sh` can report failure after a successful build | Small |

Good places to start: **1H** (about one line), **2A + 2B** (most visible to users), or **3I + 3J + 3L** (easy cleanup).

## 1. Bugs in core behaviour

### 1B. Moving a component breaks it
*Reproduced.*

Moving a connected component, such as with `document.body.append(el)`, leaves it broken.  Its variables are undefined, effects stop, and `*if` content disappears.

```html
<template *com="my-counter">
  <meta $count=1>
  <button @click="count++">+</button> <i %%count></i>
</template>
```

**Cause:** a move runs `disconnectedCallback`, then `connectedCallback`.  Disconnecting tears down the context.  Connecting makes a new context and walks the shadow root again, but the first walk already removed every `<meta>` and replaced the branch elements.  See the `CONNECTED` and `DISCONNECTED` handlers in [PluginReactive.ts](../src/PluginReactive/PluginReactive.ts) and the end of `walk` in [walk.ts](../src/PluginReactive/walk.ts).

**Decision needed:**
- **Keep state:** delay the teardown, and cancel it if the element reconnects straight away.  The component keeps its data, which is probably what users expect.  Elements which are removed and reinserted much later still need an answer.
- **Rebuild:** fill the shadow root from the template again on reconnect.  Simpler, but the component loses its state.

### 1C. Branch directives directly inside a template fail
*Reproduced.  Fix tested.  Parked by the project owner, because it is a larger review.*

```html
<template *if="a">
  <span *if="b">Throws NotFoundError when b changes</span>
</template>
```

| Nested directly in a template | Result |
| --- | --- |
| `*if` (with or without `*else`) in `*if`, `*each` or `*then` | throws `NotFoundError` |
| `*await`, `*then`, `*catch` in `*if` or `*each` | shows nothing |
| `*each` in `*if` | works |
| Anything inside a normal element, such as `<div *if>` | works |

**Cause:** [_if.ts](../src/PluginReactive/directives_branch/_if.ts) and [_promise.ts](../src/PluginReactive/directives_branch/_promise.ts) save their parent node at setup.  Inside a template that parent is a temporary fragment, so it is wrong once the content is mounted.  `*each` works because it looks up the parent on each run.

**Tested fix:** `mount` takes only the anchor, and inserts relative to wherever the anchor is now.  Result: 22,480 raw (−119) and 10,008 gzipped (−32).

1. In [reference.ts](../src/PluginReactive/reference.ts), change the type to `mount(anchor: ChildNode): Context`.
2. In `mount` in [context.ts](../src/PluginReactive/context.ts):
   - When moving mounted nodes, use `anchor.before(node)`.
   - For the first mount of a template, replace the three `insertBefore` calls with `anchor.before(start, walkable, end)`.
   - For other elements, use `anchor.before(walkable)`.
3. In `_if.ts`, call `mount(anchor)` and leave the anchor in the page, removing `anchor.remove()`.  `removeActiveContext` becomes:

   ```ts
   ctx?.teardown()
   ctx = undefined
   ```
4. In `_promise.ts` and [_each.ts](../src/PluginReactive/directives_branch/_each.ts), call `mount(anchor)`.  `*each` no longer needs its own parent lookup.
5. Update the `mount` calls in [_each_experimental.ts](../src/PluginReactive/directives_branch/_each_experimental.ts) to match.

**Side effect:** an active `*if` leaves an empty comment node after its content, as `*each` and `*await` already do.

**When testing:** cover three levels of `*if`, `*else-if` chains, promises inside `*each`, and changing the inner value while the outer block is hidden.

### 1D. One broken component stops later ones
*Reproduced.*

If any component on the page fails to define, such as from a script syntax error, templates added to the page later never register.

**Cause:** `start` in [PluginDOM.ts](../src/PluginDOM.ts) waits for every template before it calls `observeMutations`.  `man.define` rejects for the broken component, so the observer is never set up.  `man.get` has a `try`/`catch`, but `man.define` does not.

**Suggested fix:** catch and log errors per template in `processTemplates`, so that one failure does not reject the whole group.

**Related:** `man.get` returns its promise without `await`, so its own `catch` misses errors from defining the component (*from reading*).

### 1E. A cross-origin theme stops every component
*Reproduced.*

A `<link *com>` stylesheet from another origin without CORS stops directives in every component on the page.

**Cause:** reading `cssRules` in `loadSheets` in [PluginStyle.ts](../src/PluginStyle.ts) throws a `SecurityError`.  `sheets` is then never assigned, so `construct` throws for each component.

**Suggested fix:** start with `let sheets: CSSStyleSheet[] = []`, and catch and log errors per stylesheet so that the others still load.  The README could mention that CDN themes need the `crossorigin` attribute and CORS headers.

### 1F. Setting a param property before connecting throws
*Reproduced.*

```js
const el = document.createElement('my-counter')
el.count = 5  // TypeError: this.$data is undefined
document.body.append(el)
```

**Cause:** the property setters defined in [PluginReactive.ts](../src/PluginReactive/PluginReactive.ts) use `$data`, which only exists after `connectedCallback`.  The getters have the same problem.

**Suggested fix:** keep values set early, and use them in `makeContextData` when the element connects.  Decide whether an early property wins over an attribute.

### 1H. `null` values fall through to the outer scope
*Reproduced.*

```html
<meta $user="'outer'">
<div $user="null"><i %%user></i></div>  <!-- shows "outer" -->
```

A variable which is `null` also reads as `undefined` when there is no outer variable, so `b === null` never matches.

**Cause:** the `get` trap of `createFallbackProxy` in [context.ts](../src/PluginReactive/context.ts) uses `data[camel] ?? parent[camel]`.  The `set` trap already checks `camel in data`.

**Suggested fix:** `return camel in data ? data[camel] : parent[camel]`

**Check:** `<meta $p>` without a value gives `undefined`, and would now also hide an outer variable of the same name.

## 2. Features or README examples that do not work

### 2A. Arrow functions in event handlers do nothing
*Reproduced.  The README shows this form twice.*

```html
<div @click="() => count++">Never increments</div>
```

**Cause:** `_event` in [_event.ts](../src/PluginReactive/directives/_event.ts) wraps the expression as `$event => ${exp}`.  The result is a function which returns the arrow function without calling it.

**Suggested fix:** detect arrow functions and use them directly as the handler, as `_effect` does with `reArrowFunction` in [_effect.ts](../src/PluginReactive/directives/_effect.ts).  An event arrow can take a parameter, such as `e => ...` or `(e) => ...`, and can be `async`.

### 2B. Only the first statement of an event handler runs
*Reproduced.  Best done together with 2A.*

```html
<button @click="a++; b++">Only increments a</button>
```

**Cause:** `evaluate` in [expression.ts](../src/PluginReactive/expression.ts) builds `return $event => a++; b++;`, so everything after the first statement is never reached.

**Suggested fix:** wrap the expression in a block, `$event => { ${exp} }`.  The handler's return value is ignored by `addEventListener`.  Check that existing handlers which are already a block still work.

### 2C. `lazy` imports miss elements already in the template
*Reproduced.  The README example does not load its lazy components.*

**Cause:** `construct` in [PluginImport.ts](../src/PluginImport.ts) only checks elements reported by a `MutationObserver`.  The template content is added before the observer exists.  Elements which appear later, such as from `*as`, do work.

**Suggested fix:** call `processUndefinedElements(queryForUndefined(root))` once in `construct`.  `queryForUndefined` reads the node name of its root, so check that it accepts a shadow root.  `$import` already passes one.

### 2D. `@import` inside `<style *com>` is dropped
*Reproduced.  The README shows this form.*

**Cause:** `loadSheets` in [PluginStyle.ts](../src/PluginStyle.ts) copies rules into a constructed stylesheet, and browsers ignore `@import` there.

**Options:**
- Replace each `CSSImportRule` with the rules of its own `styleSheet`, including nested imports.
- Remove the example from the README, and recommend `<link *com>`.

### 2E. Absolute imports break inline components
*Reproduced.*

```html
<template *com="my-box">
  <style>@import "/style/test.css";</style>  <!-- my-box is never defined -->
</template>
```

Script imports of the form `from "/x.js"` and `from "./x.js"` use the same code (*from reading*).

**Cause:** `parse` in [PluginRelative.ts](../src/PluginRelative.ts) resolves paths against the component's own path.  Inline components have an empty path, so `new URL('', '')` throws.

**Suggested fix:** use `document.baseURI` when the path is empty.

### 2F. Component options cannot be set
*Reproduced.*

`<param +mode="open">` logs `Invalid directive '+mode'`.  This also affects `slotAssignment`, `delegatesFocus`, `internals` and `extends`, so every component has a closed shadow root.

**Cause:** `defineComponent` in [component_manager.ts](../src/component_manager.ts) still reads directives with the `+` operator, but `reDirectiveExpand` in [directive.ts](../src/directive.ts) no longer accepts it.  Commit `68fd646` dropped it.

**Decision needed:** add `\+` back to the pattern and document the options, or delete the option code and make the bundle smaller.

### 2G. Promise directive filter is not fully anchored
*From reading.  Fix tested: 0 bytes raw, −7 gzipped.*

`makeDirectiveFilter` in [_promise.ts](../src/PluginReactive/directives_branch/_promise.ts) builds `^\*await|\*get|...`, so `^` only applies to the first option.  It could match an attribute which has `*get` in the middle of its name.

```ts
new RegExp(`^(${opArr.map(RegExp.escape).join('|')})`)
```

## 3. Bundle size

Follow "Reducing bundle size" in [AGENT_NOTES.md](AGENT_NOTES.md), including its limit of 10 points per proposal.  Each saving was measured on its own.  **Everything here together with 2G gives 22,405 raw (−194) and 9,990 gzipped (−50).**

| Label | Change | Raw | Gzip | Points |
| --- | --- | --- | --- | --- |
| **3A** | Have `observeMutations` pass the added elements to its callback.  `PluginDOM.ts` and `PluginImport.ts` repeat the same `flatMap` and `filter(isElement)`. | −51 | −6 | 10 |
| **3B** | Inline `getTopLevelChildren`, which is only used for `param` in `component_manager.ts` | −29 | −9 | 10 |
| **3C** | Inline `isBoolean` (`_attribute.ts`) and `isNumber` (`_each.ts`), which have one use each | −24 | −3 | 10 |
| **3D** | Replace `createDocumentFragment` with a `createTemplate(html)` which returns the template, and use it in `fetchTemplate` too | −22 | −10 | 10 |
| **3E** | `isValidComponentName`: use the `i` flag instead of `toLowerCase()` | −14 | −4 | 10 |
| **3F** | Replace `attrToggled` with `el.hasAttribute('lazy')` | −12 | −4 | 10 |
| **3G** | Use `ArrayFrom(list, fn)` instead of `ArrayFrom(list).map(fn)` in `attributeEntries` and `loadSheets` | −10 | −2 | 3 |
| **3H** | Use `reComponentPath.test` directly in `_as.ts`, instead of `isValidComponentPath` | −8 | +1 | 3 |
| **3I** | Delete the unused `isValidCamel` and `isPromise`, and the commented-out `kebabToCamel` | −8 | 0 | 3 |
| **3J** | Remove the unused separator parameter of `split` | −6 | −7 | 3 |
| **3K** | Loop over the `params` set directly, without `ArrayFrom`.  Deleting the current item while looping over a set is safe. | −6 | −4 | 3 |
| **3L** | Drop `?? []` in `queryAll`, because `querySelectorAll` never returns `null` | −4 | 0 | 1 |

**Combining 3B and 3K:** the tested 3B uses `ArrayFrom` in `component_manager.ts`, so keep that import.

**Tried and rejected**, because they make the gzip size larger:
- Testing `isObject` with `!!v` instead of `v !== null` (−5 raw, +3 gzip).
- Choosing the method names in `deleteRange` with a ternary (−2 raw, +6 gzip).

## 4. Performance and tooling

### 4A. Elements with directives are cloned for nothing
*Reproduced: a component inside three nested elements with directives was constructed 4 times instead of once.*

**Cause:** `walk` calls `ctx.scope(el)` for each element with directives, and `makeContext` in [context.ts](../src/PluginReactive/context.ts) then runs `ptr.cloneNode(true)`.  That clone is only needed by contexts which are mounted, and these never are.  Cloning a custom element also runs its constructor.  The content context made by `_receiver` is affected too.

**Suggested fix:** only make the clone when the context is mounted.  `start` and `walkable` read it, so check those first.

### 4B. `*each` rebuilds every row too often
*Reproduced.*

```html
<div *each="n in arr" $z="outer * n"><input></div>
```

Changing `outer` rebuilds every row, so inputs lose their text and focus.

**Cause:** rows are mounted inside the `*each` effect in [_each.ts](../src/PluginReactive/directives_branch/_each.ts).  Reading `outer` for `$z` during the mount makes the whole loop depend on it.

**Suggested fix:** mount the rows without tracking.  `$z` would then keep its first value, so decide whether that is right or whether rows should use `$z.calc`.

**Related:** the keyed `*each` in [ROADMAP.md](ROADMAP.md) would reduce rebuilding when the list itself changes.

### 4C. `build.sh` can report failure after a successful build
*Reproduced.*

When the script leads its own process group, as it does when started from an interactive shell, it ends with SIGTERM whether the build worked or not.  When it runs as a child of another script, the exit code is correct.

**Cause:** the `EXIT` trap runs `kill -- -$$`, which kills the script itself.

**Suggested fix:** only set the trap in `--dev` mode, where there is a server to stop.  That block already sets the same trap.

**Related:** the `caddy` entry in the `--dev` server list is missing the `caddy` command before `file-server` (*from reading*).

## Testing notes

There is no automated test suite.  The results above came from small HTML pages loaded in headless Firefox against the built `dist/starcom.js`.

- Compare every fix with the previous build on the same page.
- Use a new Firefox profile for each page, and delete the profiles afterwards.  They are large, and `/tmp` may be held in memory.
- Shadow roots are closed (see 2F).  To inspect one, wrap `Element.prototype.attachShadow` before Starcom loads.
- Wrap `console.warn` and `console.error` before Starcom loads too, because it keeps the versions that exist at that moment.

A few permanent pages like these would catch most of the bugs in this file, without adding NPM dependencies.

## Closed

| Label | Task | Commit |
| --- | --- | --- |
| – | `?attr` ignored `0` and `''` | `834cd9c` |
| – | `*patch` and `*query` sent lowercase HTTP methods | `0c0957d` |
| – | HTTP error responses showed `*then` instead of `*catch` | `03c684a` |
| – | Simplified `hashContent` | `1796ec2` |
| **1A** | Effects which return something other than a function crashed, and `()="async () => ..."` never ran | `5a53dcc` |
| **1G** | Custom `observedAttributes` caused unhandled rejections | `f64d44e` |
