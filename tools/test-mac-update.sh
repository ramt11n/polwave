#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
temp="$(mktemp -d)"
temp="$(cd "$temp" && pwd -P)"
trap 'rm -rf "$temp"' EXIT
staging="$temp/.polwave-update-test"
mkdir -p "$temp/Polwave.app/Contents/MacOS" "$staging/Polwave.app/Contents/MacOS"
cat > "$temp/Fixture.swift" <<'SWIFT'
import Foundation
SWIFT
swiftc -target "$(uname -m)-apple-macosx13.0" "$temp/Fixture.swift" -o "$temp/fixture"
swiftc -target "$(uname -m)-apple-macosx13.0" -parse-as-library native/UpdateSwap.swift -o "$temp/update-swap"
fixture() {
  local bundle="$1" version="$2"
  cp "$temp/fixture" "$bundle/Contents/MacOS/Polwave"
  cat > "$bundle/Contents/Info.plist" <<PLIST
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>app.polwave.desktop</string>
<key>CFBundleName</key><string>Polwave Update Test</string>
<key>LSMinimumSystemVersion</key><string>13.0</string>
<key>CFBundleExecutable</key><string>Polwave</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleVersion</key><string>$version</string>
<key>CFBundleShortVersionString</key><string>$version</string>
</dict></plist>
PLIST
  codesign --force --sign - "$bundle"
}
fixture "$temp/Polwave.app" 0.2.0
fixture "$staging/Polwave.app" 0.2.1
sleep 1 &
old_pid=$!
if "$temp/update-swap" "$old_pid" "$temp/Polwave.app" "$staging/Polwave.app" 0.2.2 2>/dev/null; then
  printf '%s\n' 'The updater accepted a mismatched bundle version.' >&2
  exit 1
fi
"$temp/update-swap" "$old_pid" "$temp/Polwave.app" "$staging/Polwave.app" 0.2.1
test "$(/usr/bin/plutil -extract CFBundleShortVersionString raw -o - "$temp/Polwave.app/Contents/Info.plist")" = 0.2.1
test ! -e "$staging"
printf '%s\n' 'The macOS helper rejected the wrong version and replaced the test app at its original path.'

staging="$temp/.polwave-update-local"
mkdir -p "$staging/Polwave.app/Contents/MacOS"
fixture "$staging/Polwave.app" 0.3.0
"$temp/update-swap" --install-local "$temp/First Install.app" "$staging/Polwave.app" 0.3.0
test ! -e "$staging/Polwave.app"
test "$(/usr/bin/plutil -extract CFBundleShortVersionString raw -o - "$temp/First Install.app/Contents/Info.plist")" = 0.3.0

mkdir -p "$staging/Polwave.app/Contents/MacOS"
fixture "$staging/Polwave.app" 0.3.1
"$temp/update-swap" --install-local "$temp/First Install.app" "$staging/Polwave.app" 0.3.1
test "$(/usr/bin/plutil -extract CFBundleShortVersionString raw -o - "$temp/First Install.app/Contents/Info.plist")" = 0.3.1
test "$(/usr/bin/plutil -extract CFBundleShortVersionString raw -o - "$staging/Polwave.app/Contents/Info.plist")" = 0.3.0
printf '%s\n' 'The source installer installed locally and exchanged the existing bundle in place.'
