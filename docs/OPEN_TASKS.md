# Open tasks

Bugs and improvements which are still to be done.  New features belong in [ROADMAP.md](ROADMAP.md).

- **Finished tasks** move to [the list at the end](#finished), as one line with the commit.  Git keeps the details.
- **Labels are permanent.**  Never renumber or reuse one.  `B` is a bug, `D` needs a decision, `I` is an improvement and `S` is a bundle size change.
- **Every `B` and `D` was reproduced** in headless Firefox against the current build.
- **Every fix for a `B` was tested, except where it says otherwise:** built, type-checked and tried in Firefox together with the others, but not applied.  Other fixes are only ideas.
- **Sizes** are raw / gzip differences from an older build of 21,664 bytes raw and 9,720 gzipped, each measured on its own.  The build is now 19,459 raw and 9,406 gzipped, so measure again before relying on them.

## Summary

In suggested order within each group.

| Label | Task | Raw / gzip |
| --- | --- | --- |
| **Wrong result** | | |
| B11 | `*use` does not stop the old element's directives | 0 / −3 |
| B14 | An undefined CSS property hides the fallback | +11 / +9 |
| B15 | Component names with a digit in the first part fail | +16 / +7 |
| B18 | `@import url(...)` and `@import "x.css"` use the folder of the page | |
| B19 | Text in a style or script which looks like an import is changed | |
| B20 | `?style` changes the name of a CSS variable with capitals | |
| **Needs a decision** | | |
| D1 | Putting a removed component back breaks it | about +312 / +160 to keep its state |
| D2 | Setting a param property early fails | |
| D3 | `?name` cannot pass objects, and does not update an edited input | |
| D5 | `@import` inside `<style *com>` is ignored | |
| D6 | Component options (`+mode`) are not documented or checked | |
| D7 | Second and later scripts run globally | |
| D8 | Unknown event modifiers are ignored | |
| **Other** | | |
| I2–I11 | [Improvements](#improvements) | |

## Bugs

### B11. `*use` does not stop the old element's directives

After three switches, one change runs the effect of `<template *use="which" ()="...">` four times.  `*await` on the same template also stays on its pending content.

**Cause:** [_use.ts](../src/PluginReactive/directives_branch/_use.ts) walks each new element with the same context.

**Fix:** mount each element in its own context, `ctx.scope(makeElementAs(el, tagName)).mount(el)`, and tear that down on a change.  `mount` clones the element, so check that a component's constructor is not run twice.

### B14. An undefined CSS property hides the fallback

`<meta --color>` sets `--color: undefined` when `color` is undefined, and an empty `--color` when it is `''`, as with `<param $color>` without a value.  In both cases `var(--color, red)` does not use `red`.

**Fix:** in [_cssprop.ts](../src/PluginReactive/directives/_cssprop.ts), use `'initial'` when the value is null, undefined or `''`.  The size was measured without `''`, which is not tested.

### B15. Component names with a digit in the first part fail

`<template *com="h1-title">` logs `Resolve 'h1-title'`.

**Fix:** allow `[a-z][a-z0-9]*` for the first part in both patterns in [common.ts](../src/common.ts).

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

### D5. `@import` inside `<style *com>` is ignored

The README shows this form, but constructed stylesheets do not allow `@import`.

**Decide:** copy the rules of each imported stylesheet, or remove the example and recommend `<link *com>`.

### D6. Component options are not documented or checked

Options on a `<param>` can be set since `388784e`.  `+mode="open"`, `+slot-assignment="manual"`, `+delegates-focus` and `+internals` work, but the README does not mention them.

- `+mode` without a value, or with a wrong one, breaks every instance.  The error does not name the component.
- An unknown option, such as `+bogus`, is ignored without a warning.
- `+extends="p"` only works when the class in the script extends `HTMLParagraphElement`.  `+extends="button"` fails, because a button cannot have a shadow root.  Safari does not support customized built-in elements, and `*com` and `*use` do not create them.

**Decide:** keep or remove `+extends`, and whether to warn about wrong options.  Then document the options.

### D7. Second and later scripts run globally

Only the first `<script>` of an inline component becomes its module.  The others stay in the template and run in the page's global scope, once for each instance.

**Decide:** remove them with a warning, or document it.

### D8. Unknown event modifiers are ignored

`.once` works since `911c27f`, and `.debounce` and `.throttle` since `29126fa`.  Other modifiers, such as `@click.prevent`, are ignored with no warning.

Event names are always kebab-case since `973da59`, so `@my-event` handles `my-event`.

**Decide:** which other modifiers to support (`.prevent`, `.stop`?).  At least warn about unknown modifiers.

## Improvements

| Label | Change | Notes |
| --- | --- | --- |
| **I2** | Move fewer rows in `*each` | Bringing the last of 1,000 rows to the front moves 999 rows instead of 1.  With 2,000 rows it took 44 ms. |
| **I3** | Resolve `import('./x.js')` in components | Only static imports are rewritten, so this fails.  `import(new URL('./x.js', import.meta.url))` works. |
| **I4** | Accept full URLs in `*get` and the other fetch directives | `*get="https://..."` is run as JavaScript.  `*get="'https://...'"` works. |
| **I5** | Skip a null item in `*each="{n} in list"` | One null item stops the whole list from updating. |
| **I6** | Support `Set`, `Map` and other iterables in `*each` | They show nothing, without a warning. |
| **I7** | Keep `this` for `@click="obj.method"` | The method is called with the element as `this`. |
| **I8** | Let `Object.keys($data)` work in every scope | Inside a nested scope it gave nothing in testing.  See `ownKeys` in `createFallbackProxy`. |
| **I10** | Give a slow theme to components which were made before it loaded | They never get it now.  Idea: adopt an empty stylesheet for each theme straight away, and fill it with `replaceSync` once the theme has loaded.  See [PluginStyle.ts](../src/PluginStyle.ts). |
| **I11** | Add licences | `alien-signals` is copied in without its licence notice, and Starcom has no licence of its own. |

**Tried and dropped:** skipping the lazy component search when nothing is lazy made no measurable difference to list speed.

## Bundle size

Follow "Reducing bundle size" in [AGENT_NOTES.md](AGENT_NOTES.md), including its limit of 10 points per proposal.

Nothing is open.

## Testing

There is no automated test suite.  Use the Test route in `dist/`, and small HTML pages in headless Firefox against the built `dist/starcom.js`.  Compare each fix with the previous build on the same page.

- Use a new Firefox profile for each run, and delete it afterwards.  Profiles are large, and `/tmp` may be held in memory.
- Many small pages can run at once as iframes of one page, which is much faster than starting Firefox for each.
- Shadow roots are closed by default (see D6).  To inspect one, wrap `Element.prototype.attachShadow` before Starcom loads.
- Wrap `console.warn` and `console.error` before Starcom loads too, because it keeps the versions which exist at that moment.
- `./build.sh --dev` serves the bundle from memory and does not write `dist/starcom.js`.  Run `./build.sh` before measuring, testing or committing the bundle.
- `gzip` stores the file name, so compare gzip sizes of files with the same name.

## Finished

B6 was dropped, not fixed.

S10 was dropped, not done.  It removed the reset of `current` in [_use.ts](../src/PluginReactive/directives_branch/_use.ts).  Without the reset, a removed element stays in memory when the value becomes empty or invalid, for as long as the surrounding component is on the page.  Keep a reset when fixing B11.

| Label | Task | Commit |
| --- | --- | --- |
| **B1** | `?class` on an SVG element stops the component | `9b78099` |
| **B2** | A theme which is slow or from another origin stops every component | `3946438` |
| **B3** | A getter in the component class stops it from being defined | `c014415` |
| **B4** | Templates added while the page starts are never defined | `fc8b939` |
| **B5** | Imports break inline components | `f2d97b6` |
| **B7** | An error in one effect stops other updates | `5a6fc92` |
| **B8** | `.save` of `undefined` breaks the variable for good.  Storage which already has the text `undefined` still needs to be cleared. | `ad960d5` |
| **B9** | Reordering `*each` rows breaks components inside them, and loses focus | `f12f441` |
| **B10** | `:key` reads an outer variable of the same name | `4a9c16f` |
| **B12** | Branch directives rerun for variables they do not use | `108a90d` |
| **B13** | Setting a `.bool` property to `false` makes it `true` | `4a9c16f` |
| **B16** | A lower-case `<!doctype>` page is registered as a component | `e40344f` |
| **B17** | Promise directives warn about unrelated attributes | `d8b59b5` |
| **B21** | A component starts with the default instead of the value passed with `?` | `73e7b9f` |
| **B22** | `.save` stops saving in a component inside a branch directive | `108a90d` |
| **D4** | Instances share one default array or object.  Defaults are now text, or a number with `.int`. | `4a9c16f` |
| **I1** | First run effects with `queueMicrotask` instead of `setTimeout`.  They now run before timers and the next paint. | `a312894` |
| **I9** | Delete unused code: `directives/_show.ts`, `quotedRE` and `isHTMLElement` | `1ab9282` |
| **S1** | Use `reComponentPath.test` instead of `isValidComponentPath` | `c836b2d` |
| **S2** | Loop over `params` without `ArrayFrom` | `c836b2d` |
| **S3** | Make the `data` getter a plain property | `aaa80e2` |
| **S4** | Inline `makeDirectiveFilter` and `removePromiseInitiators` | `d8b59b5` |
| **S5** | Use numbered groups in `reTarget` | `6459788` |
| **S6** | Pass `val` directly as `get` and `set` in `addItem` | `3a2bb9c` |
| **S7** | Remove checks which can never fail from `_cssprop.ts` | `e8ba5a7` |
| **S8** | Inline `queryForStyles` | `a2437f6` |
| **S9** | Pass `RegExp.escape` directly to `map` | `c836b2d` |
| **S11** | Use `delete lazy[name]` without `?.` | `c836b2d` |
| **S12** | Remove `?.` after `modes`, and two `?? undefined` | `030171e` |
| **S14** | Share the code of `.sync` and `.save` | `ece795a` |
| **S15** | Run `().once` as an untracked effect | `47734e0` |
| **S23** | Shorten log messages.  Done for receivers, `.bool`, `()`, `<meta>` and the fetch URL, not for the others. | `7708f37` |
| – | Run plugin lifecycle callbacks with one shared function | `4fad901` |
| – | Replace the alien-signals API with a store of our own | `02d9291` |
| – | Add the rows of long `*each` lists in parts, so that the browser can paint in between | `a312894` |
| – | Look up directive handlers when they run, and keep the walk definitions in two arrays | `e31f0f3` |
| – | Find the matching `*if` branch with `findIndex` | `51b4db2` |
| – | Shorten 21 more internal property names in the build | `0a9bae9` |
| – | Share the code which turns `@` and `()` expressions into functions | `ee66f31` |
| – | Pass `internals` as a plain boolean | `dcc5666` |
| – | Keep receivers in an object instead of a `Map` | `7687c11` |
| – | `<meta --name>` at the top of a component does nothing in older browsers, and loses to a default in `:host` | `5421fe4` |
| – | Drop a second check for a missing directive name | `5421fe4` |
| – | Do not copy `observedAttributes`, which must be an array | `d798b9b` |
| – | Keep the blocks of a promise directive in an array | `c3e4302` |
| – | Read the result of a promise directive without a `try` block | `5ecfef5` |
| – | A long `*each` list is added one row at a time when painting it is slow | `4b532d2` |
| – | Create the two text nodes of a print directive without an array | `873d466` |
| – | Use a simpler pattern in `camelToKebab` | `113c8b5` |
