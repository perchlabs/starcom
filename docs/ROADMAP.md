# Roadmap

This document tracks candidate work. Items are not commitments until prioritized with the project owner.

## Now
- Add helper fetch directives `+options`, `+headers`, `+cache`, `+credentials`, `+mode`, `+signal`, and `body`.  Non-typical options can be used more verbosely with `+options`.  All of these are applied directly to a context with either <meta> or a container itself.  Any settings cascade to lower contexts.
- Possibly override fetch method per component (if possible), or provide a component instance method that can use the settings of the current component.

## Next
- TODO

## Later
- TODO

## Completed
- `*each` keeps and moves rows instead of rebuilding them, with an optional `+key` (as Vue and Svelte do).
- Add reactive variable change piping directives to allow for OOB (out-of-band) HTML modifications (i.e. what HTMX does)

## Candidate item template
- **Title:**
- **Problem or opportunity:**
- **Who benefits:**
- **Expected outcome:**
- **Dependencies or risks:**
- **Status:** proposed
