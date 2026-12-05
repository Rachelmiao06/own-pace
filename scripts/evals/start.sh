#!/bin/bash
# usage: start.sh <workdir> [width height]  — headless Chrome for Testing with dist/ loaded, muted, CDP on $CDP_PORT (default 9371).
# Never a visible window: always --headless=new and --mute-audio.
set -e
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
W="${1:?workdir}"; WIDTH=${2:-1536}; HEIGHT=${3:-864}
CHROME="$HOME/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
rm -rf "$W/ext" "$W/profile"; mkdir -p "$W"; cp -R "$REPO/dist" "$W/ext"
exec "$CHROME" --headless=new --mute-audio --remote-debugging-port=${CDP_PORT:-9371} "--user-data-dir=$W/profile" \
  "--load-extension=$W/ext" "--disable-extensions-except=$W/ext" --disable-features=DisableLoadExtensionCommandLineSwitch \
  "--user-agent=Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36" \
  --window-size=$WIDTH,$HEIGHT --force-device-scale-factor=1 --no-first-run --no-default-browser-check \
  --autoplay-policy=no-user-gesture-required about:blank
