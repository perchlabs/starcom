# Notes for AI agents

## Build and type-check tools
AI agents working on this project are expected and permitted to use `esbuild` and `typescript` (`tsc`) as globally installed tools.

- If either tool is missing, install it globally: `npm install -g esbuild typescript`.
- This does not break the "no NPM dependencies / no `package.json`" rule in `.github/copilot-instructions.md`. That rule covers project dependencies; global developer tools are allowed.
- Use these tools to validate changes:
  - Type-check: `tsc -p .` (`tsconfig.json` sets `noEmit`)
  - Build `dist/starcom.js`: `./build.sh`
- After changing anything in `src/`, rebuild `dist/starcom.js` to see that the build succeeds.
- Do not commit `dist/starcom.js` after every small change.  A human will do this manually, or an Agent can do it upon special request.

## Merging branches
Never do two merges from one prompt.  Do only the merge which was asked for, and if it seems to need another one first, stop and ask.

## `<param>` and `<meta>` are different
`<param>` is the fixed, static way to set up a component, and it is part of the framework itself.  `<meta>` is an ordinary element of the template, which only a plugin gives a meaning.  Do not treat them as two forms of the same thing.

- **`<param>`** is read by the core in `defineComponent` ([component_manager.ts](../src/component_manager.ts)), once per component definition.  Only the top-level `<param>` elements of the template count.  They are removed, and their attributes become a set of directive definitions.
- **The core consumes its own part first.**  Component options such as `+mode` are taken out of that set before any plugin sees it.
- **Plugins only receive the rest**, as `params` in their `onDefine` step.  A plugin consumes the entries it handles by deleting them from the set, as `takeProps` in [PluginReactive.ts](../src/PluginReactive/PluginReactive.ts) does for `$name` props.  No plugin sees the `<param>` elements themselves.  Only the earlier `onParse` step runs on the raw template, where they are still present.
- **`<meta>`** stays in the template.  The reactive plugin finds it while walking each instance ([walk.ts](../src/PluginReactive/walk.ts)), and runs its directives in that instance's context.  So a `<meta>` works anywhere in the template, and runs again for every instance.  It takes the same directives as any other element, including branch directives such as `*if` and `*get`, but it is removed afterwards.  So it prints in its own place, and `@` listens to its container (the component itself at the top level), or to the window with `.window`.

## Code style: avoid early-return guards
Prefer nesting code inside a positive condition over the "happy path" guard pattern.  Early returns tend to add to the size of the minified `dist/starcom.js`, and keeping the build artifact small is a project goal.

- Write `if (ok) { ... }` rather than `if (!ok) { return }` followed by the main code.
- This applies after `await`s too, such as stale-result checks in async effects.
- Guards are still allowed when nesting would make the code clearly harder to read, or when the guard throws, such as a directive handler which throws `INVALID` for a missing name.
- Do not rewrite existing guards unless asked.

## Code style: destructuring directive tuples
A directive definition (`DirectiveDef` in `src/reference.ts`) is a tuple.  When destructuring one, the pattern may skip at most two positions in a row, such as `[exp, , , camel]`.  Separate single holes are fine, such as `[exp, , full, , kebab]`.

- If a pattern would need three or more holes in a row, name the fields with the `DIR_*` index constants instead: either an object pattern, `{[DIR_EXP]: exp, [DIR_KEBAB]: attrName}`, or indexing, `dir[DIR_OP]`.
- Use whichever of the two builds smaller at that site.
- This rule takes priority over saving bytes.  It may make the bundle slightly larger.

## Watch for repeated code
- The definition of a component is read from its element with `constructor.def` three times in `src/`: in [variable.ts](../src/PluginReactive/variable.ts), in [PluginImport.ts](../src/PluginImport.ts), and in `baseURL` in [helpers.ts](../src/helpers.ts).  When there are three or four uses, measure a helper for it and propose it.  Do not add it unasked.  To give the component manager a base, pass the element itself.

## Reducing bundle size
Keeping `dist/starcom.js` small is a project goal.  When asked to reduce the bundle size, follow this workflow and these rules.

### Measuring
- The size is the byte count of the minified build: `./build.sh` (or the same flags, `esbuild src/starcom.ts --bundle --format=esm --minify`), then `wc -c < dist/starcom.js`.
- Also report the gzip size, `gzip -9c dist/starcom.js | wc -c`, because that is what is sent over the network.  If a change saves raw bytes but makes the gzip size noticeably larger, flag it rather than keeping it silently.
- Measure every claim.  Never estimate savings without rebuilding.

### Workflow
1. Record a baseline: rebuild and note the raw and gzip sizes.
2. Find candidate improvements.  Try each one on its own: type-check (`tsc -p .`), rebuild, and compare against the baseline.  Then revert it before trying the next, so that every saving is measured independently.
3. Discard any candidate that saves nothing or adds bytes.  This includes helpers and renames: a helper or rename that does not save bytes is not used.
4. Classify each remaining candidate by its measured saving, and give it a weight:

   | Class  | Saving         | Weight    |
   |--------|----------------|-----------|
   | Small  | 1–4 bytes      | 1 point   |
   | Medium | 5–10 bytes     | 3 points  |
   | Large  | over 10 bytes  | 10 points |

5. Present a proposal of candidates whose weights total no more than 10 points.  For example: one large change on its own, up to 10 small changes, or three medium changes and one small one.  Save the other candidates for later proposals.
6. For each candidate in the proposal, give a short description, the files and call sites it touches, its measured saving, its class and its weight.  Give the total weight and the expected total saving.
7. Apply only the candidates the user approves.  Rebuild after applying them, and report the final raw and gzip sizes against the baseline.  Candidates measured separately may not add up exactly once combined, so report the real combined saving.
8. Do not commit unless asked, as with any other change.

### What the minifier already does
Check that a change can actually help before trying it:
- esbuild already shortens local and top-level identifiers.  Renaming variables, parameters or module-level functions in `src/` never saves bytes.
- esbuild does not shorten property names, object keys, method names or string literals.  These are where renames and constants can help.
- Unused exports are tree-shaken.  Dead code in `common.ts` costs nothing, so measure before and after removing it rather than assuming a saving.

### Helpers in `common.ts`
- A helper can alias a built-in (like the existing `ObjectKeys = Object.keys`) or wrap a repeated expression.  The minifier gives it a short name, so it pays off only when it is used enough times to cover its own definition, usually at least two or three call sites.
- When a helper only pays off with more call sites than the current change touches, list the candidate sites and the expected saving, and propose the refactor rather than doing it unasked.
- A repeated string literal (such as an event name, attribute name or error message) can become a constant, under the same rule: keep it only if the build gets smaller.

### Limits
- Do not change behavior.  Size work is refactoring only.
- Do not rename public API for size: directive syntax, `$`-prefixed component members, documented names and anything an HTML template can reference.
- Keep source readable.  Do not hand-write single-letter names or minifier-style code in `src/`.  That is the minifier's job, and it saves nothing.
- Follow the other rules in this file, including the one on early-return guards.
- Changes to `dist/` HTML and components do not count toward the bundle size.
