#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

archs=(arm64 x86_64)
version="$(node -p "require('./package.json').version")"
volume="Polwave"
host="$(uname -m)"
if [[ "$host" == x86_64 ]]; then host=x64; fi
target="${POLWAVE_MAC_TARGET:-$host}"
case "$target" in
  universal) label="Universal"; appout="mac-universal" ;;
  x64) label="Intel"; appout="mac" ;;
  arm64) label="AppleSilicon"; appout="mac-arm64" ;;
  *) printf 'Unsupported macOS packaging target: %s\n' "$target" >&2; exit 1 ;;
esac
mode="${POLWAVE_MAC_SIGNING:-development}"
case "$mode" in
  development) ;;
  distribution)
    : "${POLWAVE_MAC_APP_IDENTITY:?Set the Developer ID Application identity}"
    : "${POLWAVE_MAC_INSTALLER_IDENTITY:?Set the Developer ID Installer identity}"
    : "${POLWAVE_NOTARY_PROFILE:?Set the notarytool Keychain profile}"
    [[ "$POLWAVE_MAC_APP_IDENTITY" == 'Developer ID Application: '* ]]
    [[ "$POLWAVE_MAC_INSTALLER_IDENTITY" == 'Developer ID Installer: '* ]]
    xcrun notarytool history --keychain-profile "$POLWAVE_NOTARY_PROFILE" --output-format json >/dev/null
    ;;
  *) printf 'Unsupported macOS signing mode: %s\n' "$mode" >&2; exit 1 ;;
esac
dmgs="release/Polwave-${version}-macOS-${label}.dmg"
archive="release/Polwave-${version}-macOS-${label}.zip"
mkdir -p build
work="$(mktemp -d "$PWD/build/mac-package-$target.XXXXXX")"
trap 'rm -rf "$work"' EXIT
payload="$work/helper-payload"
staging="$work/dmg"
mkdir -p "$payload/Library/PrivilegedHelperTools" "$staging" release

notarize() {
  xcrun notarytool submit "$1" --keychain-profile "$POLWAVE_NOTARY_PROFILE" --wait --output-format json > "$work/notary.json"
  if [[ "$(/usr/bin/plutil -extract status raw -o - "$work/notary.json")" != Accepted ]]; then
    cat "$work/notary.json" >&2
    return 1
  fi
}

for arch in "${archs[@]}"; do
  swiftc -parse-as-library -Osize -target "${arch}-apple-macosx13.0" native/Helper.swift -o "$work/helper-$arch"
  swiftc -parse-as-library -Osize -target "${arch}-apple-macosx13.0" native/UpdateSwap.swift -o "$work/update-swap-$arch"
done
lipo -create "$work/update-swap-arm64" "$work/update-swap-x86_64" -output build/update-swap
chmod 0755 build/update-swap
helper="$payload/Library/PrivilegedHelperTools/app.polwave.gateway"
helper_pkg="build/Polwave Network Helper.pkg"
lipo -create "$work/helper-arm64" "$work/helper-x86_64" -output "$helper"
chmod 0755 "$helper"
if [[ "$mode" == distribution ]]; then
  codesign --force --options runtime --timestamp --sign "$POLWAVE_MAC_APP_IDENTITY" "$helper" build/update-swap
  pkgbuild --root "$payload" --identifier app.polwave.gateway --version "$version" --ownership recommended \
    --sign "$POLWAVE_MAC_INSTALLER_IDENTITY" "$helper_pkg"
  notarize "$helper_pkg"
  xcrun stapler staple "$helper_pkg"
else
  codesign --force --sign - "$helper"
  pkgbuild --root "$payload" --identifier app.polwave.gateway --version "$version" --ownership recommended "$helper_pkg"
fi
options=(--mac dir "--$target" --publish never -c.mac.notarize=false)
if [[ "$mode" == distribution ]]; then
  printf '%s\n' '<?xml version="1.0" encoding="UTF-8"?>' \
    '<plist version="1.0"><dict><key>com.apple.security.cs.allow-jit</key><true/></dict></plist>' > "$work/entitlements.plist"
  options+=("-c.mac.identity=$POLWAVE_MAC_APP_IDENTITY" -c.mac.hardenedRuntime=true -c.mac.forceCodeSigning=true \
    "-c.mac.entitlements=$work/entitlements.plist" "-c.mac.entitlementsInherit=$work/entitlements.plist")
fi
if [[ -n "${POLWAVE_ELECTRON_DIST:-}" ]]; then options+=("-c.electronDist=$POLWAVE_ELECTRON_DIST"); fi
npx --no-install electron-builder "${options[@]}"
app="release/$appout/Polwave.app"
test -d "$app"
if [[ "$mode" == distribution ]]; then
  ditto -c -k --sequesterRsrc --keepParent "$app" "$work/app-for-notary.zip"
  notarize "$work/app-for-notary.zip"
  xcrun stapler staple "$app"
  xcrun stapler validate "$app"
  spctl --assess --type execute --verbose=2 "$app"
else
  codesign --force --deep --sign - "$app"
fi
codesign --verify --deep --strict "$app"
if [[ "${POLWAVE_MAC_APP_ONLY:-0}" == 1 ]]; then exit 0; fi
ditto "$app" "$staging/Polwave.app"
if [[ ! -L "$staging/Applications" ]]; then ln -s /Applications "$staging/Applications"; fi
cp tools/Start-Here.txt "$staging/Start Here.txt"
if [[ "$mode" == development ]]; then
  cat >> "$staging/Start Here.txt" <<'EOF'

Local development build. Public distribution requires Developer ID signing and Apple notarization.
این نسخه برای توسعه و آزمایش محلی ساخته شده است.
EOF
fi
hdiutil create -ov -volname "$volume" -srcfolder "$staging" -format ULMO "$dmgs"
if [[ "$mode" == distribution ]]; then
  codesign --force --timestamp --sign "$POLWAVE_MAC_APP_IDENTITY" "$dmgs"
  notarize "$dmgs"
  xcrun stapler staple "$dmgs"
  xcrun stapler validate "$dmgs"
fi
ditto -c -k --sequesterRsrc --keepParent "$app" "$work/update.zip"
mv "$work/update.zip" "$archive"
(cd release && shasum -a 256 "$(basename "$dmgs")" "$(basename "$archive")" > "SHA256SUMS-macOS-$label.txt")
