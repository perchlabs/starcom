# Open tasks

Bugs and improvements which are still to be done.  New features belong in [ROADMAP.md](ROADMAP.md).

- **Only open tasks are listed.**  Delete a task from this file when it is finished.  Git keeps the history.
- **Labels are permanent.**  Never renumber or reuse one.  `B` is a bug, `D` needs a decision, `I` is an improvement and `S` is a bundle size change.
- **Every `B` and `D` was reproduced** in headless Firefox against the current build.
- **Every fix for a `B` was tested, except where it says otherwise:** built, type-checked and tried in Firefox together with the others, but not applied.  Other fixes are only ideas.
- **Sizes** are raw / gzip differences from an older build of 21,664 bytes raw and 9,720 gzipped, each measured on its own.  The build is now 22,078 raw and 9,917 gzipped, so measure again before relying on them.

## Summary

In suggested order within each group.

| Label | Task | Raw / gzip |
| --- | --- | --- |
| **Wrong result** | | |
| B8 | `.save` of `undefined` breaks the variable for good | +4 / +3 |
| B10 | `:key` reads an outer variable of the same name | +2 / +3 |
| B11 | `*as` does not stop the old element's directives | 0 / −3 |
| B12 | Branch directives rerun for variables they do not use | +43 / +28 |
| B13 | Setting a `.bool` property to `false` makes it `true` | +8 / +1 |
| B14 | An undefined CSS property hides the fallback | +11 / +9 |
| B15 | Component names with a digit in the first part fail | +16 / +7 |
| B16 | A lower-case `<!doctype>` page is registered as a component | −5 / +9 |
| B17 | Promise directives warn about unrelated attributes | 0 / −5 |
| B18 | `@import url(...)` and `@import "x.css"` use the folder of the page | |
| B19 | Text in a style or script which looks like an import is changed | |
| B20 | `?style` changes the name of a CSS variable with capitals | |
| B21 | A component starts with the default instead of the value passed with `?` | +17 / +10 |
| B22 | `.save` stops saving in a component inside a branch directive | +8 / +10 |
| **Needs a decision** | | |
| D1 | Putting a removed component back breaks it | about +312 / +160 to keep its state |
| D2 | Setting a param property early fails | |
| D3 | `?name` cannot pass objects, and does not update an edited input | |
| D4 | Instances share one default array or object | |
| D5 | `@import` inside `<style *com>` is ignored | |
| D6 | Component options (`+mode`) cannot be set | −277 / −124 to remove |
| D7 | Second and later scripts run globally | |
| D8 | Event modifiers are ignored, and kebab-case events cannot be used | |
| **Other** | | |
| I1–I11 | [Improvements](#improvements) | |
| S1–S12 | [Bundle size](#bundle-size) | −148 / −91 |

Do **B11 and B12 together**, because B11 alone still rebuilds the element.  B11 makes S10 unnecessary.  **D6** removes S12 and part of S2.

## Bugs

### B8. `.save` of `undefined` breaks the variable for good

Setting a `.save` variable to `undefined` stores the text `undefined`.  After a reload it is not valid JSON, so the variable does not exist.  This lasts until the storage is cleared.

**Fix:** `JSON.stringify(signal()) ?? ''` in [context.ts](../src/PluginReactive/context.ts), so that the default is used after a reload.  Pages which already stored `undefined` still need their storage cleared.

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

### B18. `@import url(...)` and `@import "x.css"` use the folder of the page

In the component file `/sub/my-comp.html`, both `@import url("./x.css")` and `@import "x.css"` load `/x.css`.  Only `@import "./x.css"` loads `/sub/x.css`.

**Cause:** the pattern in [PluginRelative.ts](../src/PluginRelative.ts) needs a quote straight after `import`, and a path which starts with `/`, `./` or `../`.

**Fix (not tested):** use a separate pattern for styles which accepts `url(` and paths without `./`.  Do it together with B19.

### B19. Text in a style or script which looks like an import is changed

`content: 'from "/a/b.css"'` in a style, and `'copied from "/a/b"'` in a script, show the full URL instead.

**Cause:** [PluginRelative.ts](../src/PluginRelative.ts) searches the raw text for `import` or `from`, in styles as well as scripts.

**Fix (not tested):** only match `@import` in styles.  Strings in a script cannot be told apart from imports without a parser, so document that limit.

### B20. `?style` changes the name of a CSS variable with capitals

`?style="{'--myVar': '3px'}"` sets `--my-var`.

**Cause:** `bindStyle` in [_attribute.ts](../src/PluginReactive/directives/_attribute.ts) converts every name with `camelToKebab`.

**Fix (not tested):** keep names which start with `--`.

### B21. A component starts with the default instead of the value passed with `?`

With `<my-child ?count="n" @count="n = $event.count">`, a child which sends `count` in an effect first sends its default.  This overwrites `n`, so the value which was passed in is lost.  It only happens when the child is defined before its parent, and the parent's element is already on the page when the parent gets defined.  With the parent defined first, or created later, it works.

**Cause:** the parent adds its content in its constructor, while it is already connected.  The child then connects before the parent does, so the child's effects run before the effect of `?count` has set the attribute.

**Fix:** in [_attribute.ts](../src/PluginReactive/directives/_attribute.ts), also set the attribute at once, before the effect is scheduled.  The expression then runs twice at the start, so check that this does not matter for one which calls a function.

Until then, a component can skip the first run of its effect, as the counter in [test-data.html](../dist/components/tests/test-data.html) does.

### B22. `.save` stops saving in a component inside a branch directive

A component inside an `*if` which reads its own data in `connectedCallback`, and changes that data later, no longer writes its `.save` variables to the local storage.  Nothing is logged, and the variables still work until a reload.

**Cause:** the component connects while the effect of the `*if` runs, so that effect follows the data which is read, as in B12.  The effect which saves the variable is made inside it too, and is stopped when the `*if` runs again.

**Fix:** in `persistItem` in [context.ts](../src/PluginReactive/context.ts), clear the active subscriber with `setActiveSub()` while the saving effect is made, then restore it.  Only tested on one page with an `*if`.  The fix for B12 may solve this too.

Until then, a component can read its data a moment later, such as in a `setTimeout`.

## Decisions needed

### D1. Putting a removed component back breaks it

After `el.remove()` and a later `document.body.append(el)`, its variables are undefined and its effects stop.  Moving it in one step works.

**Cause:** `disconnectedCallback` tears down the context.  Connecting again then walks a shadow root whose `<meta>` elements are already gone.

- **Pause and resume:** stop the effects on a disconnect and start them again on a connect, and keep everything else.  Tested, about +312 / +160.
- **Rebuild:** fill the shadow root from the template again.  Tested, about +9 / +1, but the state is lost.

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
| **I3** | Resolve `import('./x.js')` in components | Only static imports are rewritten, so this fails.  `import(new URL('./x.js', import.meta.url))` works. |
| **I4** | Accept full URLs in `*get` and the other fetch directives | `*get="https://..."` is run as JavaScript.  `*get="'https://...'"` works. |
| **I5** | Skip a null item in `*each="{n} in list"` | One null item stops the whole list from updating. |
| **I6** | Support `Set`, `Map` and other iterables in `*each` | They show nothing, without a warning. |
| **I7** | Keep `this` for `@click="obj.method"` | The method is called with the element as `this`. |
| **I8** | Let `Object.keys($data)` work in every scope | Inside a nested scope it gave nothing in testing.  See `ownKeys` in `createFallbackProxy`. |
| **I9** | Delete unused code: `directives/_show.ts`, `quotedRE` and `isHTMLElement` | Saves no bytes, as it is already left out of the bundle. |
| **I10** | Give a slow theme to components which were made before it loaded | They never get it now.  Idea: adopt an empty stylesheet for each theme straight away, and fill it with `replaceSync` once the theme has loaded.  See [PluginStyle.ts](../src/PluginStyle.ts). |
| **I11** | Add licences | `alien-signals` is copied in without its licence notice, and Starcom has no licence of its own. |

**Tried and dropped:** skipping the lazy component search when nothing is lazy made no measurable difference to list speed.

## Bundle size

Follow "Reducing bundle size" in [AGENT_NOTES.md](AGENT_NOTES.md), including its limit of 10 points per proposal.  Together these give **−148 raw and −91 gzipped**, and that build passed the project's Test route.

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
