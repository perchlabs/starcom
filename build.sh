#!/usr/bin/env bash
ROOT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" > /dev/null 2>&1 && pwd )"
SRC_DIR="$ROOT_DIR/src"
DST_DIR="$ROOT_DIR/dist"

[[ $* == *--dev* ]] && DEV_MODE=1

TOOL="${TOOL:-esbuild}"
PORT="${PORT:-8000}"

SRC_FILE="$SRC_DIR/starcom.ts"
DST_FILE="$DST_DIR/starcom.js"
cd "$DST_DIR"

if [ ! -f "$SRC_FILE" ]; then
  echo "SRC_FILE file '$SRC_FILE' does not exist." >&2
  exit 1
fi

case "$TOOL" in
esbuild)
  BUILDER=(esbuild "$SRC_FILE" --outfile="$DST_FILE" --format=esm --bundle)
  MINIFY=--minify
;;
bun)
  BUILDER=(bun build "$SRC_FILE" --outfile="$DST_FILE")
  MINIFY=--production
;;
rolldown)
  BUILDER=(bun x rolldown "$SRC_FILE" --file="$DST_FILE")
  MINIFY=--minify
;;
*)
  echo "Unknown build utility." >&2
  exit 1
;;
esac

if [[ -z "$DEV_MODE" ]]; then
  "${BUILDER[@]}" "$MINIFY"
  exit
fi

# Find a web server.  They are tried in order, and busybox is last because it cannot turn off caching.
for cmd in caddy python3 php ruby busybox; do
  if command -v "$cmd" > /dev/null 2>&1; then
    SERVER="$cmd"
    break
  fi
done

# Stop the server and the builder on exit.  They run in the background so that their PIDs are known.
PIDS=()
trap '[[ ${#PIDS[@]} -gt 0 ]] && kill "${PIDS[@]}" 2> /dev/null' EXIT
trap 'exit 130' SIGINT
trap 'exit 143' SIGTERM

# Except where noted, each server tells the browser not to cache, so that edited HTML is never stale.
case "$SERVER" in
caddy)
  caddy run --adapter caddyfile --config - > /dev/null 2>&1 <<EOF &
{
  admin off
  persist_config off
}
http://:${PORT} {
  header Cache-Control no-store
  file_server browse
}
EOF
;;
python3)
  python3 - "$PORT" > /dev/null 2>&1 <<'EOF' &
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

ThreadingHTTPServer(("", int(sys.argv[1])), Handler).serve_forever()
EOF
;;
php)
  # Sends no Last-Modified header, so browsers do not cache.
  php -S "0.0.0.0:${PORT}" > /dev/null 2>&1 &
;;
ruby)
  # Ruby 3.0 and later need `gem install webrick`.
  ruby - "$PORT" > /dev/null 2>&1 <<'EOF' &
require "webrick"

WEBrick::HTTPServer.new(
  Port: ARGV[0].to_i,
  DocumentRoot: ".",
  RequestCallback: ->(_req, res) { res["Cache-Control"] = "no-store" },
).start
EOF
;;
busybox)
  echo "busybox cannot turn off caching.  Use 'Disable Cache' in the browser's dev tools." >&2
  busybox httpd -f -p "$PORT" > /dev/null 2>&1 &
;;
*)
  echo "Unable to find utility to host content." >&2
  exit 1
;;
esac
SERVER_PID=$!
PIDS+=("$SERVER_PID")

# A server which cannot start, such as when the port is in use, exits right away.
sleep 0.5
if ! kill -0 "$SERVER_PID" 2> /dev/null; then
  echo "$SERVER could not start on port $PORT.  Is the port already in use?" >&2
  exit 1
fi
echo "Hosting content on port $PORT with $SERVER"

# The builder keeps the terminal as its input, because esbuild stops watching when its input closes.
"${BUILDER[@]}" --watch <&0 &
BUILDER_PID=$!
PIDS+=("$BUILDER_PID")
wait "$BUILDER_PID"
