# Importing

How components, scripts, styles and other files are found and loaded.  The [README](../README.md#importing) shows how to use them.

- [Ways to get a component](#ways-to-get-a-component)
- [Names and paths](#names-and-paths)
- [What a path is relative to](#what-a-path-is-relative-to)
- [`<source>` and `<base>`](#source-and-base)
- [Lazy components](#lazy-components)
- [`<template *com>`](#template-com)
- [`$import`](#import)
- [Component files](#component-files)
- [Scripts](#scripts)
- [Styles](#styles)
- [Where the code is](#where-the-code-is)

## Ways to get a component

| Written | Where | When it loads |
| --- | --- | --- |
| `<source src="~/my-comp">` | at the top level of a component | when the component which contains it is defined |
| `<source src="~/my-comp" lazy>` | the same | when a component first uses it |
| `<template *com="my-comp">` | in the page or a component, but [not in another template](#template-com) | it is already there, so nothing is downloaded |
| `$import('~/my-comp')` | in a script or an expression | when it is called |
| `<template *use="'~/my-comp'">` | in a component | when its value is a component which is not there yet |

Every component belongs to the whole page.  Once it is defined, any other component and the page itself can use it, without importing it again.

A component does not wait for its `<source>` elements.  A child which is not loaded yet starts working once it is.  So two components can import each other.

## Names and paths

The last part of a component's path is its name.  It starts with a letter and has at least one `-`.  Capital letters become small in the name, but not in the path of the file.

| Written | Name | File |
| --- | --- | --- |
| `/com/my-comp` | `my-comp` | `/com/my-comp.html` |
| `/com/my-comp.html` | `my-comp` | `/com/my-comp.html` |
| `/com/my-comp/` | `my-comp` | `/com/my-comp/my-comp.html` |
| `/com/My-Comp` | `my-comp` | `/com/My-Comp.html` |
| `my-comp` | `my-comp` | `my-comp.html`, next to the file which uses it |
| `@com/my-comp` | `my-comp` | from the import map |

- **The first component of a name is used everywhere.**  Another file with the same name is ignored without a warning, even in another folder.
- **The path of a component cannot have a query or a hash**, such as `my-comp.html?v=2`.
- **A folder needs `~/`, `./`, `../`, `/` or a full URL in front of it.**  `com/my-comp` is an error, unless the import map has `com/`.
- **The import map is only used for a path with a folder.**  An entry for `my-comp` alone is ignored, because a name stands for a file next to the one which uses it.  The `.html` is added first, so an entry for a single file needs it too: `"@com/my-comp.html"`.

## What a path is relative to

| Path | Relative to |
| --- | --- |
| `~/logo.png`, `~/../logo.png` | the folder of the component |
| `/logo.png` | the site of the page |
| `./logo.png`, `../logo.png` | the page |
| `my-comp`, for a component | the folder of the component |

This is the same in attributes, scripts, styles and fetches.  The one exception is a `/`, `./` or `../` path in a variable which is given to `import()`, see [Scripts](#scripts).

```html
<source src="~/my-comp">
<img src="~/logo.png" srcset="~/logo.png 1x, ~/logo-2.png 2x">
<a ?href="`~/${file}.pdf`">Download</a>
<div *get="~/content.html" %%></div>

<script>
  import lib from '~/lib.js'

  export async function load() {
    return this.$get('~/data.json')
  }
</script>

<style>
  @import "~/theme.css";
  .logo { background: url(~/logo.png); }
</style>
```

- **A component without a file** uses the folder of what it is written in, which is the page or the file around its template.
- **In the page itself**, outside of a component, there is no `~/`.  So it is `<template *com="./my-comp">` there, and not `~/my-comp`, which is an error.
- **A path which is given to another component** is for the folder of the component it is written in, such as in `<my-image src="~/logo.png">`.
- **The page** is its `document.baseURI`, so a `<base>` in the head of the page counts too.
- **In a component from another site**, `/` and `./` are still for the page.  Use `~/` for everything which belongs to the component.

### How `~/` is replaced

Starcom replaces `~/` with the full URL of the folder once, when the component is defined.  No elements exist yet, so nothing is requested from a wrong path, and nothing has to watch for changes.

It is found in attributes, scripts and styles: at the start, and after a quote, a backtick, a `(` or a comma.

- **Other text is changed too** when it looks the same, such as `title="~/"` or `'~/'` in a script.  A `~/` after any other text, such as `title="see ~/"`, is kept, and so is the text between the elements.
- **It has to be written as `~/`.**  It is not replaced in `'~' + '/x.js'`, or in a value which comes from somewhere else, such as from a fetch.
- **Only the component itself is searched.**  A `~/` in the page outside of a component, in a file which is fetched or in an imported script or stylesheet is not replaced.

## `<source>` and `<base>`

Only those at the **top level of a component** are read.  Inside another element they do nothing, and neither do those in the page itself.  They are removed when they are read.

A `<base>` applies to each `<source>` after it, until the next `<base>`:

```html
<source src="@com/comp-one">            <!-- @com/comp-one -->
<base href="@com/">
<source src="comp-two">                 <!-- @com/comp-two -->
<base href="~/parts/" lazy>
<source src="comp-three">               <!-- ~/parts/comp-three, and lazy -->
<base>
<source src="comp-four">                <!-- comp-four -->
```

- **`href` is simply put in front of `src`**, so it has to end with `/`.  A full path after a `<base>` is wrong: here `/com/x-y` would become `@com//com/x-y`.
- **Each `<base>` replaces the one before**, including its `lazy`.
- **A `<source>` which cannot be resolved** is logged and left out.  The others still load.

## Lazy components

`lazy` only remembers where a component is.  It is downloaded when its element is first used **inside a component**, also as `<p is="my-comp">`.

- Using it in the page itself, outside of any component, does not load it.
- Any component can use it, not only the one with the `<source>`.
- When a name is lazy in several places, the path which was read last is used.
- When a lazy name is then imported without `lazy`, it loads at once, from its lazy path.

## `<template *com>`

| Written | Result |
| --- | --- |
| `*com="my-comp"` | a component with that name |
| `*com="/com/my-comp.html"` | the same as if it was loaded from that file, with `/com/` as its `~/` |
| `*com` | a component without a name, which is shown in the place of the template |

- Templates are read once the page is loaded, and also when they are added to the page later.  One which is added to the inside of a component later is not.
- One inside another template, such as `<template *if>`, is not read, and logs an error.  Only a `<template *com>` can have others in it.
- A component waits until the templates in it are defined.
- Templates without a name share one component when they have the same content and the same folder.

## `$import`

Use `this.$import` in a script, or `$import` in an expression.

| Given | Result |
| --- | --- |
| a name or a path | Waits until the component is defined, and gives its `name`, `path` and `tpl`.  After an error, which is logged, it gives `undefined`. |
| an element | Reads the `<source>` and `<base>` elements directly inside it, and removes them.  Gives the `ident` (`name` and `path`) and the `attributes` of each `<source>`.  **Does not wait** until they are loaded. |
| anything else | `undefined` |

The element can be a `<slot>`, which gives the elements assigned to it, a `<template>`, a `DocumentFragment` or any other element.

In a `<slot>` or a child of the component, a name without a folder is next to the file which the component is used in.  The same goes for a `~/`, except in the page itself, which has none.

## Component files

A file is only used when all of this is right.  Otherwise an error is logged:

- The status is a success, such as 200.
- The `Content-Type` is `text/html`.
- It does not start with `<!DOCTYPE`.  Many servers send a whole page instead of a 404.

A file is downloaded once, also when several components ask for it at the same time.  After a failed download, the next request tries again.  A component whose script fails is not tried again until the page is reloaded.

## Scripts

The first `<script>` of a component is its module.  Its code has to be inside it, because a `src` is ignored.  Use only one: others in a component file never run, and those in a `<template>` of the page run as ordinary scripts of the page.

| Written | Works |
| --- | --- |
| `import x from '~/x.js'`, `import './x.js'`, `export * from '/x.js'` | yes |
| `import('~/x.js')`, `import('./x.js')` | yes |
| `` import(`~/lang/${name}.js`) ``, `import('./' + name)` | yes |
| `import(path)`, when `path` was written with `~/` in the component | yes |
| `import(path)`, when `path` starts with `/`, `./` or `../` | no, use `import(import.meta.resolve(path))` |
| `import x from 'x'` | when the import map of the page has `x` |

- `import.meta.url` is the URL of the component file.
- `import.meta.resolve(path)` gives the full URL of a path, or of a name in the import map.  A name which is not in it is an error.

The two have a different base, unlike in an ordinary module:

| In `/com/my-comp.html`, used in `/index.html` | Gives |
| --- | --- |
| `import.meta.url` | `/com/my-comp.html` |
| `import.meta.resolve('~/x.js')` | `/com/x.js` |
| `import.meta.resolve('./x.js')` | `/x.js` |
| `new URL('./x.js', import.meta.url).href` | `/com/x.js` |

They are all full URLs, which also have the site in front.

In an imported `.js` file everything is as usual: there is no `~/`, and `./` is next to that file.

### Why `import(path)` does not always work

The browser runs the script from a `blob:` URL, which has no site and no folder.  So Starcom also replaces the start of each `/`, `./` and `../` path after `import` or `from`.  It can only do that for a path which is written there.

Other text which looks like an import is changed too, such as `'from "/a"'`.

## Styles

`~/` works in `@import`, in `url()` with and without quotes, and in `image-set()`.  It also works in a `style` attribute.  The browser reads any other path itself.

In an imported `.css` file everything is as usual: there is no `~/`, and paths are relative to that file.

**`<style *com>` and `<link *com>`** in the head of the page are for every component.  An `@import` in a `<style *com>` is ignored, which is D5 in [OPEN_TASKS.md](OPEN_TASKS.md).

## Where the code is

| File | Part |
| --- | --- |
| [component_manager.ts](../src/component_manager.ts) | names, paths, downloads, lazy components and `import.meta` |
| [PluginImport.ts](../src/PluginImport.ts) | `<source>`, `<base>` and `$import` |
| [PluginDOM.ts](../src/PluginDOM.ts) | `<template *com>` |
| [PluginRelative.ts](../src/PluginRelative.ts) | `~/`, and paths in scripts |
| [PluginStyle.ts](../src/PluginStyle.ts) | `<style *com>` and `<link *com>` |
| [_use.ts](../src/PluginReactive/directives_branch/_use.ts) | `*use` |

The tests are [test-import.html](../dist/components/tests/test-import/test-import.html), [test-relative.html](../dist/components/tests/test-relative.html), [test-define.html](../dist/components/tests/test-define.html) and [test-use.html](../dist/components/tests/test-use.html).
