#!/usr/bin/env python3
"""Compare the speed of bundles.  Prints the median time of each step in milliseconds.

  .claude/tools/bench.py                 the current dist/starcom.js
  .claude/tools/bench.py dev HEAD now    git revisions or files, and `now` for the current bundle
  .claude/tools/bench.py --browser firefox dev now

Runs one at a time, because browsers slow each other down.  Close other heavy programs, and repeat a run
before trusting a difference of less than about 10%.  Older bundles do not support `away` and `back`.
"""
import argparse
import sys

sys.dont_write_bytecode = True
from browser import BROWSERS, page, read_build, run_page

# 1,500 elements with two effects each, and a list of 600 rows.
PAGE = page('''
<template *com="x-block"><meta $on=false $n=0><div *if="on">ELEMENTS</div></template>
<template *com="x-list"><meta $rows="[]"><p *each="r in rows" :key="r"><b %r></b><i ?title="r"></i></p></template>
<script>
// Older bundles have the variables in `$data`.
const set = (el, name, value) => el.$data ? el.$data[name] = value : el['$' + name] = value

;(async () => {
  await Promise.all(['x-block', 'x-list'].map(name => customElements.whenDefined(name)))
  const block = document.createElement('x-block'), list = document.createElement('x-list')
  document.body.append(block, list)
  await wait(200)

  const times = {}
  const time = async (step, fn) => {
    const start = performance.now()
    fn()
    await wait()
    ;(times[step] ??= []).push(performance.now() - start)
  }
  // Rows can be added in parts.
  const rows = async count => {
    while (shadow(list).querySelectorAll('p').length !== count) {
      await new Promise(resolve => {
        const {port1, port2} = new MessageChannel
        port1.onmessage = resolve
        port2.postMessage(0)
      })
    }
  }

  for (let i = 0; i < 24; i++) {
    await time('mount', () => set(block, 'on', true))
    await time('update', () => set(block, 'n', i + 1))
    await time('unmount', () => set(block, 'on', false))

    const start = performance.now()
    set(list, 'rows', Array.from({length: 600}, (_, i) => i + 1))
    await rows(600)
    ;(times.rows ??= []).push(performance.now() - start)
    await time('clear', () => set(list, 'rows', []))
  }
  if (AWAY) {
    set(block, 'on', true)
    await wait(50)
    for (let i = 0; i < 24; i++) {
      await time('away', () => block.remove())
      await time('back', () => document.body.append(block))
    }
  }
  // The first runs are slower, until the browser has optimized the code.
  const median = list => list.slice(4).sort((a, b) => a - b)[(list.length - 4) >> 1]
  report(Object.fromEntries(Object.entries(times).map(([step, list]) => [step, median(list)])))
})()
</script>'''.replace('ELEMENTS', '<b %="n + 1" ?title="n"></b>' * 1500))

STEPS = ['mount', 'update', 'unmount', 'rows', 'clear', 'away', 'back']


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('builds', nargs='*', default=['now'])
    parser.add_argument('--browser', choices=BROWSERS, action='append', help='default: all of them')
    args = parser.parse_args()

    print(f'{"":28}' + ''.join(f'{step:>9}' for step in STEPS))
    for browser in args.browser or BROWSERS:
        for spec in args.builds:
            build = read_build(None if spec == 'now' else spec)
            # `checkConnection` is shortened in the bundle, so support is tried out on a small page.
            html = PAGE.replace('AWAY', 'true' if keeps_state(browser, build) else 'false')
            result = run_page(browser, build, {'/': html}) or {}
            cells = ''.join(f'{result[step]:9.1f}' if step in result else f'{"-":>9}' for step in STEPS)
            print(f'{browser + " " + spec:28}{cells}', flush=True)


def keeps_state(browser, build):
    return run_page(browser, build, {'/': page('''
<template *com="x-state"><meta $n=0><b %n></b></template>
<script>
// Older bundles have the variables in `$data`.
const set = (el, name, value) => el.$data ? el.$data[name] = value : el['$' + name] = value

;(async () => {
  await customElements.whenDefined('x-state')
  const el = document.createElement('x-state')
  document.body.append(el)
  await wait(100)
  el.remove()
  await wait(100)
  document.body.append(el)
  await wait(100)
  try {
    set(el, 'n', 1)
  } catch {}
  await wait(100)
  report(shadow(el).querySelector('b')?.textContent === '1')
})()
</script>''')})


if __name__ == '__main__':
    main()
