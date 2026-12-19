# Open tasks

Bugs and improvements which are still to be done.  New features belong in [ROADMAP.md](ROADMAP.md).

- **Only open tasks are listed.**  Delete a task from this file when it is finished.  Git keeps the history.
- **Labels are permanent.**  Never renumber or reuse one.  `B` is a bug, `D` needs a decision, `I` is an improvement and `S` is a bundle size change.
- **Every `B` and `D` was reproduced** in headless Firefox against the current build.
- **Every fix for a `B` was tested:** built, type-checked and tried in Firefox together with the others, but not applied.  Other fixes are only ideas.
- **Sizes** are raw / gzip differences from 21,625 bytes raw and 9,695 gzipped, each measured on its own.  Measure again before relying on them.

B1–B17, I1 and the size changes together give **21,790 raw (+165) and 9,756 gzipped (+61)**.

## Summary

In suggested order within each group.

| Label | Task | Raw / gzip |
| --- | --- | --- |
| **Stops a whole component** | | |
| B1 | `?class` on an SVG element stops the component | +28 / +2 |
| B2 | A theme which is slow or from another origin stops every component | +21 / +11 |
| B3 | A getter in the component class stops it from being defined | +38 / +12 |
| B4 | Templates added while the page starts are never defined | +8 / +6 |
| B5 | Imports break inline components | +18 / +12 |
| B6 | A JSON script is run as the component's module | +18 / +11 |
| **Wrong result** | | |
| B7 | An error in one effect stops other updates | +19 / +4 |
| B8 | `.save` of `undefined` breaks the variable for good | +4 / +3 |
| B9 | Reordering `*each` rows breaks components inside them, and loses focus | +71 / +35 |
| B10 | `:key` reads an outer variable of the same name | +2 / +3 |
| B11 | `*as` does not stop the old element's directives | 0 / −3 |
| B12 | Branch directives rerun for variables they do not use | +43 / +28 |
| B13 | Setting a `.bool` property to `false` makes it `true` | +8 / +1 |
| B14 | An undefined CSS property hides the fallback | +11 / +9 |
| B15 | Component names with a digit in the first part fail | +16 / +7 |
| B16 | A lower-case `<!doctype>` page is registered as a component | −5 / +9 |
| B17 | Promise directives warn about unrelated attributes | 0 / −5 |
| **Needs a decision** | | |
| D1 | Moving a component breaks it | |
| D2 | Setting a param property early fails | |
| D3 | `?name` cannot pass objects, and does not update an edited input | |
| D4 | Instances share one default array or object | |
| D5 | `@import` inside `<style *com>` is ignored | |
| D6 | Component options (`+mode`) cannot be set | −277 / −124 to remove |
| D7 | Second and later scripts run globally | |
| D8 | Event modifiers are ignored, and kebab-case events cannot be used | |
| **Other** | | |
| I1–I9 | [Improvements](#improvements) | |
| S1–S12 | [Bundle size](#bundle-size) | −148 / −91 |

Do **B11 and B12 together**, because B11 alone still rebuilds the element.  B11 makes S10 unnecessary.  **D6** removes S12 and part of S2.

## Bugs

### B1. `?class` on an SVG element stops the component

`<circle ?class="'a'">` throws `split is not a function`, and nothing after it in the component works.

**Cause:** `bindClass` in [_attribute.ts](../src/PluginReactive/directives/_attribute.ts) uses `el.className`, which is an object on SVG elements.

**Fix:** use `getAttribute('class') ?? ''` and `setAttribute('class', ...)`.

### B2. A theme which is slow or from another origin stops every component

With a `<link *com>` from another origin without CORS, or one added by a script which is still loading, every component throws and stays empty.

**Cause:** in [PluginStyle.ts](../src/PluginStyle.ts), `sheets` is not set until every theme has loaded.  Reading `cssRules` of another origin throws, so then it is never set.

**Fix:** start with `sheets = []`, and catch and log errors for each stylesheet.  Components which are made before a slow theme arrives will still miss that theme.

### B3. A getter in the component class stops it from being defined

```js
export default class extends HTMLElement {
  get total() { return this.$data.a + 1 }
}
```

**Cause:** `define` in [PluginReactive.ts](../src/PluginReactive/PluginReactive.ts) reads `rawProto[k]`, which runs the getter on the prototype, where there is no `$data`.

**Fix:** use `Object.getOwnPropertyDescriptor(rawProto, k)!.value`.

### B4. Templates added while the page starts are never defined

**Cause:** `start` in [PluginDOM.ts](../src/PluginDOM.ts) only starts watching the document after every initial component is defined.  One slow import or top-level `await` leaves a long gap.

**Fix:** start processing, then watch, and only then await the processing.

### B5. Imports break inline components

An inline component is never defined if it has `@import "/x.css"`, or imports from `"/x.js"` or `"./x.js"`.

**Cause:** inline components have an empty path, so `new URL(innerPath, '')` throws in [PluginRelative.ts](../src/PluginRelative.ts).

**Fix:** `new URL(innerPath, path || document.baseURI)`.

### B6. A JSON script is run as the component's module

If `<script type="application/json">` comes first, the component is never defined.

**Cause:** `processFragment` in [component_manager.ts](../src/component_manager.ts) takes the first script of any type.

**Fix:** select `script:not([type*=json])`.

### B7. An error in one effect stops other updates

```html
<meta $n=0 ()="if (n == 1) throw Error()">
<button @click="n++"></button> <b %%n></b>
```

After a click, `<b>` still shows 0.

**Cause:** an error leaves the signal library's `flush`, which drops the effects still in its queue.

**Fix:** catch and log errors in `ctx.effect` in [context.ts](../src/PluginReactive/context.ts).

### B8. `.save` of `undefined` breaks the variable for good

Setting a `.save` variable to `undefined` stores the text `undefined`.  After a reload it is not valid JSON, so the variable does not exist.  This lasts until the storage is cleared.

**Fix:** `JSON.stringify(signal()) ?? ''` in [context.ts](../src/PluginReactive/context.ts), so that the default is used after a reload.  Pages which already stored `undefined` still need their storage cleared.

### B9. Reordering `*each` rows breaks components inside them, and loses focus

After reordering keyed rows, components in the moved rows stop working (see D1).  An input in a moved row also loses focus, although the README says that it is kept.

**Cause:** `mount` in [context.ts](../src/PluginReactive/context.ts) moves nodes with `before`, which disconnects and reconnects them.

**Fix:** use `moveBefore` where the browser has it, and add an empty `connectedMoveCallback` to the component class so that it is not disconnected.  Browsers without `moveBefore` keep the bug until D1 is done.

### B10. `:key` reads an outer variable of the same name

With `x in groups` around `x in x.items`, the inner `:key="x.id"` reads the outer `x`.  Every inner row gets the same key, so rows are rebuilt instead of moved.

**Cause:** `evaluate` passes the row's data as arguments, but `with($data)` is searched first.

**Fix:** in `ctx.eval`, evaluate with `createFallbackProxy(data, proxy)` when there is row data.

### B11. `*as` does not stop the old element's directives

After three switches, one change runs the effect of `<template *as="which" ()="...">` four times.  `*await` on the same template also stays on its pending content.

**Cause:** [_as.ts](../src/PluginReactive/directives_branch/_as.ts) walks each new element with the same context.

**Fix:** mount each element in its own context, `ctx.scope(makeElementAs(el, tagName)).mount(el)`, and tear that down on a change.  `mount` clones the element, so check that a component's constructor is not run twice.

### B12. Branch directives rerun for variables they do not use

`<template *as="name" $copy="n">` rebuilds its element, losing its state, each time `n` changes.  `*each` and `*if` also rerun, but keep their content.

**Cause:** content is walked inside the directive's effect, which then depends on everything the walk reads.

**Fix:** clear the active subscriber with `setActiveSub()` while `mount` walks and `teardown` runs, then restore it.

### B13. Setting a `.bool` property to `false` makes it `true`

**Cause:** the `.bool` conversion in [PluginReactive.ts](../src/PluginReactive/PluginReactive.ts) is `v != null`, which suits attributes but not properties.

**Fix:** `v != null && v !== false`.

### B14. An undefined CSS property hides the fallback

`<param $color>` with `<meta --color>` sets `--color: undefined`, so `var(--color, red)` does not use `red`.

**Fix:** in [_cssprop.ts](../src/PluginReactive/directives/_cssprop.ts), use `'initial'` when the value is null or undefined.

### B15. Component names with a digit in the first part fail

`<template *com="h1-title">` logs `Resolve 'h1-title'`.

**Fix:** allow `[a-z][a-z0-9]*` for the first part in both patterns in [common.ts](../src/common.ts).

### B16. A lower-case `<!doctype>` page is registered as a component

Servers which answer a missing file with their index page, such as many dev servers, hide a wrong path.

**Fix:** test `/^<!doctype/i` in `fetchTemplate` in [component_manager.ts](../src/component_manager.ts).

### B17. Promise directives warn about unrelated attributes

`data*get` on an element with a promise directive logs `Invalid directive`.

**Cause:** in [_promise.ts](../src/PluginReactive/directives_branch/_promise.ts) the pattern is `^\*await|\*get|...`, so `^` only applies to the first name.

**Fix:** put the names in a group: `^(...)`.

## Decisions needed

### D1. Moving a component breaks it

After `document.body.append(el)` on a connected component, its variables are undefined and its effects stop.  Moving runs `disconnectedCallback`, which tears down the context, and then walks a shadow root whose `<meta>` elements are already gone.

- **Keep state:** delay the teardown, and cancel it if the element reconnects straight away.  Elements put back much later still need an answer.
- **Rebuild:** fill the shadow root from the template again.  Simpler, but the state is lost.

### D2. Setting a param property early fails

Before the element is connected, `el.count = 5` throws.  Before the component is defined, it makes an ordinary property which hides the real one for good.

**Idea:** keep early values and use them when the element connects.  **Decide:** if both a property and an attribute are set, which one wins?

### D3. `?name` cannot pass objects, and does not update an edited input

The README says that `?` sets properties, but it only sets attributes:

- `<my-list ?items="arr">` receives text, and an object becomes `[object Object]`.
- `<input ?value="text">` stops following `text` once the user has typed.  `?checked` sets its attribute in the same way.
- `?aria-expanded="open"` removes the attribute when `open` is false, but ARIA needs `"false"`.

**Decide:** set the property when the element has one, add separate syntax for properties, or correct the README.

### D4. Instances share one default array or object

With `<param $items="[]">`, `items.push(1)` in one component changes the default of every other one.  The default is evaluated once, in `parseParams`.

**Decide:** evaluate it for each instance, or document it.

### D5. `@import` inside `<style *com>` is ignored

The README shows this form, but constructed stylesheets do not allow `@import`.

**Decide:** copy the rules of each imported stylesheet, or remove the example and recommend `<link *com>`.

### D6. Component options cannot be set

`<param +mode="open">` logs `Invalid directive '+mode'`, as do `+slot-assignment`, `+delegates-focus`, `+internals` and `+extends`.  `reDirectiveExpand` in [directive.ts](../src/directive.ts) does not accept `+`.

**Decide:** accept `+` and document the options, or remove the code.  Removing it is the largest size saving found (−277 / −124).  That was built, but not tried in Firefox.

### D7. Second and later scripts run globally

Only the first `<script>` of an inline component becomes its module.  The others stay in the template and run in the page's global scope, once for each instance.

**Decide:** remove them with a warning, or document it.

### D8. Event modifiers are ignored, and kebab-case events cannot be used

`@click.once` runs every time, with no warning.  `@my-event` listens for `myEvent`, so an event named `my-event` can never be handled.

**Decide:** which modifiers to support (`.once`, `.prevent`, `.stop`?), and how to write each kind of event name.  At least warn about unknown modifiers.

## Improvements

| Label | Change | Notes |
| --- | --- | --- |
| **I1** | Schedule effects with `queueMicrotask` instead of `setTimeout` in `ctx.schedule` | Tested.  Creating 2,000 rows took 143 ms instead of 167 ms (median of 5).  +4 / +5 bytes.  Effects then run before timers and the next paint. |
| **I2** | Move fewer rows in `*each` | Bringing the last of 1,000 rows to the front moves 999 rows instead of 1.  With 2,000 rows it took 44 ms. |
| **I3** | Resolve `import('./x.js')` in components | Only static imports are rewritten, so this fails. |
| **I4** | Accept full URLs in `*get` and the other fetch directives | `*get="https://..."` is run as JavaScript.  `*get="'https://...'"` works. |
| **I5** | Skip a null item in `*each="{n} in list"` | One null item stops the whole list from updating. |
| **I6** | Support `Set`, `Map` and other iterables in `*each` | They show nothing, without a warning. |
| **I7** | Keep `this` for `@click="obj.method"` | The method is called with the element as `this`. |
| **I8** | Let `Object.keys($data)` work in every scope | Inside a nested scope it gave nothing in testing.  See `ownKeys` in `createFallbackProxy`. |
| **I9** | Delete unused code: `directives/_show.ts`, `quotedRE` and `isHTMLElement` | Saves no bytes, as it is already left out of the bundle. |

**Tried and dropped:** skipping the lazy component search when nothing is lazy made no measurable difference to list speed.

## Bundle size

Follow "Reducing bundle size" in [AGENT_NOTES.md](AGENT_NOTES.md), including its limit of 10 points per proposal.  Together these give **21,477 raw (−148) and 9,604 gzipped (−91)**, and that build passed the project's Test route.

| Label | Change | File | Raw | Gzip | Points |
| --- | --- | --- | --- | --- | --- |
| **S1** | Use `reComponentPath.test` instead of `isValidComponentPath` | `_as.ts` | −8 | −4 | 3 |
| **S2** | Loop over `params` without `ArrayFrom` | `component_manager.ts`, `PluginReactive.ts` | −6 | −4 | 3 |
| **S3** | Make the `data` getter a plain property | `context.ts` | −14 | −6 | 10 |
| **S4** | Inline `makeDirectiveFilter` and `removePromiseInitiators` (includes B17) | `_promise.ts` | −24 | −21 | 10 |
| **S5** | Use numbered groups in `reTarget` | `_pipe.ts` | −27 | −19 | 10 |
| **S6** | Pass `val` directly as `get` and `set` in `addItem` | `context.ts` | −19 | −4 | 10 |
| **S7** | Remove the `exprReal` check, which can never fail, and `?.` after `el` | `_cssprop.ts` | −18 | −5 | 10 |
| **S8** | Inline `queryForStyles` | `PluginStyle.ts` | −12 | −8 | 10 |
| **S9** | Pass `RegExp.escape` directly to `map` | `walk.ts` | −6 | −9 | 3 |
| **S10** | Remove the `as = undefined` reset | `_as.ts` | −9 | −6 | 3 |
| **S11** | Use `delete lazy[name]` without `?.` | `component_manager.ts` | −2 | −1 | 1 |
| **S12** | Remove `?.` after `modes` | `component_manager.ts` | −3 | −1 | 1 |

## Testing

There is no automated test suite.  Use the Test route in `dist/`, and small HTML pages in headless Firefox against the built `dist/starcom.js`.  Compare each fix with the previous build on the same page.

- Use a new Firefox profile for each run, and delete it afterwards.  Profiles are large, and `/tmp` may be held in memory.
- Many small pages can run at once as iframes of one page, which is much faster than starting Firefox for each.
- Shadow roots are closed (see D6).  To inspect one, wrap `Element.prototype.attachShadow` before Starcom loads.
- Wrap `console.warn` and `console.error` before Starcom loads too, because it keeps the versions which exist at that moment.
- `./build.sh --dev` serves the bundle from memory and does not write `dist/starcom.js`.  Run `./build.sh` before measuring, testing or committing the bundle.
- `gzip` stores the file name, so compare gzip sizes of files with the same name.
