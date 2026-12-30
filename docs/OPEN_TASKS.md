# Open tasks

Bugs and improvements which are still to be done.  New features belong in [ROADMAP.md](ROADMAP.md).

- **Finished tasks** move to [the list at the end](#finished), as one line with the commit.  Git keeps the details.
- **Labels are permanent.**  Never renumber or reuse one.  `B` is a bug, `D` needs a decision, `I` is an improvement and `S` is a bundle size change.
- **Every `B` and `D` was reproduced** in headless Firefox against the current build.
- **Every fix for a `B` was tested, except where it says otherwise:** built, type-checked and tried in Firefox together with the others, but not applied.  Other fixes are only ideas.
- **Sizes** are raw / gzip differences from an older build of 21,664 bytes raw and 9,720 gzipped, each measured on its own.  The build is now 23,738 raw and 11,531 gzipped, so measure again before relying on them.

## Summary

In suggested order within each group.

| Label | Task | Raw / gzip |
| --- | --- | --- |
| **Wrong result** | | |
| B18 | `@import url(...)` and `@import "x.css"` use the folder of the page | |
| B19 | Text in a style or script which looks like an import is changed | |
| **Needs a decision** | | |
| D5 | `@import` inside `<style *com>` is ignored | |
| D7 | Second and later scripts run globally | |
| D8 | Unknown event modifiers are ignored | |
| **Other** | | |
| I2–I13 | [Improvements](#improvements) | |

## Bugs

### B18. `@import url(...)` and `@import "x.css"` use the folder of the page

In the component file `/sub/my-comp.html`, both `@import url("./x.css")` and `@import "x.css"` load `/x.css`.  Only `@import "./x.css"` loads `/sub/x.css`.

**Cause:** the pattern in [PluginRelative.ts](../src/PluginRelative.ts) needs a quote straight after `import`, and a path which starts with `/`, `./` or `../`.

**Fix (not tested):** use a separate pattern for styles which accepts `url(` and paths without `./`.  Do it together with B19.

### B19. Text in a style or script which looks like an import is changed

`content: 'from "/a/b.css"'` in a style, and `'copied from "/a/b"'` in a script, show the full URL instead.

**Cause:** [PluginRelative.ts](../src/PluginRelative.ts) searches the raw text for `import` or `from`, in styles as well as scripts.

**Fix (not tested):** only match `@import` in styles.  Strings in a script cannot be told apart from imports without a parser, so document that limit.

## Decisions needed

### D5. `@import` inside `<style *com>` is ignored

The README shows this form, but constructed stylesheets do not allow `@import`.

**Decide:** copy the rules of each imported stylesheet, or remove the example and recommend `<link *com>`.

### D7. Second and later scripts run globally

Only the first `<script>` of an inline component becomes its module.  The others stay in the template and run in the page's global scope, once for each instance.

**Decide:** remove them with a warning, or document it.

### D8. Unknown event modifiers are ignored

`.once` works since `911c27f`, and `.debounce` and `.throttle` since `29126fa`.  `.window`, `.prevent`, `.self`, `.stop`, `.key` and `.hold` work too.  Other modifiers, such as `@click.passive`, are ignored with no warning.

Event names are always kebab-case since `973da59`, so `@my-event` handles `my-event`.

**Decide:** which other modifiers to support.  At least warn about unknown modifiers.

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
| **I13** | Test component files which cannot be used | No test covers a missing file, a wrong `Content-Type` or a full page with a `<!DOCTYPE>`, or that a failed download is tried again.  See `fetchTemplate` in [component_manager.ts](../src/component_manager.ts). |

**Tried and dropped:** skipping the lazy component search when nothing is lazy made no measurable difference to list speed.

## Bundle size

Follow "Reducing bundle size" in [AGENT_NOTES.md](AGENT_NOTES.md), including its limit of 10 points per proposal.

Nothing is open.

## Testing

The tests are the components in [dist/components/tests/](../dist/components/tests/).  Run them on the Test route, or all at once in headless Firefox and Chromium with [run-tests.py](../.claude/tools/run-tests.py), after `./build.sh`.

- Add a check for each fix, and see that it fails on the previous build: `run-tests.py --build <revision>`.
- `run-tests.py` does not fail when something unexpected is logged.  Use `--logs` to see the messages.
- To check a message, replace `console.warn` and `console.error` while the test runs, as [test-invalid.html](../dist/components/tests/test-invalid.html) does.

For anything else, use small HTML pages in a headless browser:

- Use a new Firefox profile for each run, and delete it afterwards.  Profiles are large, and `/tmp` may be held in memory.
- Many small pages can run at once as iframes of one page, which is much faster than starting Firefox for each.
- Shadow roots are closed by default.  To inspect one, wrap `Element.prototype.attachShadow` before Starcom loads, as [browser.py](../.claude/tools/browser.py) does.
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
| **B11** | `*use` does not stop the old element's directives | `2d7d10d` |
| **B12** | Branch directives rerun for variables they do not use | `108a90d` |
| **B13** | Setting a `.flag` property to `false` makes it `true` | `4a9c16f` |
| **B14** | An undefined CSS property hides the fallback.  Without a value it is no longer set, so a default in a style works too. | `17fa9b7` |
| **B15** | Component names with a digit in the first part fail | `758ddec` |
| **B16** | A lower-case `<!doctype>` page is registered as a component | `e40344f` |
| **B17** | Promise directives warn about unrelated attributes | `d8b59b5` |
| **B20** | `?style` changes the name of a CSS variable with capitals | `17fa9b7` |
| **B21** | A component starts with the default instead of the value passed with `?` | `73e7b9f` |
| **B22** | `.save` stops saving in a component inside a branch directive | `108a90d` |
| **D1** | Putting a removed component back breaks it.  It now keeps its data and elements, and an effect only runs again if its data has changed or if it had a cleanup. | `45bffdd` |
| **D2** | Setting a param property early fails.  It is now kept until the element connects, and wins over the attribute. | `0be3d0d` |
| **D3** | `?name` cannot pass objects, does not update an edited input, and removes an `aria-` attribute when it is false | `0be3d0d` |
| **D4** | Instances share one default array or object.  Each instance now evaluates its own default. | `4a9c16f` |
| **D6** | Component options (`+mode`) are not documented or checked.  A wrong value of `+mode` or `+slot-assignment` now warns and gives the default. | `da81f29` |
| **I1** | First run effects with `queueMicrotask` instead of `setTimeout`.  They now run before timers and the next paint. | `a312894` |
| **I9** | Delete unused code: `directives/_show.ts`, `quotedRE` and `isHTMLElement` | `1ab9282` |
| **I12** | Support components with `+extends` in `*use` and the empty `*com`.  `*use` now also keeps the old element until the new component is loaded. | `ef4ce6f` |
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
| **S23** | Shorten log messages.  Done for receivers, `.flag`, `()`, `<meta>` and the fetch URL, not for the others. | `7708f37` |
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
