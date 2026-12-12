# Releases and automatic updates

Polwave’s app version comes from `package.json` and is stamped into each packaged app. Releases use matching numeric Git tags such as `v0.3.4`. GitHub’s prerelease flag sets the channel. The app checks only `ramt11n/polwave`, compares numeric versions and uses the selected tag for downloads. Stable downloads also have permanent links from the README.

## Trust and installation

The release tools sign a small JSON manifest with an Ed25519 key. Polwave embeds the public key. It checks the signature, repository, version, platform, filename, length, and SHA-256 before applying an update. Downloads stay on GitHub and its release asset hosts. The publisher’s private key lives outside the repository. Keep a protected backup. Loss of that key requires independently distributing a fresh installation with a replacement public key.

On macOS, Polwave validates the staged bundle’s code signature and version, preserves any established Apple Team ID, and atomically exchanges the bundles at the existing writable install path. The app relaunches from that path. The privileged network helper is a separate dependency. Releases that require a new helper protocol must ship explicit helper installation instructions.

Apple Silicon and Intel editions use separate update manifests and archives. The legacy shared feed includes a universal archive so the 0.2 and 0.3.0 Mac builds can still update in place. The newer updater selects the archive for the running architecture and reports a manual download if a newer version has no matching archive.

On Windows, Polwave uses the verified full NSIS installer in silent update mode at the existing installation path. Windows may require administrator authorization for an all-users install. Running directly from a DMG, a non-writable location, or an unpacked Windows folder falls back to the GitHub release download.

Updates check on launch and every six hours while enabled. The app waits for an active Mac sharing session to end before it applies a downloaded update. User preferences and network configuration remain outside the app bundle.

The default is stable. **Settings → App updates → Include preview releases** adds previews to manual and automatic checks. A preview with a signed, compatible update package installs in place. A preview with a standalone installer opens its own GitHub release page for a manual installation.

## Publish a version

1. Update `package.json` and `package-lock.json` together with `npm version patch --no-git-tag-version` or the appropriate version increment. Update the changelog and bilingual release notes. Test and commit the changes.
2. On the release Mac, configure `POLWAVE_MAC_APP_IDENTITY` and `POLWAVE_MAC_INSTALLER_IDENTITY` with the respective Developer ID identities and `POLWAVE_NOTARY_PROFILE` with a `notarytool` Keychain profile. Run `POLWAVE_MAC_SIGNING=distribution POLWAVE_MAC_TARGET=arm64 npm run package:mac`. Repeat with `x64` and `universal`. The build signs and notarizes the app, its helper installer, and the disk image. Run `npm run package:win` on Windows or use the verified build workflow output. [Apple distribution and notarization](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution)
3. Run `node tools/stage-release.cjs` on macOS, then `POLWAVE_UPDATE_KEY_FILE=/path/to/private-key npm run release:sign -- build/publish-vX.Y.Z`. Staging rejects missing Mac notarization tickets. Compare the emitted hashes before publishing. The private key must match `src/update-public.pem`.
4. Tag the exact tested commit with `vX.Y.Z` and publish one GitHub Release with the complete staged directory. Mark stable releases as latest. Never replace a released executable without a new version.
5. On a clean test installation of the previous release, verify the update path, retained settings, and release version. A separate physical console test is needed for gateway changes.

## Mac releases without Developer ID

Set `POLWAVE_MAC_SIGNING=adhoc` when building a release without Developer ID. It creates DMGs with first-open instructions and ZIPs for the updater. Run staging with the same mode to verify image integrity, the app bundles’ ad hoc signatures and their versions. Sign the verified packages with the pinned Polwave update key. The Mac updater preserves the Team ID of an existing Developer ID installation. That installation needs a new build from the same Apple team.

Use `POLWAVE_MAC_SIGNING=preview` for stand-alone preview DMGs. For a prerelease with in-place updates, build and verify the full set of packages as above, attach the signed manifests and mark the GitHub release as a prerelease. [Mac setup guide](setup.md#macos-13-and-later)
