# Roadmap

This document tracks candidate work. Items are not commitments until prioritized with the project owner.

## Now

## Next
- Load or send something with one attribute, as HTMX does.  These features work on their own and together, so any or all of them can be added:
  - **Fetch from an event**, with the method as a modifier.  The value is the URL, and `|name` is the pipe which gets the result.  A form or a field sends its own data, and `.post` on a form implies `.prevent`.

    ```html
    <button @click.get="/part" |page>Load</button>
    <input name="q" @input.debounce(300).get="/search" |results>
    <form @submit.post="/users" |saved>…</form>
    ```

  - **Fetch from what the HTML already says**, with `.fetch`.  The URL and the method come from `href`, `action` and `method`, so it is still a normal link or form without the script.

    ```html
    <a href="/news" @click.fetch |main>News</a>
    <form action="/users" method="post" @submit.fetch |saved>…</form>
    ```

  - **Start a fetch directive with an event**, with `+on`.  The element shows until the event, and `*then` and `*catch` work as they do now.

    ```html
    <button *get="/part" +on="click">Load</button>
    <div *then="res" %%res></div>
    <div *catch="err">Failed: <meta %="err.status"></div>
    ```

  - **Give an event to a fetch helper**, such as `$post`, which then sends the data of its form.

    ```html
    <form @submit.prevent="saved = $post('/users', $event)">…</form>
    ```

  Still to be designed:
  - Where the result of an event goes without a `|name`.  HTMX puts it inside the element.
  - How the error of an event is handled, such as with another event on the element.
  - How to show that an event is loading, such as with `aria-busy` on the element.
  - How the element of a `+on` can stay after the result is shown, such as with `.keep`.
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
