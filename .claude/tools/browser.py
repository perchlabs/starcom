"""Shared by the other scripts: open a page in a headless browser and wait for the JSON which it sends back.

Only the standard library is used.  Each run has its own server and a new browser profile, which is deleted
afterwards, so runs can go on at the same time.
"""
import functools
import http.server
import json
import pathlib
import shutil
import subprocess
import tempfile
import threading

ROOT = pathlib.Path(__file__).resolve().parents[2]
WWW = ROOT / 'www'

BROWSERS = {
    'firefox': (['firefox-esr', 'firefox'], ['--headless', '--no-remote', '--profile']),
    'chromium': (
        ['chromium', 'chromium-browser', 'google-chrome'],
        ['--headless=new', '--no-first-run', '--disable-gpu', '--disable-extensions', '--window-size=1200,900'],
    ),
}

# Goes before Starcom loads.  Shadow roots are closed, so `shadow(el)` gives the root of an element.
# `report(value)` sends the result.
PRELUDE = '''<script>
const shadowRoots = new Map, attach = Element.prototype.attachShadow
Element.prototype.attachShadow = function (options) {
  const root = attach.call(this, options)
  shadowRoots.set(this, root)
  return root
}
const shadow = el => shadowRoots.get(el)
const wait = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms))
const logs = []
for (const key of ['warn', 'error']) {
  console[key] = (...args) => logs.push(args.map(String).join(' ').slice(0, 200))
}
addEventListener('error', e => logs.push(`uncaught ${e.message}`))
addEventListener('unhandledrejection', e => logs.push(`rejected ${e.reason}`))
const report = value => fetch('/report', {method: 'POST', body: JSON.stringify(value)})
</script>'''


def read_build(spec=None):
    """The bundle to test: a file, a git revision, or by default the current `www/starcom.js`."""
    path = pathlib.Path(spec) if spec else WWW / 'starcom.js'
    if path.is_file():
        return path.read_bytes()
    # The folder was called `dist` until it became the website.
    for folder in ('www', 'dist'):
        result = subprocess.run(['git', '-C', str(ROOT), 'show', f'{spec}:{folder}/starcom.js'], capture_output=True)
        if result.returncode == 0:
            return result.stdout
    raise SystemExit(f'{spec} is not a file, or a git revision with a build')


def page(body):
    """A page which loads the bundle."""
    return ('<!DOCTYPE html><meta charset="utf-8">' + PRELUDE
            + '<script src="/starcom.js" type="module"></script><body>' + body)


def run_page(browser, build, files, path='/', timeout=55):
    """Open `path` and return what the page reports, or None when it does not report in time.

    `files` has the text of pages by their path.  Other paths are read from `www`.
    """
    names, args = BROWSERS[browser]
    program = next(filter(None, map(shutil.which, names)), None)
    if not program:
        raise SystemExit(f'{browser} is not installed')

    results = []
    done = threading.Event()

    class Handler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *_args):
            pass

        def do_GET(self):
            name = self.path.split('?')[0]
            if name == '/starcom.js':
                self.send(build, 'text/javascript')
            elif name in files:
                self.send(files[name].encode(), 'text/html')
            else:
                super().do_GET()

        def do_POST(self):
            results.append(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
            self.send(b'', 'text/plain')
            done.set()

        def send(self, content, mime):
            self.send_response(200)
            self.send_header('Content-Type', f'{mime}; charset=utf-8')
            self.send_header('Content-Length', str(len(content)))
            self.end_headers()
            self.wfile.write(content)

    class Server(http.server.ThreadingHTTPServer):
        # A browser which is closed drops its open requests.
        def handle_error(self, *_args):
            pass

    with Server(('127.0.0.1', 0), functools.partial(Handler, directory=WWW)) as server, \
            tempfile.TemporaryDirectory(prefix='starcom-', ignore_cleanup_errors=True) as profile:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        profile_args = [profile] if browser == 'firefox' else [f'--user-data-dir={profile}']
        process = subprocess.Popen(
            [program, *args, *profile_args, f'http://127.0.0.1:{server.server_port}{path}'],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            done.wait(timeout)
        finally:
            process.terminate()
            try:
                process.wait(8)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
            server.shutdown()
    return results[0] if results else None
