#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

fail() {
  echo "[safari] error: $1" >&2
  exit 1
}

[[ "$(uname -s)" == "Darwin" ]] || fail "Safari builds need macOS"
command -v xcode-select >/dev/null 2>&1 || fail "install Xcode command line tools: xcode-select --install"
xcode-select -p >/dev/null 2>&1 || fail "install Xcode command line tools: xcode-select --install"

for tool in swiftc codesign sips iconutil plutil; do
  command -v "$tool" >/dev/null 2>&1 || fail "$tool is required"
done

[[ -f dist/chrome/manifest.json ]] || fail "run bun run build:chrome first"

if [[ -n "${SIGN_ID:-}" ]]; then
  ID="$SIGN_ID"
else
  ID="$(security find-identity -v -p codesigning | awk '/Apple Development/ {print $2; exit}')"
fi
[[ -n "${ID:-}" ]] || fail "No Apple Development signing identity found"

source safari/config.sh

VERSION="$(plutil -extract version raw -o - dist/chrome/manifest.json)"
DISPLAY_NAME="$(plutil -extract name raw -o - dist/chrome/manifest.json)"
APP="dist/safari/$APP_NAME.app"
EXT="$APP/Contents/PlugIns/${APP_NAME}Extension.appex"

echo "[safari] cleaning $APP"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" \
  "$EXT/Contents/MacOS" "$EXT/Contents/Resources"

echo "[safari] compiling app"
swiftc safari/main.swift -o "$APP/Contents/MacOS/$APP_NAME"

echo "[safari] compiling extension"
swiftc safari/Handler.swift -parse-as-library -application-extension \
  -Xlinker -e -Xlinker _NSExtensionMain \
  -o "$EXT/Contents/MacOS/${APP_NAME}Extension"

escape_sed() {
  printf '%s' "$1" | sed 's/[&|]/\\&/g'
}

fill_template() {
  local template="$1"
  local output="$2"
  sed \
    -e "s|__BUNDLE_ID__|$(escape_sed "$BUNDLE_ID")|g" \
    -e "s|__APP_NAME__|$(escape_sed "$APP_NAME")|g" \
    -e "s|__DISPLAY_NAME__|$(escape_sed "$DISPLAY_NAME")|g" \
    -e "s|__VERSION__|$(escape_sed "$VERSION")|g" \
    "$template" > "$output"
}

echo "[safari] writing app and extension plist"
fill_template safari/App.plist.template "$APP/Contents/Info.plist"
fill_template safari/Extension.plist.template "$EXT/Contents/Info.plist"

ICON_SOURCE="dist/chrome/icons/icon128.png"
if [[ -f safari/AppIcon.png ]]; then
  ICON_SOURCE="safari/AppIcon.png"
fi

echo "[safari] creating app icon"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
ICONSET="$TMP/AppIcon.iconset"
mkdir -p "$ICONSET"
for s in 16 32 128 256 512; do
  sips -z "$s" "$s" "$ICON_SOURCE" --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
  sips -z "$((s * 2))" "$((s * 2))" "$ICON_SOURCE" --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/AppIcon.icns"

echo "[safari] copying web extension"
cp -R dist/chrome/. "$EXT/Contents/Resources/"

echo "[safari] signing extension"
codesign --force --sign "$ID" --entitlements safari/sandbox.entitlements "$EXT"

echo "[safari] signing app"
codesign --force --sign "$ID" --entitlements safari/sandbox.entitlements "$APP"

echo "[safari] built $APP (v$VERSION)"
