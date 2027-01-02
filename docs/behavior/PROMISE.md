# Promise behavior

How `*await` and the fetch directives behave in detail.  The [README](../../README.md#promises-and-fetch) shows how to use them.  The code is in [_promise.ts](../../src/PluginReactive/directives_branch/_promise.ts).

- [The parts](#the-parts)
- [Which element is which block](#which-element-is-which-block)
- [What is shown, and when](#what-is-shown-and-when)
- [The value](#the-value)
- [The result](#the-result)
- [Errors](#errors)
- [When it runs again](#when-it-runs-again)
- [Starting with an event](#starting-with-an-event)
- [When other directives run](#when-other-directives-run)
- [Leaving and returning to the page](#leaving-and-returning-to-the-page)

## The parts

| Part | Role |
| --- | --- |
| `*await` | Waits for the promise which its expression gives. |
| `*get`, `*query`, `*post`, `*put`, `*patch`, `*delete` | Sends a request and waits for its response.  These are the *fetch directives*. |
| `*@name` | Decides when it starts.  Without it, it starts as soon as the component is in the page. |
| `*then` | The block for the result. |
| `*catch` | The block for an error. |
| `+headers`, `+cache`, ... | Settings for the request, and for every request inside the blocks. |

Only `*await` and the fetch directives work on their own.  `*@name`, `*then` and `*catch` belong to one of them, and log `Invalid directive` when there is none.

The order of the attributes does not matter.  This document writes them in the order in which things happen: `*@`, the fetch or `*await`, then `*then` and `*catch`.

`*if` and `*each` on the same element always come first.  So a request is only sent while the `*if` is true, and an `*each` sends one for each row.

An element has one promise directive.  If it has several, only one is used, and the others are dropped without a warning.

## Which element is which block

There are up to three blocks, and only one is shown at a time, except with [`.keep`](#keep).

```html
<div *get="/part">Loading</div>          <!-- loading block -->
<div *then="res" %%res></div>            <!-- result block -->
<div *catch="err">Failed</div>           <!-- error block -->
```

`*then` and `*catch` are looked for in this order:

1. **On the element itself.**  If it has a `*then`, a `*catch` can only be on the next element.  If it has a `*catch` and no `*then`, nothing else is looked for.
2. **On the next element**, for a `*then` or a `*catch`.
3. **On the element after a `*then`**, for a `*catch`.

Some consequences:

- **The elements must follow each other.**  Text and comments between them are fine, but another element ends the search.
- **`*then` comes before `*catch`.**  A `*then` after the `*catch` is not used.
- **An element with its own promise directive also ends the search**, so two fetches in a row never share a block.
- **A `*then` or `*catch` which is not used** logs `Invalid directive`, and its element is shown like any other.

### Without a `*then`

This is where the fetch directives and `*await` differ:

| | Without a `*then` |
| --- | --- |
| A fetch directive | Its element is the result block, so it has no loading block. |
| Any promise directive with `*@` | The same, but the element also shows before the event. |
| `*await` | Its element is only the loading block, so nothing is left once the promise has resolved. |

```html
<!-- Shows nothing at first, and then the element with the response -->
<div *get="/content.html" %%></div>

<!-- Shows "Saving" until the promise resolves, and then nothing -->
<div *await="saved">Saving</div>
```

To show something while a fetch is loading, give it a `*then` on the next element.

## What is shown, and when

| | Loading | Result | Error |
| --- | --- | --- | --- |
| `*then` and `*catch` on the next elements | the element | the `*then` | the `*catch` |
| Only a `*then` on the next element | the element | the `*then` | nothing |
| Fetch without a `*then` | nothing | the element | the `*catch`, or nothing |
| `*await` without a `*then` | the element | nothing | the `*catch`, or nothing |

- **The loading block is skipped for a promise which is already settled**, so it does not flash.  Its directives do not run then either.
- **A block is a new copy each time it is shown.**  Its directives start over, and an input in it is empty again.  A `*@` trigger is the exception, because it [stays the same element](#the-trigger-stays).
- **On a `<template>`** the block is its content.  **On a `<meta>`** the block has no element, but its directives work and print in its place.

## The value

**`*await` takes an expression.**  It can also give a value which is not a promise, which then counts as a promise that has already resolved.

**A fetch directive takes a URL or an expression.**  A value which starts with `/`, `./`, `../`, `http://` or `https://` is the URL itself, and not an expression.  Anything else is an expression which must give a string:

| Value | What it is |
| --- | --- |
| `*get="/users"` | a URL |
| `*get="url"` | an expression |
| `` *get="`/users/${id}`" `` | an expression, because it starts with a backtick |
| `*get="/users/${id}"` | a URL, in which `${id}` is **not** filled in |
| `*get="./users.html"`, `*get="../users.html"` | a URL, relative to the page |
| `*get="~/users.html"` | a URL, next to the component file |
| `*get="users.html"` | an expression, which fails.  Write `*get="./users.html"`. |

The result of an expression is not checked again.  It is already the URL.

**A path is relative to the page**, both in the attribute and in the result of an expression.  One which is written with `~/` is relative to the folder of the component.  See [IMPORT.md](../IMPORT.md#what-a-path-is-relative-to).

**`null` and `undefined` mean "not yet".**  Nothing is sent and nothing is shown.  If a block was shown it is removed, and a request which is still running is cancelled.

**A URL which is not a string** logs an error.  This is a mistake in the template and not a failed request, so it does not go to the `*catch`.

## The result

### What it is

| | Fetch directive | `*await` |
| --- | --- | --- |
| No modifier | the text of the response | the value, or the text if it is a `Response` |
| `.json` | the data of its JSON | the value, or the data if it is a `Response` |
| `.response` | the `Response` itself | the value as it is |

The content is read before the result is shown.  So the loading block stays until all of it has arrived, and JSON which cannot be read goes to the `*catch`.

### Where it goes

- **`*then="res"`** gives the result the name `res`.
- **`*then`** without a name, or no `*then` on a fetch, makes it the default store value.  That is what `%`, `%%` and `|name` use when they have no value of their own.

The same goes for `*catch="err"` and `*catch`.

Only a name can be used.  Anything else, such as a function, logs `not a name`.  To run code with the result, use `()` on the block: `*then="res" ()="count = res.count"`.

**Nothing is printed unless a directive does it.**  `<div *get="/part"></div>` gets the response, but shows an empty element.

**The default store value starts empty** in every block of a promise.  Until there is a result, `%%` prints nothing and `|name` sends nothing, and never the default store value from around the element:

```html
<section $="'outer'">
  <div *get="/part" %>Loading</div>   <!-- "Loading", not "Loadingouter" -->
  <div *then="res" %></div>           <!-- empty, because the result is in `res` -->
</section>
```

So with a name, a `|name` needs a value too: `*then="res" |main="res"`.  With only `|main` nothing is sent, because the result is in `res`.

## Errors

These go to the `*catch`:

| Cause | Its value |
| --- | --- |
| A response with a status outside 200–299 | the `Response` |
| A network failure | an `Error`, which has no `status` |
| JSON which cannot be read | a `SyntaxError` |
| A promise which is rejected | whatever it was rejected with |

- **Without a `*catch`** the error is logged.  The block on display is removed, except for a `*@` trigger, which stays.
- **A cancelled request is not an error.**  It is neither shown nor logged.
- **The content of a `Response` can only be read once.**  Printing `err` reads it.

### `.keep`

`*catch.keep` shows the error **after** the block on display, instead of replacing it.  The error is removed as soon as the next request starts.

It is meant for a `*@` trigger, so that it can be used again:

```html
<button *@click *get="/part">Load</button>
<div *then="res" %%res></div>
<div *catch.keep="err">Failed, try again</div>
```

It also works without an event.  A result which is already shown then stays when a later request fails.  But a loading block stays too, so "Loading" would be shown next to the error.

## When it runs again

Without `*@`, a promise directive is an effect.  It runs again when a variable changes which its expression or one of its settings uses, such as `token` in `+headers="{Authorization: token}"`.

**The newest run always wins.**  A new run cancels the request of the one before it.  An older result which still arrives is ignored, so a slow response can never replace a newer one.

Cancelling only stops the browser from waiting.  The server may already have handled the request, which matters for a `*post`.

**What is shown in between** depends on the loading block:

- With one, it replaces the old result while the new one loads.
- Without one, the old result stays until the new one is there.

## Starting with an event

```html
<button *@click *post.json="/like" *then="res" ()="likes = res.count">Like</button>
```

`*@click` changes two things: when the directive starts, and that its element stays.

### What starts it

- **Only the event.**  The expression and the settings are read at that moment, and a variable which changes later does nothing until the next event.
- **An element can have several**, such as `*@click *@mouseenter`.  Each has its own modifiers, and they share one request, so the newest wins.
- **The modifiers are those of [`@`](../../README.md#event-handler)**, such as `.once`, `.debounce`, `.key`, `.window` and `.prevent`.
- **It has no value.**  One is ignored with a warning.
- **On a `<meta>`** it uses the events of the element around it, as `@` does.

The browser still does what it always does.  Use `*@click.prevent` to keep a link from loading a page.

### Forms

A fetch directive on a `<form>` starts with its `submit` event, and not at once.  `*@submit.prevent` is not needed.

- **The form gets a `method` and an `action`**, which follows the expression.  HTML only has `get` and `post`, so any other method is `post` there.  The request has the real one.
- **The fields are the body**, with the button which sent the form.  They are encoded as the `enctype` of the form says.
- **`*get` and `*delete` put them in the URL**, and replace what comes after a `?` in it, as the browser does.
- **`+body` replaces the fields**, also one from a scope around the form.  With `null` there is no body.
- **Other events**, such as `*@input.debounce(300)`, send the form as well.  It can still be submitted.
- **On another element** only a `*@submit` sends the fields of the form, such as on a `<meta>` in the form.  There `.prevent` is needed.  A `*@click` on a button in the form does not send them.
- **The form stays**, as any trigger does.  Its fields are not cleared.

### The trigger stays

The element is shown before the first event, and stays while loading.  What happens then depends on the next element:

| | Result | Error |
| --- | --- | --- |
| Nothing on the next element | the element stays | it stays, and the error is logged |
| `*then` | is replaced | it stays, and the error is logged |
| `*catch` | the element stays | is replaced |
| `*catch.keep` | the element stays | it stays, with the error after it |

While it stays, it is the same element and not a copy.  So it keeps the focus and what was typed in it, and it can be used again.  Once it is replaced, its events are gone too.

Without a URL, or with a `null` promise, the event does nothing and the element stays.  An error from the last time is still removed.

A `*catch` on the trigger itself has no use.  The element stays, and the error is logged as if there was no `*catch`.

### Before there is a result

The name of a `*then` on the trigger exists from the start, but is `undefined`.  So `%="res.count"` fails before the first event, and `%="res?.count"` works.

## When other directives run

**Without `*@`**, all directives of an element run together, each time their block is shown:

| Element | Its directives run |
| --- | --- |
| The element of the fetch or `*await`, as the loading block | while loading, before there is a result |
| The element of a fetch without a `*then` on the next element | when a result arrives, and again for every new one |
| `*then` or `*catch` | when that block is shown |

**With `*@`**, the element is shown before anything has happened, so its directives are split.  What shows runs at once, and what acts waits for the result:

| Runs at once | Runs for every result |
| --- | --- |
| `%`, `%%`, `?name`, `@name`, `$name` and the others | `()` and `\|name` |

- **They run for every result**, also when it is equal to the last one.  They do not run for an error.
- **`()` is still an effect.**  Between two results it also runs again when a variable which it uses changes.
- **They also run when a `*then` replaces the element**, just before it does.
- **This is only for the element itself.**  A `()` on an element inside it runs at once.

`%%.replace` removes the content of its element at once, and not when the result arrives.  A trigger with it is empty until then.

## Leaving and returning to the page

When a component is taken out of the page and put back:

- **A running request is not cancelled.**  Its result is there when the component returns.
- **Nothing is sent again**, unless a variable which it uses has changed in the meantime.
- **The events of a `*@` stop** while it is away, and work again afterwards.

When the block around a promise directive is removed, such as by an `*if`, its request is cancelled.  If the block comes back, it starts from the beginning.
