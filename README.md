
# Starcom - Shadow Template Augmented Reactive Components

Starcom is a buildless declarative [custom element](https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_custom_elements) framework.

- `25.7k` minified
- `12.3k` gzipped

**Notice** This technology is currently unversioned.

### Installation

```html
<script src="/js/starcom.js" type="module"></script>
```

### Declare Components

Create a template with a `*com` attribute. It will be registered as a custom element using shadow dom.  You can then use that element normally anywhere on your page.

```html
<template *com="my-component">
  This is a component.
</template>

<!-- Use the custom element normally anywhere, even from within another framework. -->
<my-component></my-component>
```

For the event lifecycle use the element callbacks `attributeChangedCallback`, `connectedCallback`, `disconnectedCallback`.

```html
<template *com="my-component">
  <script>
    // This function will be merged into the custom element prototype.
    export function connectedCallback() {
      console.log('Element has been added to the DOM.')
    }

    export default class extends HTMLElement {
      disconnectedCallback() {
        console.log('Element has been removed from the DOM.')
      }
    }
  </script>
</template>
```

Moving a component in one step, such as with `append`, keeps its state and does not run `connectedCallback` or `disconnectedCallback`.  Use `connectedMoveCallback` to react to a move.

### App

Create an immediately executed component app with an empty `*com` attribute.

```html
<template *com>
  <script>alert('popup component')</script>
</template>
```

### Theming

Element IDs are sandboxed via shadow dom.

```html
<template *com>
  <header id="header">Stylized Component</header>
  <main>Component Body</main>

  <style>
    #header {
      color: green;
    }
    main {
      color: blue;
    }
  </style>
</template>
```

## Normal Directives

| Symbol | Description |
| ------ | ----------- |
| [`$`](#variables) | variables |
| [`@`](#event-handler) | event handler (of the element, of the container on a `<meta>`, or of the window with `.window`) |
| [`%`](#print-clean-text) | text (clean text) |
| [`%%`](#print-raw-html) | html (unescaped HTML) |
| [`--`](#css-custom-properties)<br>[`$--`](#css-custom-properties) | [CSS Custom Property](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Cascading_variables/Using_custom_properties) |
| [`?`](#props) | pass a value to a prop, a form field or an attribute (offers special case ?class and ?style) |
| [`?@`](#two-way-binding) | prop or form field in both directions |
| [`()`](#reactive-effect) | effect runner |
| [`\|`](#piping) | send to a pipe |
| [`\|%`](#piping)<br>[`\|%%`](#piping) | print the messages of a pipe as text / html |
| [`\|@`](#piping) | handle the messages of a pipe |

### Essential Examples

```html
<!-- Declare count to zero, prints count, increments count on click -->
<div $count=0 %count @click="count++"></div>
```

Directives can also be used on a `<meta>` [void element](https://developer.mozilla.org/en-US/docs/Glossary/Void_element), which leaves no element behind.

- Its variables and effects belong to the scope around it.
- `%` and `%%` print in its place.
- `@` handles [events of its container](#event-handler), or of the window with `.window`.
- [Branch directives](#branch-directives), such as `*if`, `*each` and `*get`, work as on any other element.
- `?` has no use on it, because there is no element to set an attribute on.

```html
<!-- Use meta block to declare variable for entire scope -->
<meta $count=0>
<!-- Print count -->
<meta %count>
<!-- Increment count -->
<div @click="count++">Increment</div>
```

### Event Handler

```html
<div @click="alert('here')">here</div>
<div @click="() => alert('there')">there</div>
```

Use the `.once` modifier to only handle the first event.

```html
<button @click.once="alert('only once')">Click me</button>
```

Give it a number to handle more of them, such as `.once(3)` for the first three.

Use `.debounce` to wait until the events stop, and then only handle the last one.  Use `.throttle` to handle the first event and ignore the ones which follow it for a while.  Both take the [time](#amounts-of-time) to wait, which is 250 milliseconds by default.

```html
<input @input.debounce(300)="search($event.target.value)">
<button @click.throttle(1s)="save()">Save</button>
```

Use `.prevent` to stop what the browser does by default, such as loading a page when a form is submitted.  It also works without a handler.

```html
<form @submit.prevent="save()">...</form>
<div @contextmenu.prevent>No menu here</div>
```

Use `.self` to ignore events which come from an element inside, such as to close a dialog with a click next to it.

```html
<div class="backdrop" @click.self="open = false">
  <div class="dialog">A click in here does not close it</div>
</div>
```

Use `.outside` to handle events from anywhere on the page except the element, such as to close a menu.

```html
<button @click="open = true">Menu</button>
<ul *if="open" @click.outside="open = false">...</ul>
```

Use `.stop` to keep an event from the elements around this one, such as for a button in a row which can be clicked.  It also works without a handler.

```html
<li @click="open(item)">
  <button @click.stop="remove(item)">Delete</button>
</li>
```

Use `.key` to only handle some keys, by their [name](https://developer.mozilla.org/en-US/docs/Web/API/UI_Events/Keyboard_event_key_values) in lower case, or `space`.

```html
<input @keydown.key(enter)="add()" @keydown.key(escape)="cancel()">
<div tabindex="0" @keydown.key(enter,space)="open()"></div>
```

Use `.hold` to only handle a click or a key while `ctrl`, `shift`, `alt` or `meta` is held.  With more than one, all of them must be held.

```html
<li @click.hold(shift)="selectRange(item)">
<textarea @keydown.key(enter).hold(ctrl)="send()"></textarea>
```

Use the `.window` modifier to handle an event of the window, such as a key which is pressed anywhere on the page.

```html
<input @keydown.window="$event.key === '/' && focusSearch()">

<meta @hashchange.window="route = location.hash">
<meta *if="open" @resize.window.debounce(100)="measure()">
```

On a `<meta>` without `.window`, `@` handles the events of the element which contains it.  At the top level of a component that is the component itself.

```html
<!-- A click anywhere on the component -->
<meta @click="count++">

<ul>
  <!-- A click anywhere in the list, but only while it can be edited -->
  <meta *if="editable" @click="select($event.target)">
  <li>One</li>
</ul>
```

An event handler only listens while the component is in the page, and with an `*if` only while the condition is true.

Event names are always kebab-case, so `@my-event` handles an event named `my-event`.

```html
<my-component @my-event="save($event.detail)"></my-component>
```

### Variables

```html
<meta
  $var1=5
  $var2=2
>

<!-- Print var1 -->
<meta %var1><br>
<!-- Print var2 -->
<div %var2></div>
<!-- Print dynamic expression -->
<div %="var1 + var2"></div>

<div @click="var1++">Increment var1</div>
<div @click="() => var2++">Increment var2</div>

<script>
  export function reset() {
    this.$var1 = 5
    this.$var2 = 2
  }
</script>
```

A script has the variables of its component as `this.$name`.  In a template `this` is the component too, so the same code works in both.

A variable can have one of the modifiers `save`, `cache`, `calc` or [`pipe`](#piping).  Add [`component` or `window`](#shared-variables) to share it.

```html
<meta
  $normal=0
  $persist.save=0
  $share.component=0
  $total.calc="() => normal + persist + share"
>

<!-- Normal variable -->
<button @click="normal++"><meta %normal> times</button>

<!-- Changes will be synchronized across all elements of the same name. -->
<button @click="share++"><meta %share> times</button>

<!-- Will be both synchronized and persisted across all instances of this web component. -->
<button @click="persist++" %="`${persist} times`"></button>

<div>You have clicked a total of <meta %total> times</div>
```

`.save` and `.cache` both keep a value after a reload.  Give them a [time](#amounts-of-time) to forget it, so that the variable starts with its default again.  This is checked when the page is loaded.  Only a changed value is stored, and `$reset` removes it.

```html
<!-- Forget it 30 days after the last visit -->
<meta $theme.save(30d)="'light'">
<!-- Forget it 7 days after the last change -->
<meta $dismissed.cache(7d)=false>
```

Without a name, `$` sets the default store value, which `%` and `%%` print when they have no name or value either.  A [fetch](#promises-and-fetch) puts its result there too.  It cannot be changed afterwards, but with `.calc` it follows other variables.  `.component`, `.window`, `.save`, `.cache` and [`.pipe`](#piping) need a name.

```html
<div $="'hello'" %></div>

<meta $count=0>
<button @click="count++" $.calc="() => count * 2" %></button>
```

#### Shared variables

| Modifier | Shared by |
| -------- | --------- |
| `.component` | every component of the same name (always the case for `.save` and `.cache`) |
| `.window` | every component which declares it |

```html
<template *com="user-login">
  <meta $user.window="'guest'" $theme.save.window="'light'">
  <button @click="user = 'Ann'">Log in</button>
</template>

<!-- Without a value it uses the default of the other component -->
<template *com="user-name">
  <meta $user.window>
  <b %user></b>
</template>
```

Variables are shared when their name, kind and reach are the same, so `$theme.window` is not `$theme.save.window`.  Only give one of them a default.  `.calc` and `.pipe` cannot be shared.  Declare a `.window` variable at the top level of a component.

#### Reset variables

`$reset` sets every variable which its function reads back to its default.  A shared variable is reset everywhere.

```html
<meta $size=12 $filters="[]">
<button @click="$reset(() => size)">Reset size</button>
<button @click="$reset(() => [size, filters])">Reset both</button>
```

#### Amounts of time

Every time is in milliseconds, unless it has a unit: `ms`, `s` (seconds), `m` (minutes), `h` (hours) or `d` (days).  So `.debounce(1500)`, `.throttle(2s)`, `.save(12h)` and `.expire(5s)` all work.

### Text Handling

`%` and `%%` print after the existing content of their element.  On a `<meta>` they print in its place instead.

| Modifier | Description |
| -------- | ----------- |
| `.append` | print after the existing content (default) |
| `.prepend` | print before the existing content |
| `.replace` | remove the existing content, including its directives |
| `.once` | print the first value and ignore later changes |

`.append`, `.prepend` and `.replace` are ignored on a `<meta>`, except when it prints a [pipe](#piping).  An element can have more than one text directive.

```html
<div $name="'world'" %name>Hello </div>
```

#### Print clean text

```html
<div $val="'hello'" %val></div>
```

```html
<!-- Declare and print on one element -->
<div $count="0" %count @click="count++"></div>
```

```html
<div %="'hello1'"></div>
```

#### Print raw html

Only use `%%` with content which you trust, because it can run scripts.  Use `%` for anything else, such as text which a user has entered.

```html
<div $val="'<div>hello</div>'" %%val></div>
```

```html
<div %%="'<div>hello</div>'"></div>
```

### Props

A prop is a value which a component can be given from outside.  Add one with `$name` on a `<param>` [void element](https://developer.mozilla.org/en-US/docs/Glossary/Void_element).  It is a property of the element, an attribute which can set it, and a variable inside the component.

| Modifier | Description |
| -------- | ----------- |
| `.int` | round the incoming value to a whole number |
| `.num` | convert the incoming value to a number, such as `0.5` |
| `.json` | read the attribute as JSON, such as `points="[3, 5]"` |
| `.flag` | true for any value except `false`, `null` and `undefined`, like a boolean attribute |
| `.reflect` | also write the value to the attribute whenever it changes, such as for a CSS selector |

```html
<template *com="my-counter">
  <param $count.int=0>
  <button @click="count++"><meta %count> times</button>
</template>

<my-counter count="5"></my-counter>

<!-- Use the '?' directive to pass a variable to a prop -->
<my-counter $count=5 ?count="count"></my-counter>
<!-- If the prop and the variable have the same name then it can be shortened -->
<my-counter $count=5 ?count></my-counter>
```

On a component, `?` sets a prop to the value itself, so it can be an array, an object or a function.  The attribute only changes with `.reflect`.

```html
<template *com="my-list">
  <param $items="[]" $save $open.flag.reflect>
  <p *each="item in items" %item></p>
  <button @click="save(items)">Save</button>
</template>

<meta $list="['a', 'b']" $store="items => console.log(items)">
<my-list ?items="list" ?save="store" ?open="true"></my-list>
```

- An array or object is shared, not copied.  Replace it to update both components (`list = [...list, 'c']`), or call `this.$trigger(() => this.$list)` after changing it in place.
- `null` and `undefined` give the default.
- Any other name sets an attribute, such as `?href` or `?aria-label`.  `false`, `null` and `undefined` remove it.
- An `aria-` attribute is written as `"true"` or `"false"`, such as `?aria-expanded="open"`.  Only `null` and `undefined` remove it.
- On an `<input>`, `<select>` or `<textarea>`, `?value` and `?checked` set the property, so they also update what the user has edited.  Put `?value` after `?min` and `?max`.

#### Two-way binding

Use `?@` to also set the variable when the user changes a form field, or when a component changes its prop.

```html
<meta $name $age=18 $agree=false $total=0>

<input ?@value="name">
<input type="number" ?@value="age">
<input type="checkbox" ?@checked="agree">
<my-counter ?@count="total"></my-counter>
```

A number or range field gives a number, or `null` when it is empty.  A property of an object works too, such as `?@value="user.name"`.

#### Flags

A `.flag` prop works like `disabled` in HTML: it is true when the attribute is present, even as `open="false"`.  To pass `false`, leave the attribute out or use an expression with the `?` directive, such as `?open="false"`.

| Usage | Value of `open` |
| ----- | --------------- |
| `<my-list></my-list>` | `false` |
| `<my-list open></my-list>` | `true` |
| `<my-list open="false"></my-list>` | `true`, because the attribute is present |
| `<my-list ?open="true"></my-list>` | `true` |
| `<my-list ?open="false"></my-list>` | `false` |

With `.reflect`, `true` writes the attribute as `open=""` and `false` removes it.

#### Component options

Set options of the component itself with `+` on a `<param>`.

| Option | Description |
| ------ | ----------- |
| `+mode="open"` | open the shadow root, which is closed by default |
| `+slot-assignment="manual"` | fill slots from a script with `slot.assign()` |
| `+delegates-focus` | focusing the component focuses its first input |
| `+internals` | add [`this.$internals`](https://developer.mozilla.org/en-US/docs/Web/API/ElementInternals), such as for form fields |
| `+extends="p"` | extend a built-in element, used as `<p is="my-note">` (not in Safari) |

```html
<template *com="my-note">
  <param +mode="open" +extends="p">
  <slot></slot>
  <script>
    export default class extends HTMLParagraphElement {}
  </script>
</template>

<p is="my-note">Hello</p>
```

#### Share variables between components

`?` passes the current value and passes it again when it changes.  When the component changes its prop, the value outside stays the same.  Use [`?@`](#two-way-binding) or an event to send it back, or share variables in one of these ways:

```html
<!-- Give access to all of the variables: the component can use `store.count` and `store.count++` -->
<my-child ?store="$data"></my-child>

<!-- Give a single signal: the component reads it with `cell()` and writes it with `cell(5)` -->
<meta $cell>
<my-child *if="cell" ?cell></my-child>
<script>
  export function connectedCallback() {
    this.$cell ??= this.$signal(0)
  }
</script>
```

### Reactive Effect

```html
<meta
  $count=0
  ()="console.log(`count from template: ${count}`)"
>
<div @click="count++">Increment</div>

<script>
  export function connectedCallback() {
    this.$effect(() => {
      console.log(`count from script: ${this.$count}`)
    })
  }
</script>
```

Use the `.once` modifier to run an effect a single time and ignore later changes.

```html
<meta $count=5 ().once="console.log(`count started at: ${count}`)">
```

#### Notes

- An effect with a cleanup, such as `().once="() => { start(); return stop }"`, always runs again, because its cleanup ran when the component was removed.
- An effect made with `this.$effect` ends when the component is removed.  Make it in `connectedCallback`, which runs again.
- Hiding a component with `?hidden` also keeps its state, but its effects keep running.

### Helper Functions

A function which starts with `$` works in a template, and with `this.` in a script.

```html
<meta $list="[]">
<button @click="list.push(1); $trigger(() => list)">Add <meta %="list.length"></button>

<button @click="$one('dialog').showModal()">Open</button>
<dialog>Hello</dialog>
```

| Function | Description |
| -------- | ----------- |
| `$one`, `$all` | find elements inside the component |
| `$trigger` | update what uses a variable which was changed in place |
| [`$reset`](#reset-variables) | set variables back to their default |
| [`$effect`](#reactive-effect) | run a function again when its variables change (in a template use `()`) |
| `$signal`, `$computed` | make a signal, or one which follows others |
| [`$import`](#importing-from-a-script) | load components |
| [`$get`, `$post`, ...](#fetch-helpers) | fetch |

### CSS Custom Properties

It's possible to bridge the gap between JS and CSS using `--` and `$--` directives to pass variables to CSS using [CSS Custom Properties](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Cascading_variables/Using_custom_properties).

```html
<my-color></my-color>
<my-color color="purple"></my-color>

<template *com="my-color">
  <!-- Create a prop which is green by default -->
  <param $color="'green'">
  <!-- Have the CSS custom property follow the prop -->
  <meta --color>

  <!-- Print the current color of the component -->
  <meta %color> color component

  <!-- Define the Shadow Root Host color using the CSS custom property -->
  <style>
    :host {
      color: var(--color);
    }
  </style>
</template>
```

### Piping

A pipe sends messages to other parts of a component.  Declare it with `$name.pipe` before it is used.  It is for the element and what is inside it, or for the whole component on a top-level `<meta>`.

```html
<meta $cart-pipe.pipe $log-pipe.pipe $count=0>
<button @click="count++">Increment</button>

<!-- Send a value, again on every change -->
<meta |cart-pipe="`${count} items`" |log-pipe="`<li>${count}</li>`">

<!-- Send from code -->
<button @click="cartPipe = 'Added'">Add</button>
<button @click="cartPipe.send('Added', 5000)">Add</button>

<!-- Print each message as text or raw HTML.  The content stays until the first message. -->
<div |%cart-pipe>Cart is empty</div>
<div |%%cart-pipe>Cart is empty</div>
<!-- Use .append or .prepend to add each message instead of replacing the content -->
<ul |%%log-pipe.append></ul>

<!-- Handle each message -->
<meta |@log-pipe="console.log($msg)">
<!-- Add each message to an array -->
<meta $lines="[]">
<meta |@log-pipe="lines">
```

A pipe at the top level is also `this.$cartPipe` in a script, and `el.$cartPipe` on the element.

An unnamed value sends the default store value, so a fetch result can be placed out-of-band.

```html
<meta $cart-pipe.pipe>
<meta *get="/cart.html" |cart-pipe>

<div |%%cart-pipe></div>
```

- Every listener gets each message once and in order, also when two messages are equal.
- `|@name` with the path of an array, such as `lines` or `state.lines`, changes the array in place and updates what depends on it.  The variable can be replaced later.  While it is not an array, messages are skipped with a warning.
- A promise is sent once it has resolved, and a `Response` is sent as its text.
- `undefined` is never sent, so nothing is sent before there is a value.
- The variable holds the pipe and not its last message, so `%name` does not print the messages.
- Use the `.once` modifier to only send, print or handle the first message.  A listener also takes a number, such as `|@name.once(3)`.  `|@` also takes `.debounce` and `.throttle`.

#### How long a message is valid for

A listener which starts late, or again, gets the messages which the pipe has kept and which it has not had yet.  The sender determines how long that is, as an [amount of time](#amounts-of-time).

| Sent with | Kept until |
| --------- | ---------- |
| no limit | the next message is sent |
| `.expire(5s)` or `send(message, '5s')` | 5 seconds have passed, even if newer messages arrive |
| `.expire(0)` or `send(message, 0)` | not kept, so only current listeners get it |

A listener can also use `.expire`, to only accept younger messages.  The maximum is 10 seconds, and a higher value is lowered to it with a warning.  A message which has been printed stays on the page after it expires.

```html
<meta $notice-pipe.pipe $notice="'Saved'" $count=0>

<!-- The pipe drops the message after 10 seconds -->
<meta |notice-pipe.expire(10s)="notice">
<!-- Only accept a message which is less than 1 second old -->
<div |%notice-pipe.expire(1s)></div>
<!-- Only messages which are sent while it is listening -->
<meta |@notice-pipe.expire(0)="count++">
```

### Branch Directives

- [*if](#conditionals) and (`*else`, `*else-if`)
- [Promises and Fetch](#promises-and-fetch) (`*await`, `*get`, `*query`, `*post`, `*put`, `*patch`, `*delete`) and (`*then` `*catch`)
- [*each](#loop-iteration)
- [*use](#dynamic-component-creation)

Branch directives also work on a `<meta>`, which leaves no element behind.  Only `*use` does not, because it needs a `<template>`.

```html
<!-- Print, send to a pipe or run an effect only while a condition is true -->
<meta *if="error" %="error.message">
<meta *else %="'No errors'">

<!-- Print a list without an element for each row -->
<meta *each="n in 10" %n>
```

A variable made on such a `<meta>`, such as `<meta *if="ready" $count=5>`, can only be used on the `<meta>` itself.

### Conditionals

`*else-if` and `*else` elements must directly follow an `*if` or `*else-if` sibling.

```html
<meta $count=0>
<button @click="count++">Increment</button>

<div *if="count === 0">Zero</div>
<div *else-if="count < 5">Less than five</div>
<div *else>Five or more</div>
```

### Loop Iteration

```html
<div *each="n in 10" @click="alert(n)" %n></div>

<meta $arr="['a', 'b', 'c']">
<div *each="c in arr" %c></div>

<!-- Name the index (default `index`).  For an object, the second name is the key and a third is the index. -->
<div *each="c, i in arr" %="`${i}: ${c}`"></div>
<div *each="(value, key, i) in {x: 1, y: 2}" %="`${i}. ${key} = ${value}`"></div>
```

When the source changes, rows are kept and updated instead of rebuilt, so their elements keep their state, such as the text and focus of an input.  Rows are matched by position, or by a `+key` expression when one is given.  With a key, a reordered row moves with its item.  Focus is only kept in browsers which support [moveBefore](https://developer.mozilla.org/en-US/docs/Web/API/Element/moveBefore).

```html
<meta $todos="[{id: 1, text: 'one'}, {id: 2, text: 'two'}]">
<button @click="todos = [...todos].reverse()">Reverse</button>
<label *each="todo in todos" +key="todo.id">
  <meta %="todo.text"> <input>
</label>
```

A variable made on the row element, such as `$up="c.toUpperCase()"`, keeps its first value when its row is kept.  Use `$up.calc="() => c.toUpperCase()"` for a value which stays up to date.

### Promises and Fetch

`*await`, `*then`, `*catch` promise handling with [Svelte-like](https://svelte.dev/docs/svelte/await) syntax.

```html
<meta
  $set-promise="() => new Promise(resolve => setTimeout(resolve, 1000))"
  $p="setPromise()"
>

<button @click="p = setPromise()">Reset</button>

<div *await="p">
  pending
</div>
<div *then>
  resolved
</div>
```

While the value is `null` or `undefined` nothing is shown.  So a button can start a promise, or a fetch.

```html
<meta $url>
<button @click="url = '/content.html'">Load</button>
<button @click="url = null">Clear</button>

<div *get="url">Loading</div>
<div *then="res" %%res></div>
```

`*get`, `*query`, `*post`, `*put`, `*patch`, `*delete` fetch directives can be used as the promise initiator.  The text of the response will be the unnamed default store value.  The `%%` raw html directive can be used to print it.

A URL which starts with `/`, `./`, `../`, `http://` or `https://` needs no quotes.  Any other value is an expression.  Start it with `~/` for a file next to the component, such as `~/users.html`.

```html
<!-- *get creates and stores a fetch promise to the default store value -->
<!-- %% prints raw html from the default store value -->
<div *get="/content.html" %%></div>
```

Use `.json` to get the data of a JSON response instead of its text.

```html
<div *get.json="/users">Loading</div>
<ul *then="users">
  <li *each="user in users" %="user.name"></li>
</ul>
<div *catch="err">Failed</div>
```

Use `.response` to get the `Response` itself, such as for its `status` or `headers`.  Both also work on an `*await`, such as `*await.json="$get('/users')"`.

A response with an error status (any status outside 200-299) goes to `*catch` with the `Response` as its value.  A network failure also goes to `*catch`, but its value is an `Error`, which has no `status`.  Without a `*catch` nothing is shown and the error is logged to the console.

```html
<div *get="/content.html">Loading</div>
<div *then="res" %%res></div>
<div *catch="err">Failed: <meta %="err.status"> <meta %%err></div>
```

A response can only be read once, so print `err` once, or read it yourself, such as the data of a JSON error with `%="err.json().then(data => data.message)"`.

#### Start with an Event

Use `*@` with the name of an event to start a fetch or an `*await` when it happens.  The element stays, and can be used again.

```html
<meta $main-pipe.pipe $likes=0 $id=1>

<button *@click *get="`/users/${id}`" |main-pipe>User</button>
<button *@click *post.json="/like" *then="res" ()="likes = res.count">Like</button>
<main |%%main-pipe></main>
```

A `*then` or `*catch` on the next element replaces it.  Use `*catch.keep` to show the error after it instead, so that it can be tried again.

```html
<button *@click *get="/part">Load</button>
<div *then="res" %%res></div>
<div *catch.keep="err">Failed, try again</div>
```

`*@` is a short form.  The second example does the same with a variable, except that its button is already gone while loading.

```html
<!-- Short -->
<button *@click *get="/part">Load</button>
<div *then="res" %%res></div>
<div *catch="err">Failed: <meta %="err.status"></div>

<!-- Long -->
<meta $started=false>
<button *if="!started" @click="started = true">Load</button>
<template *else>
  <meta *get="/part">
  <div *then="res" %%res></div>
  <div *catch="err">Failed: <meta %="err.status"></div>
</template>
```

- `()` and `|name` on the element run for every response.  Its other directives run at once, so use `%="res?.count"` for a value which is not there yet.
- Only the event starts a request, and not a variable which changes.  A new request replaces the one before it.
- It takes the modifiers of an [event](#event-handler), such as `*@submit.prevent` or `*@input.debounce(300)`, and an element can have several events.

#### Forms

A fetch directive on a `<form>` is its `method` and `action`.  It sends the fields when the form is submitted, without loading a page.

```html
<form *post="/users">
  <input name="email"> <button>Save</button>
</form>
<div *then>Saved</div>
<div *catch.keep="err">Failed: <meta %="err.status"></div>
```

- `*get` and `*delete` put the fields in the URL, such as `/search?q=cat`.
- Another event can send it too, such as `*@input.debounce(300)` for a search while typing.
- Use `+body` to send something else.
- Add `enctype="multipart/form-data"` to a form with files, as usual.

#### Fetch Helpers

An event can also make the request itself.  Use `$get`, `$query`, `$post`, `$put`, `$patch` and `$delete`, or `this.$post` in a script.  They give a promise, and an error status goes to `*catch` as above.

```html
<meta $saved>
<form @submit.prevent="saved = $post('/users', $event)">
  <input name="email"> <button>Save</button>
</form>

<div *await="saved">Saving</div>
<div *then>Saved</div>
<div *catch="err">Failed: <meta %="err.status"></div>
```

An `$event` as the body sends the fields of its form.  Use the event before any `await`, because it has no form after that.

`$get` and `$delete` take a URL and the [options](https://developer.mozilla.org/en-US/docs/Web/API/RequestInit) of `fetch`.  The others take a URL, a body and the options.

A script can start a request when the component is added to the page, and the template shows the result.

```html
<template *com="user-list">
  <meta $users>

  <!-- The await block does not begin until $users is defined. -->
  <div *await="users">Loading</div>
  <div *then="res" %%res></div>
  <div *catch="err">Failed: <meta %="err.status"></div>

  <script>
    export function connectedCallback() {
      setTimeout(() => {
        this.$users = this.$get('/users.html')
      }, 1000)
    }
  </script>
</template>
```

#### Fetch Settings

Use `+` with the name of an option, such as `+headers`, `+cache`, `+credentials`, `+mode`, `+signal` or `+body`.  It is for every fetch directive and helper in the same scope and the ones inside, where each setting can be replaced.  Use `+options` to give several at once.

```html
<meta $token="'abc'">
<meta +headers="{Authorization: token}" +cache="'no-store'">

<div *get="'/messages'" %%></div>

<section +cache="'default'">
  <!-- Only for this request, and the content which it shows -->
  <div *get="'/news'" +headers="{Accept: 'text/html'}" %%></div>
  <button @click="$post('/seen', null, {keepalive: true})">Seen</button>
</section>
```

- Headers are combined, so `/news` gets both `Authorization` and `Accept`.  A header which is `null` or `undefined` is removed.
- Headers are only sent to your own site, because they can have a secret.  Use `+headers.remote` to also send them to other sites, such as an API on another domain.
- What is given to a helper replaces only that setting.  Its headers are always sent.
- A fetch directive runs again when a variable in a setting changes, such as `token`.
- A component does not get the settings of the component around it.

#### Promises on a `<meta>`

Promise directives on a `<meta>` are useful to send a result to a [pipe](#piping).

```html
<meta $cart-pipe.pipe $error-pipe.pipe>

<!-- Send the response to a pipe -->
<meta *get="/cart.html" |cart-pipe>

<!-- Send the error to another pipe -->
<meta *get="/cart.html">
<meta *then="res" |cart-pipe="res">
<meta *catch="err" |error-pipe="err.status">

<!-- Print the response in this place -->
<meta *get="/content.html" %%>
```

A fetch without a `*then` shows its own element once the response is there.  The response is only printed where a directive such as `%%` does so, which prints nothing until then.

```html
<meta *post="/log" ()="console.log('logged')">
```

#### Dynamic Component Creation

`*use` creates a component whose name or path comes from a variable.

```html
<dyn-amic name="my-other-component"></dyn-amic>

<template *com="dyn-amic">
  <param $name>

  <template *use="name"></template>
</template>
```

### Importing

You can use the `source` tag inside of any component to declaratively import component dependencies.

```html
<template *com="my-component">
  <source src="/components/other-component">

  <header>Content</header>
  <other-component></other-component>
</template>
```

```html
<!-- /components/other-component.html -->

<div>This is another component.</div>
```

A path without an extension is a `.html` file.  You may also write the extension.  A path which ends with `/` is a [directory](#importing-components-as-directory).

You may use an [importmap](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap) for component paths.

Paths which start with `/`, `./` or `../` are relative to the page, as in any HTML.  Paths which start with `~/` are relative to the folder of the component.  This is the same everywhere in a component: in attributes, scripts and styles.

```html
<source src="~/other-component">
<img src="~/logo.png">
```

Use a `base` element to reduce redundancy.  Settings on `base` are sticky until the next `base`.

```html
<script type="importmap">{
  "imports": {
    "@com/": "/components/"
  }
}</script>

<template *com>
  <source src="@com/widget-component-one">
  <base href="@com/">
  <source src="widget-component-two">
  <source src="widget-component-three">

  <widget-component-one></widget-component-one>
  <widget-component-two></widget-component-two>
  <widget-component-three></widget-component-three>
</template>
```

Components can be imported lazily by adding the `"lazy"` attribute to either a `source` or `base` element.

```html
<script type="importmap">{
  "imports": {
    "@com/": "/components/"
  }
}</script>

<template *com>
  <source src="@com/widget-component-one" lazy>
  <base href="@com/" lazy>
  <source src="widget-component-two">
  <source src="widget-component-three">

  <widget-component-one></widget-component-one>
  <widget-component-two></widget-component-two>
  <widget-component-three></widget-component-three>
</template>
```

#### Importing from a script

`this.$import` takes a path, or an element which contains `source` and `base` elements.  The element can be a `<slot>`, a `<template>`, a `DocumentFragment` or any other element.  For a `<slot>` the elements assigned to it are read.

It removes the elements which it reads, and returns the `ident` (`name` and `path`) and the `attributes` of each `source`.

```html
<template class="pages">
  <base href="@com/pages/" lazy>
  <source src="page-one" title="One">
  <source src="page-two" title="Two">
</template>

<script>
  export default class extends HTMLElement {
    async connectedCallback() {
      const pages = await this.$import(this.$one('.pages'))
      console.log(pages.map(({ident, attributes}) => [ident.name, attributes.title]))
    }
  }
</script>
```

`~/` is always the folder of the component which it is written in, also for elements which are given to another component.

### Importing Components As Directory

A component can be a directory.  End its path with `/` to import it.  This is useful for bundling libraries, themes and data files into an easily redistributable component.

```html
<template *com>
  <!-- The `/` at the end makes it a directory. -->
  <source src="/components/complex-component/">
</template>
```

The component is a `.html` file with the same name as its directory.
```
@com/complex-component/
+-- complex-component.html
+-- important_library.js
+-- data_theme.css
+-- field_data.json
```

```html
<!-- /components/complex-component/complex-component.html -->

<header>This component does a lot of complicated things.</header>
<main></main>

<script>
  import lib from '~/important_library.js'
  import data from '~/field_data.json' with { type: 'json' }

  export function connectedCallback() {
    const main = this.$one('main')
    lib.load(data)
    lib.bind(main)
  }
</script>

<style>
  /* This CSS will not escape the shadow dom */
  @import "~/data_theme.css";
</style>
```

Use `~/` for the files of the component, also in `url(~/logo.png)` and ``import(`~/lang/${name}.js`)``.

### Inlining Component Files

A server can put component files into the page, which saves a request for each one.  Set `*com` to the path of the file and use its contents as the template.

```html
<template *com="/components/nested-directory/my-component.html">
  <!-- Contents of the file -->
  <script>
    // Imports /components/nested-directory/library.js
    import lib from '~/library.js'
  </script>
</template>
```

The component is named `my-component` and works as if it had been loaded from that path.  A `source` tag for the same file does not fetch it again.  Paths without an extension, directories (`/`) and [importmap](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap) paths can be used too.

In a template without a path, `~/` is the folder of the page, or of the component file which the template is in.

### Advanced Examples

```html
<template *com>
  <!-- Inline calculation -->
  Exponential:
  <div *each="n in 5">
    <meta %n>, <meta %="n**2">, <meta %="n**3">
  </div>

  <!-- Precalculate (saved to the current sub-scope) -->
  Exponential:
  <div
    *each="n in 5"
    $n1="n**1"
    $n2="n**2"
    $n3="n**3"
  >
    <meta %n1>, <meta %n2>, <meta %n3>
  </div>
</template>
```

### Advanced Theming

You can "pierce" the shadow dom of a component with themes by adding the `*com` attribute to the `style` or `link` element.  Starcom will add this styling to all custom elements by adding it to its `adoptedStyleSheets`.

Use a `link` for a file, because an `@import` does not work in a `<style *com>`.  It does work in the `style` tag of a component.

```html
<!DOCTYPE html>
<html>
  <head>
    <!-- *com on a link or style will cause it to be attached to all components "piercing" it. -->
    <link *com rel="stylesheet" href="/style/bootstrap-5.3.2.min.css">
    <link *com rel="stylesheet" href="/style/test.css">
    <style *com>
      button { border-radius: 4px; }
    </style>
  </head>
</html>
```
