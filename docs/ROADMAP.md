# Roadmap

This document tracks candidate work. Items are not commitments until prioritized with the project owner.

## Now

## Next
- Allow for events and fetches or promises to be combined.
- Allow for multiple events to be assigned to single handler `@[click,hover]="handler"`

## Later
- Fetch settings for only one method, such as only for `*get`.
- Remove a printed pipe message and restore the placeholder after a time?  This needs another name than `.expire`, which only limits which messages are accepted.
- Reset variables to their default with `$reset('size', 'filters')`, or `this.$reset('size')` in a script.  For `.save` and `.cache` it also removes the stored value.  A first version works, but is set aside until it can be reviewed in smaller steps:
  1. Only store a `.save` or `.cache` value once it changes.  Now the default is stored on the first visit, so earlier visitors never get a new default.
  2. Add `$reset` for plain and `.sync` variables.
  3. Add `$reset` for `.save` and `.cache` variables.

## Completed
- `*each` keeps and moves rows instead of rebuilding them, with an optional `+key` (as Vue and Svelte do).
- Add reactive variable change piping directives to allow for OOB (out-of-band) HTML modifications (i.e. what HTMX does)
- Replace the receivers with message pipes, which are described under "Piping" in the [README](../README.md#piping).
- Fetch settings which are passed down, such as `+headers` and `+cache`, and helpers such as `$post`, which are described under "Fetch Settings" in the [README](../README.md#fetch-settings).
- Give the data of a JSON response with `.json`, such as `*get.json="/users"`.
- Allow every directive on a `<meta>`, and handle events of the window with `.window`.

## Candidate item template
- **Title:**
- **Problem or opportunity:**
- **Who benefits:**
- **Expected outcome:**
- **Dependencies or risks:**
- **Status:** proposed
