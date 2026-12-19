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
  echo "SRC_FILE file '$SRC_FILE' does not exist."
  exit 1
fi

if [[ -n "$DEV_MODE" ]]; then
  # Stop the server on exit.  Reset SIGTERM to prevent an infinite loop, then kill the entire process group.
  trap "trap - SIGTERM && kill -- -$$" SIGINT SIGTERM EXIT

  # Tried in order.  The first word of each is the command to look for.
  list=(
    "caddy file-server --listen :${PORT} --browse"
    "python3 -m http.server ${PORT}"
    "php -S 0.0.0.0:${PORT}"
    "ruby -run -ehttpd . -p${PORT}"
    "busybox httpd -f -p ${PORT}"
  )
  for item in "${list[@]}"; do
    if command -v "${item%% *}" > /dev/null 2>&1; then
      HTTPD="$item"
      break
    fi
  done
  if [[ -z "$HTTPD" ]]; then
    echo "Unable to find utility to host content." >&2
    exit 1
  fi

  echo "Hosting content on port $PORT"
  bash -c "$HTTPD > /dev/null 2>&1" &
fi

case "$TOOL" in
esbuild)
  BUILDER="esbuild \"$SRC_FILE\" --outfile=\"$DST_FILE\" --format=esm --bundle"
  if [[ -n "$DEV_MODE" ]]; then
    BUILDER="$BUILDER --watch"
  else
    BUILDER="$BUILDER --minify"
  fi
;;
bun)
  BUILDER="bun build \"$SRC_FILE\" --outfile=\"$DST_FILE\""
  if [[ -n "$DEV_MODE" ]]; then
    BUILDER="$BUILDER --watch"
  else
    BUILDER="$BUILDER --production"
  fi
;;
rolldown)
  BUILDER="bun x rolldown \"$SRC_FILE\" --file=\"$DST_FILE\""
  if [[ -n "$DEV_MODE" ]]; then
    BUILDER="$BUILDER --watch"
  else
    BUILDER="$BUILDER --minify"
  fi
;;

*)
  echo "Unknown build utility." >&2
  exit 1
;;
esac

# Run Builder utility
# bash -c "$BUILDER"
eval "$BUILDER"
