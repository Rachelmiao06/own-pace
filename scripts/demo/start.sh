#!/bin/bash
# usage: start.sh [headless|headed]  — Chrome for Testing with the built extension, muted, CDP on 9361
D="$(cd "$(dirname "$0")" && pwd)"
MODE=${1:-headless}
CHROME="$HOME/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
rm -rf "$D/ext" && cp -R "${EXTSRC:-$D/../../dist}" "$D/ext"
PROFILE=${PROFILE:-profile}; mkdir -p "$D/$PROFILE"
ARGS=(--mute-audio --remote-debugging-port=9361 "--user-data-dir=$D/$PROFILE" "--load-extension=$D/ext" "--disable-extensions-except=$D/ext" --disable-features=DisableLoadExtensionCommandLineSwitch "--user-agent=Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36" --window-size=1536,864 --force-device-scale-factor=2 --no-first-run --no-default-browser-check --autoplay-policy=no-user-gesture-required)
[ "$MODE" = headless ] && ARGS+=(--headless=new)
exec "$CHROME" "${ARGS[@]}" about:blank
