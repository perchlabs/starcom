#!/usr/bin/env bash
# Build DST_FILE, or with --dev serve DST_DIR and rebuild on change.
# In dev mode the bundle is served from memory, so DST_FILE is not written.
ROOT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" > /dev/null 2>&1 && pwd )"
SRC_DIR="$ROOT_DIR/src"
DST_DIR="$ROOT_DIR/dist"

SRC_FILE="$SRC_DIR/starcom.ts"
DST_FILE="$DST_DIR/starcom.js"

[[ "$1" == --dev ]] && DEV_MODE=1

TOOL="${TOOL:-esbuild}"
PORT="${PORT:-8000}"

# Property names which are only used inside Starcom.  Esbuild shortens them everywhere in the bundle,
# so never add a name which a template, a component or the browser uses.  Some are common words.  Remove
# a name from here before using a browser property with the same name, such as `option.label`.
MANGLE="deps|depsTail|subs|subsTail|nextDep|prevDep|nextSub|prevSub|dep|sub|link|prev|flags"
MANGLE+="|propagate|shallowPropagate|checkDirty|unlink|unwatched"
MANGLE+="|touched|updateEffects|onTeardown|teardown|listen"
MANGLE+="|mount|scope|host|end|label|effect|eval"
MANGLE+="|man|defer|loadLazy|frag|el|Com|Raw|params|onStart|onParse|onDefine|onConstruct"
MANGLE+="|onAttributeChanged|onConnected|onDisconnected"
MANGLE+="|vars|ops|prepare|run|notify|update|version|fn|getDefault|onReset"

case "$TOOL${DEV_MODE:+-dev}" in
esbuild)
  exec esbuild "$SRC_FILE" --outfile="$DST_FILE" --format=esm --bundle --minify \
    --mangle-props="^($MANGLE)$"
;;
esbuild-dev)
  exec esbuild "$SRC_FILE" --outfile="$DST_FILE" --format=esm --bundle \
    --watch --servedir="$DST_DIR" --serve="0.0.0.0:${PORT}"
;;
bun)
  exec bun build "$SRC_FILE" --outfile="$DST_FILE" --production
;;
bun-dev)
  # Bundles again on each request for DST_FILE, so there is nothing to watch.
  export SRC_FILE DST_DIR DST_FILE PORT
  exec bun run - <<'EOF'
const {SRC_FILE, DST_DIR, DST_FILE, PORT} = process.env
const headers = {'Cache-Control': 'no-store'}

const server = Bun.serve({
  port: PORT,
  async fetch(req) {
    const {pathname} = new URL(req.url)
    const path = DST_DIR + (pathname === '/' ? '/index.html' : pathname)
    let body = Bun.file(path)
    if (path === DST_FILE) {
      const result = await Bun.build({entrypoints: [SRC_FILE], throw: false})
      if (!result.success) {
        console.error(...result.logs)
        return new Response('Build failed', {status: 503, headers})
      }
      body = result.outputs[0]
    } else if (!await body.exists()) {
      return new Response('Not found', {status: 404, headers})
    }
    return new Response(body, {headers})
  },
})
console.log(`Hosting content on port ${server.port}`)
EOF
;;
*)
  echo "Unknown build utility '$TOOL'.  Use esbuild or bun." >&2
  exit 1
;;
esac
