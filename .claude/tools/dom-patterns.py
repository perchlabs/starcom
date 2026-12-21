#!/usr/bin/env python3
"""Check that a component survives the ways in which pages and libraries move, remove and put back elements.

  .claude/tools/dom-patterns.py            the current dist/starcom.js, in Firefox and Chromium
  .claude/tools/dom-patterns.py dev        the bundle of a git revision, or of a file

Each component has a count of 1 and a typed text before the pattern.  The result is `kept` when both are still
there and the button works, `reset` when it started again, and `broken` when it does not work.
"""
import argparse
import concurrent.futures
import sys

sys.dont_write_bytecode = True
from browser import BROWSERS, page, read_build, run_page

PAGE = page('''
<template *com="x-count"><meta $count=0><button @click="count++" %%count></button><input></template>
<div id="parking" hidden></div>
<script>
const div = () => document.createElement('div')
const otherDocument = () => {
  const frame = document.createElement('iframe')
  document.body.append(frame)
  return frame.contentDocument.body
}

// `el` is the first of three elements in `list`.  `other` is an empty element after `list`.
const patterns = {
  'append elsewhere': (el, list, other) => other.append(el),
  'replaceChildren with the same nodes': (el, list) => list.replaceChildren(...[...list.childNodes].reverse()),
  'sort with append, one by one': (el, list) => [...list.children].reverse().forEach(child => list.append(child)),
  'sort through a fragment': (el, list) => {
    const fragment = new DocumentFragment
    fragment.append(...[...list.children].reverse())
    list.append(fragment)
  },
  'wrap, wrapper added first': el => {
    const wrapper = div()
    el.before(wrapper)
    wrapper.append(el)
  },
  'wrap, wrapper added last': (el, list) => {
    const wrapper = div(), next = el.nextSibling
    wrapper.append(el)
    list.insertBefore(wrapper, next)
  },
  'range.surroundContents': el => {
    const range = document.createRange()
    range.selectNode(el)
    range.surroundContents(div())
  },
  'swap two with a placeholder': (el, list) => {
    const last = list.lastElementChild, placeholder = new Comment
    el.replaceWith(placeholder)
    last.replaceWith(el)
    placeholder.replaceWith(last)
  },
  'swap two with before': (el, list) => {
    el.before(list.lastElementChild)
    list.append(el)
  },
  'view transition with append': (el, list, other) =>
    document.startViewTransition?.(() => other.append(el)).updateCallbackDone,
  'park in a hidden element': async (el, list) => {
    parking.append(el)
    await wait(60)
    list.append(el)
  },
  'keep alive in a detached element': async (el, list) => {
    div().append(el)
    await wait(60)
    list.append(el)
  },
  'cached page, a parent is removed': async (el, list) => {
    const parent = list.parentNode
    list.remove()
    await wait(60)
    parent.append(list)
  },
  'undo of a delete': async (el, list) => {
    el.remove()
    await wait(60)
    list.append(el)
  },
  'to another document': el => otherDocument().append(el),
  'to another document and back': async (el, list) => {
    otherDocument().append(el)
    await wait(60)
    list.append(el)
  },
}

;(async () => {
  await customElements.whenDefined('x-count')
  const results = {}
  for (const [name, pattern] of Object.entries(patterns)) {
    const parent = div(), list = div(), other = div(), el = document.createElement('x-count')
    document.body.append(parent)
    parent.append(list, other)
    list.append(el, div(), document.createElement('x-count'))
    await wait(60)
    const button = () => shadow(el).querySelector('button')
    const input = () => shadow(el).querySelector('input')
    button().click()
    input().value = 'typed'
    await wait(20)

    logs.length = 0
    try {
      await pattern(el, list, other)
    } catch (e) {
      logs.push(`${e}`)
    }
    await wait(60)
    const before = button()?.textContent
    button()?.click()
    await wait(20)
    const after = button()?.textContent
    results[name] = [
      after === '2' && input().value === 'typed' ? 'kept' : before === '0' && after === '1' ? 'reset' : 'broken',
      logs[0] ?? '',
    ]
  }
  report(results)
})()
</script>''')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('build', nargs='?')
    args = parser.parse_args()
    build = read_build(args.build)

    with concurrent.futures.ThreadPoolExecutor() as pool:
        reports = dict(zip(BROWSERS, pool.map(lambda name: run_page(name, build, {'/': PAGE}), BROWSERS)))

    ok = True
    for browser, results in reports.items():
        kept = [name for name, (result, _) in (results or {}).items() if result == 'kept']
        print(f'{browser}: {len(kept)} / {len(results)} kept' if results else f'{browser}: no result')
        for name, (result, log) in (results or {}).items():
            if result != 'kept':
                print(f'  {result:7} {name}' + (f'  ({log})' if log else ''))
        ok &= bool(results) and len(kept) == len(results)
    sys.exit(not ok)


if __name__ == '__main__':
    main()
