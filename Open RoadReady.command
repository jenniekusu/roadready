#!/bin/zsh
# Double-click in Finder. Keep this window open while you practise.
set -e
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
port="${ROADREADY_PORT:-3107}"
[[ "$port" == <1024-65535> ]] || { print -u2 'Invalid RoadReady port'; exit 1; }
base="http://127.0.0.1:$port/junction"
url="$base?studio=1"
launch_browser=1
for option in "$@"; do
  case "$option" in
    --no-open) launch_browser=0 ;;
    --classic) url="$base" ;;
  esac
done
show_demo() {
  print "RoadReady  $url"
  if (( launch_browser )); then
    open "$url"
  fi
}
ready() {
  curl --noproxy '*' -fs --max-time 4 "$url" | grep 'RoadReady' >/dev/null &&
    curl --noproxy '*' -fs --max-time 3 --range 0-15 "$base/clip" -o /dev/null
}
if [[ ! -s .local/sidcup.mp4 || ! -s .local/sidcup.jpg ]]; then
  print -u2 'Missing road footage. Restore the Sidcup clip and cover in .local first.'
  exit 1
fi
for asset in public/models/{face_landmarker,pose_landmarker_lite}.task public/mediapipe/wasm/vision_wasm{,_module,_nosimd}_internal.{js,wasm}; do
  if [[ ! -s "$asset" ]]; then
    print -u2 "Camera tracking may be unavailable: missing $asset. Keyboard controls still work."
    break
  fi
done
if ! command -v ffmpeg >/dev/null; then
  print -u2 'Astra needs ffmpeg. Use local mode until ffmpeg is available.'
fi
if [[ ! -s public/models/hand_landmarker.task ]]; then
  print -u2 'Basic tracking only: reach sideways to signal instead of showing a palm.'
fi
# Keep generated files and npm dependencies outside iCloud Drive.
umask 077
runtime="$(getconf DARWIN_USER_TEMP_DIR)roadready-junction-$port"
fingerprint="$(shasum -a 256 package-lock.json package.json | shasum -a 256 | cut -c1-16)"
runtime="$runtime/$fingerprint"
listener="$(lsof -nP -t -iTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
if [[ -n "$listener" ]]; then
  # Only refresh our own temporary checkout. A dev server in the original
  # project already watches these sources. Never stop an unrelated listener.
  owner_dir=''
  if [[ "$listener" == <-> ]]; then
    owner_dir="$(lsof -a -p "$listener" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')"
    [[ -z "$owner_dir" ]] || owner_dir="${owner_dir:A}"
  fi
  if [[ "$owner_dir" == "${PWD:A}" ]] && ready; then
    show_demo
    exit 0
  fi
  if [[ "$owner_dir" != "${runtime:A}" ]]; then
    print -u2 "Port $port is busy. Close the old preview or choose another ROADREADY_PORT."
    exit 1
  fi
fi
mkdir -p "$runtime"
print 'Preparing RoadReady…'
rsync -a --exclude='.env*' app components lib public package.json package-lock.json next.config.ts postcss.config.mjs tsconfig.json "$runtime/"
# Read only at launch. Keep the env file out of the disposable runtime.
if [[ -f .env.local && ! -L .env.local ]]; then
  export ROADREADY_LOCAL_CONFIG="$PWD/.env.local"
fi
mkdir -p "$runtime/.local"
rsync -a .local/sidcup.mp4 .local/sidcup.jpg "$runtime/.local/"
cd "$runtime"
if [[ -z "$listener" ]]; then
  if [[ ! -x node_modules/.bin/next ]]; then
    npm ci --offline --no-audit --no-fund --ignore-scripts
  fi
  print 'Keep this window open. Press Ctrl+C to stop RoadReady.'
  node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port "$port" &
  server=$!
  trap 'kill "$server" 2>/dev/null || true' EXIT
  trap 'exit 0' INT TERM HUP
fi
for attempt in {1..40}; do
  if ready; then
    show_demo
    if [[ -z "$listener" ]]; then
      wait "$server"
      trap - EXIT
    fi
    exit 0
  fi
  if [[ -z "$listener" ]]; then
    kill -0 "$server" 2>/dev/null || break
  fi
  sleep 0.5
done
print -u2 'Could not load the RoadReady page and video. Check the messages above.'
exit 1
