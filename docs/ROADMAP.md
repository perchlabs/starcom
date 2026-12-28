# Roadmap

This document tracks candidate work. Items are not commitments until prioritized with the project owner.

## Now

### Fetch Improvements
- Add helper fetch directives `+options`, `+headers`, `+cache`, `+credentials`, `+mode`, `+signal`, and `body`.  Non-typical options can be used more verbosely with `+options`.  All of these are applied directly to a context with either `<meta>` or a container itself.  Any settings cascade to lower contexts.
- Possibly override fetch method per component (if possible), or provide a component instance method that can use the settings of the current component.

Possible (not mutually exclusive) syntaxes: 

```html
<!-- sets all fetch operations for `no-store` cache -->
<meta &fetch.cache(no-store)>
<!-- possible shortened form (if the regex could be made simple enough) -->
<meta &cache(no-store)>
<!-- sets only get operations for `no-store` cache -->
<meta &get.cache(no-store)>
<!-- Allow mod or value based -->
<meta &get.cache="'no-store'">
<!-- Is it possible to get dynamic signals working from the store? -->
<meta &get.cache="cacheSetting">
```

## Next
- Allow for events and fetches or promises to be combined.
- Allow for multiple events to be assigned to single handler `@[click,hover]="handler"`

## Later
- Remove a printed pipe message and restore the placeholder after a time?  This needs another name than `.expire`, which only limits which messages are accepted.
- Reset variables to their default with `$reset('size', 'filters')`, or `this.$reset('size')` in a script.  For `.save` and `.cache` it also removes the stored value.  A first version works, but is set aside until it can be reviewed in smaller steps:
  1. Only store a `.save` or `.cache` value once it changes.  Now the default is stored on the first visit, so earlier visitors never get a new default.
  2. Add `$reset` for plain and `.sync` variables.
  3. Add `$reset` for `.save` and `.cache` variables.

## Completed
- `*each` keeps and moves rows instead of rebuilding them, with an optional `+key` (as Vue and Svelte do).
- Add reactive variable change piping directives to allow for OOB (out-of-band) HTML modifications (i.e. what HTMX does)
- Replace the receivers with message pipes, which are described under "Piping" in the [README](../README.md#piping).
- Allow every directive on a `<meta>`, and handle events of the window with `.window`.

## Candidate item template
- **Title:**
- **Problem or opportunity:**
- **Who benefits:**
- **Expected outcome:**
- **Dependencies or risks:**
- **Status:** proposed
