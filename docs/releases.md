# Releases and automatic updates

Polwave’s app version comes from `package.json` and is stamped into each packaged app. Stable releases use matching Git tags such as `v0.2.0`. The app queries only `ramt11n/polwave` for the latest stable manifest and compares numeric versions. Release tags select the exact download directory. The macOS DMG and Windows setup have stable links for people installing from the README.

## Trust and installation

The release tools sign a small JSON manifest with an Ed25519 key. Polwave embeds the public key. It checks the signature, repository, version, platform, filename, length, and SHA-256 before applying an update. Downloads stay on GitHub and its release asset hosts. The publisher’s private key lives outside the repository. Keep a protected backup. Loss of that key requires independently distributing a fresh installation with a replacement public key.

On macOS, Polwave validates the staged bundle’s code signature and version, preserves any established Apple Team ID, and atomically exchanges the bundles at the existing writable install path. The app relaunches from that path. The privileged network helper is a separate dependency. Releases that require a new helper protocol must ship explicit helper installation instructions.

On Windows, Polwave uses the verified full NSIS installer in silent update mode at the existing installation path. Windows may require administrator authorization for an all-users install. Running directly from a DMG, a non-writable location, or an unpacked Windows folder falls back to the GitHub release download.

Updates check on launch and every six hours while enabled. The app waits for an active Mac sharing session to end before it applies a downloaded update. User preferences and network configuration remain outside the app bundle.

## Publish a version

1. Update `package.json` and `package-lock.json` together with `npm version patch --no-git-tag-version` or the appropriate version increment. Update the changelog and bilingual release notes. Test and commit the changes.
2. Run `npm run package:mac` on a Mac. Run `npm run package:win` on Windows or use the verified build workflow output.
3. Run `node tools/stage-release.cjs`, then `POLWAVE_UPDATE_KEY_FILE=/path/to/private-key npm run release:sign -- build/publish-vX.Y.Z`. Compare the emitted hashes before publishing. The private key must match `src/update-public.pem`.
4. Tag the exact tested commit with `vX.Y.Z` and publish one GitHub Release with the complete staged directory. Mark stable releases as latest. Never replace a released executable without a new version.
5. On a clean test installation of the previous release, verify the update path, retained settings, and release version. A separate physical console test is needed for gateway changes.
