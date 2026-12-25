# Roadmap

This document tracks candidate work. Items are not commitments until prioritized with the project owner.

## Now

### Fetch and Piping Improvements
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

#### Piping Alternative

Replace the receivers (`#`, `##`, `|%%` and `|%!`) with message channels.  A pipe is a stream of messages, not a variable.  The printing side determines what to do with a message, and both sides determine how long it is valid for.  All pipes are global for now.

```html
<!-- Declare the pipes before they are used, in each component which uses them -->
<meta $cart-pipe.pipe $log-pipe.pipe>

<!-- Send the value of any expression, again on every change -->
<meta $count=0>
<meta |cart-pipe="`${count} items`">
<!-- Implicit *then which makes the block a Then Block.  Sends the default store value. -->
<div *get="/cart.html" |cart-pipe></div>
<div *await="promise" *then="res" |cart-pipe="res"></div>

<!-- Send from code, by setting the variable of the pipe or with `send` -->
<button @click="cartPipe = 'Added'">Add</button>
<button @click="cartPipe.send('Added', 5000)">Add</button>

<!-- Print as text or raw HTML.  The content is a placeholder until the first message. -->
<div %%|cart-pipe>Cart is empty</div>
<div %!|cart-pipe>Cart is empty</div>
<!-- Add each message instead of replacing the content -->
<ul %!|log-pipe.append></ul>

<!-- Handle each message -->
<meta $lines="[]">
<meta @|log-pipe="lines = [...lines, $msg]">
```

**Messages**
- Each listener gets every message once and in order, also when two messages are equal.
- All listeners of a pipe get its messages, not only the newest one.
- The sender waits for a promise and reads a `Response` as text before it sends, because a response can only be read once.
- A pipe must be declared with `$name.pipe` before it is used, as with any variable.  This applies to sending, printing and handling.  Each component declares the pipes which it uses, and the same name is the same pipe everywhere.
- Code sends with `name = message` or `name.send(message, expire)`.  Both send every time, also when the message is the same as before.
- Reading the variable gives the pipe, not its last message.  So `name += 'more'` and `%%name` do not work, and `%%|name` prints the messages.
- `@|name` is always a handler, as with other events.  The message is `$msg`.
- Printing replaces the content by default.  `.append` and `.prepend` add to it.
- The printing side chooses raw HTML, and any component can send to a pipe.  So everything sent to a pipe which is printed with `%!|` must be trusted.

**How long a message is valid for**

```html
<meta $notice-pipe.pipe>
<meta $notice="'Saved'" $count=0>

<!-- Sender: the pipe drops the message after 10 seconds -->
<meta |notice-pipe.expire(10000)="notice">

<!-- Listener: only accept a message which is less than 1 second old -->
<div %%|notice-pipe.expire(1000)></div>
<!-- Listener: only messages which are sent while it is listening -->
<meta @|notice-pipe.expire(0)="count++">
```

- `.expire` is set on each directive which sends or receives.  The pipe itself has no such setting.
- In code, the second argument of `send` is the same limit: `noticePipe.send('Saved', 5000)`.  Setting the variable sends without a limit, as does `send` without a second argument.
- The maximum is 10 seconds (`10000`), for `.expire` on either side and for `send`.  A higher value is lowered to it, with a warning.  This limits how long timed messages can add up in a pipe.
- The pipe keeps a message according to its sender:

  | Sent with | Kept until |
  | --- | --- |
  | no limit | the next message is sent |
  | `.expire(5000)` or `send(message, 5000)` | 5 seconds have passed, even if newer messages arrive |
  | `.expire(0)` or `send(message, 0)` | not kept, so only current listeners get it |

- A listener which starts late, or again, gets the kept messages which it has not had yet.  Its own `.expire` can only make the limit shorter.
- The age is in milliseconds and counts from when the message is sent.  For a fetch, this is when the response has been read.
- Dropping a message does not remove it from the page once it is printed.

**Open questions**
- Remove a printed message and restore the placeholder after a time?  This needs another name, because `.expire` on the printing side only limits which messages are accepted.


## Next
- Allow for events and fetches or promises to be combined.
- Allow for multiple events to be assigned to single handler `@[click,hover]="handler"`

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
