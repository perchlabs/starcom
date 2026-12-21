#!/usr/bin/env python3
"""Run every check of the Test route in headless browsers.  Ends with status 1 if one fails.

  .claude/tools/run-tests.py                      the current dist/starcom.js, in Firefox and Chromium
  .claude/tools/run-tests.py --browser firefox
  .claude/tools/run-tests.py --build dev          the bundle of a git revision, or of a file

The tests are split into parts which run at the same time.  Run `./build.sh` first.
"""
import argparse
import concurrent.futures
import sys

sys.dont_write_bytecode = True
from browser import BROWSERS, DIST, PRELUDE, read_build, run_page

ROUTE = '/components/routes/route-test.html'

DRIVER = '''<script>
(async () => {
  const runner = () => [...shadowRoots.keys()].find(el => el.isConnected && el.localName === 'test-runner')
  for (let i = 0; i < 100 && !(runner() && shadow(runner()).querySelector('nav .test')); i++) {
    await wait(100)
  }
  const root = shadow(runner())
  root.querySelector('header button').click()
  // It says "Stop" until the last test is done.
  do {
    await wait(100)
  } while (root.querySelector('header button').textContent === 'Stop')
  await wait(100)
  const {tests} = runner().$data
  report({tests: tests.map(({title, checks}) => ({title, checks})), logs})
})()
</script>'''


def route_part(part, parts):
    """The Test route with only some of its tests."""
    lines = []
    index = 0
    for line in (DIST / ROUTE[1:]).read_text().splitlines():
        if '<source src="test-' in line:
            index += 1
            if index % parts != part:
                continue
        lines.append(line)
    return '\n'.join(lines), index


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--browser', choices=BROWSERS, action='append', help='default: all of them')
    parser.add_argument('--build', help='a file or a git revision, default: dist/starcom.js')
    parser.add_argument('--parts', type=int, default=2, help='parts per browser (default: 2)')
    parser.add_argument('--logs', action='store_true', help='also show warnings and errors of the page')
    args = parser.parse_args()

    build = read_build(args.build)
    index = (DIST / 'index.html').read_text().replace('<head>', '<head><meta charset="utf-8">' + PRELUDE + DRIVER, 1)
    expected = route_part(0, 1)[1]
    ok = True

    def run(job):
        browser, part = job
        return run_page(
            browser, build, {'/run.html': index, ROUTE: route_part(part, args.parts)[0]}, '/run.html#test')

    browsers = args.browser or list(BROWSERS)
    jobs = [(browser, part) for browser in browsers for part in range(args.parts)]
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        results = list(zip(jobs, pool.map(run, jobs)))

    for browser in browsers:
        reports = [report for (name, _), report in results if name == browser]
        tests = [test for report in reports if report for test in report['tests']]
        checks = [(test['title'], *check) for test in tests for check in test['checks']]
        failed = [check for check in checks if not check[2]]
        print(f'{browser}: {len(checks) - len(failed)} / {len(checks)} checks passed, {len(tests)} / {expected} tests ran')
        for title, label, _ in failed:
            print(f'  FAILED  {title}: {label}')
        for test in tests:
            if not test['checks']:
                print(f'  NO CHECKS  {test["title"]}')
        if args.logs:
            for report in filter(None, reports):
                for line in report['logs']:
                    print(f'  log  {line}')
        ok &= not failed and len(tests) == expected and all(test['checks'] for test in tests)

    sys.exit(not ok)


if __name__ == '__main__':
    main()
