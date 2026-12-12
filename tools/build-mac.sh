#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

archs=(arm64 x86_64)
version="$(node -p "require('./package.json').version")"
volume="Polwave"
target="${POLWAVE_MAC_TARGET:-universal}"
case "$target" in
  universal) label="Universal"; appout="mac-universal" ;;
  x64) label="Intel"; appout="mac" ;;
  arm64) label="AppleSilicon"; appout="mac-arm64" ;;
  *) printf 'Unsupported macOS packaging target: %s\n' "$target" >&2; exit 1 ;;
esac
dmgs="release/Polwave-${version}-macOS-${label}.dmg"
payload="build/helper-payload"
mkdir -p build
staging="$(mktemp -d "$PWD/build/dmg-root-$target.XXXXXX")"
trap 'rm -rf "$staging"' EXIT
mkdir -p "$payload/Library/PrivilegedHelperTools" "$staging" release
for arch in "${archs[@]}"; do
  swiftc -parse-as-library -O -target "${arch}-apple-macosx13.0" native/Helper.swift -o "build/helper-$arch"
  swiftc -parse-as-library -O -target "${arch}-apple-macosx13.0" native/UpdateSwap.swift -o "build/update-swap-$arch"
done
lipo -create build/update-swap-arm64 build/update-swap-x86_64 -output build/update-swap
chmod 0755 build/update-swap
lipo -create build/helper-arm64 build/helper-x86_64 -output "$payload/Library/PrivilegedHelperTools/app.polwave.gateway"
chmod 0755 "$payload/Library/PrivilegedHelperTools/app.polwave.gateway"
codesign --force --sign - "$payload/Library/PrivilegedHelperTools/app.polwave.gateway"
pkgbuild --root "$payload" --identifier app.polwave.gateway --version "$version" --ownership recommended \
  "build/Polwave Network Helper.pkg"
python3 tools/draw-assets.py
options=()
if [[ -n "${POLWAVE_ELECTRON_DIST:-}" ]]; then options+=("-c.electronDist=$POLWAVE_ELECTRON_DIST"); fi
npx --no-install electron-builder --mac dir "--$target" --publish never "${options[@]}"
test -d "release/$appout/Polwave.app"
codesign --force --deep --sign - "release/$appout/Polwave.app"
codesign --verify --deep --strict "release/$appout/Polwave.app"
ditto "release/$appout/Polwave.app" "$staging/Polwave.app"
if [[ ! -L "$staging/Applications" ]]; then ln -s /Applications "$staging/Applications"; fi
cp tools/Start-Here.txt "$staging/Start Here.txt"
hdiutil create -ov -volname "$volume" -srcfolder "$staging" -format UDZO "$dmgs"
if [[ "$target" == universal ]]; then
  ditto -c -k --sequesterRsrc --keepParent "release/$appout/Polwave.app" "release/Polwave-${version}-macOS-Universal.zip"
fi
(cd release && shasum -a 256 "$(basename "$dmgs")" > SHA256SUMS-macOS-$label.txt)
