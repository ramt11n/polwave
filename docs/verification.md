# Compatibility and verification

## Platform and connection support

| Environment | Current release |
| --- | --- |
| macOS 13+ on Intel or Apple Silicon | IPv4 Wi-Fi gateway implemented. Electron’s platform floor is macOS 13. Operating-system-wide support is pending live qualification. |
| Windows 10/11 x64 | Route and adapter diagnostics. Separate Windows Mobile hotspot settings can be opened from Polwave. Automated same-Wi-Fi gateway is pending. |
| Windows ARM64 | Runtime supports this architecture. A native ARM64 installer and device qualification are pending. |
| Windows XP, Vista, 7, 8, 8.1 and Windows x86 | Unsupported by the current runtime. Separate legacy implementation would be required. |
| macOS 12 and earlier | Unsupported by the current runtime. |
| External VPN client with a routable IPv4 tunnel | Candidate for macOS sharing. The original Shadowrocket and Xbox manual result informed the app. Route detection can succeed before a particular VPN is proven to forward another device's traffic. |
| ExpressVPN, PIA, Windscribe, WireGuard, OpenVPN and other virtual adapters | Provider qualification pending. No installer imports third-party VPN credentials or configurations. |
| Proxy-only, app-only tunnel, DNS-only, gaming-specific adapters, selective routing | Not implemented as sharing engines. Provider-specific routing tests are required before listing any as supported. |
| Multi-device sessions | Implemented for up to 16 saved devices. PF parser, membership changes and rollback cases passed in automated checks. Physical multi-device forwarding is pending. |
| Mac Ethernet and Mac hotspot | Pending. |
| Xbox, PlayStation, TV, other manually configurable device | Guided instructions in English and Persian. Real Polwave sessions with each device are pending. |

[Electron supported platforms](https://github.com/electron/electron#platform-support)

## Evidence

- JavaScript tests cover IPv4 parsing, Persian/Arabic numerals, subnet boundaries and overlap, DNS validation, tunnel selection, split route samples, Windows output and locale completeness.
- Swift tests simulate Apple routing and PF commands. They cover successful application and restoration, an existing forwarding conflict, PF enable failure, rule load failure and a forwarding write failure. No machine network settings are changed by these tests.
- Chromium tests cover setup, permission cancellation, recovery, mismatch and match paths, a diagnostics failure, redacted copying, persisted Persian direction, keyboard dismissal, Windows gating, viewport widths and automated accessibility checks.
- Physical Apple Silicon Mac, macOS 27.2: local route inspection detected Wi-Fi and the Shadowrocket IPv4 route. The system already had IPv4 forwarding enabled. A clean Polwave activation and console traffic test require an idle forwarding configuration and access to a receiving device.
- The universal app and helper contain both arm64 and x86_64 slices. The packaged app launched on the physical Apple Silicon Mac, reached native route inspection through Electron IPC, and switched to Persian RTL. The DMG and its SHA-256 checksum verified. Intel hardware execution remains pending.
- Live HTTPS checks returned a public IPv4 and approximate location through IPinfo. Cloudflare returned three HTTPS timing samples plus download and upload measurements in a later run. A prior download timed out while package downloads shared the connection, and the app represented it as unavailable.
- The active Mac firewall parser accepted the generated NAT/filter syntax in no-action mode. This establishes syntax validity on the development host.
- Windows 11 Parallels guest: the real PowerShell snapshot returned the selected IPv4 adapter. The x64 NSIS installer installed to a specified scratch directory and produced a complete payload and uninstaller. The guest’s service session started the app and exposed its desktop page to the loopback debugger. The renderer evaluation timed out, so the interactive Windows launch remains pending. Physical Wi-Fi, virtual VPN forwarding, and Windows hotspot behavior need compatible Windows hardware.
- Both installer hashes verified. The mounted macOS image contained the package and instructions alongside the same app archive that passed the live launch test. The primary Windows and Mac application files in the release archives match the workspace source.

## Real-device acceptance

Use a private test LAN where devices can reach each other. Record app, OS, VPN client, router and console versions. Keep credentials, full IP addresses and PCAP contents out of public reports.

1. With the gateway off, record the console’s original settings, network test and multiplayer NAT. Compare direct and VPN measurements under equivalent conditions and time of day.
2. Connect Shadowrocket on the Mac and keep the Xbox on the same Wi-Fi. Install the helper, start Polwave and apply its device settings. Compare the public IPv4 on the Mac and Xbox, then test DNS, Xbox network service, multiplayer NAT, voice and a real match. Repeat with PlayStation, a TV and a browser-capable client.
3. Drop and reconnect the VPN during steady traffic. Repeat during Wi-Fi change, sleep/wake, and after killing the app. Capture local evidence of IPv4, IPv6 and DNS routing during the change. Verify the journal, PF anchor, PF references and forwarding after clean stop and recovery. Confirm unrelated firewall rules and Internet Sharing retain their prior behavior.
4. Repeat with alternate VPN clients, at least one full-tunnel and split-tunnel case, a VPN with a kill switch, and a DNS resolver the VPN excludes. Try router client isolation and a static IP conflict.
5. For Windows, verify installed diagnostics on physical systems before testing a separate hotspot; repeat install/uninstall and constrained connectivity. Measure CPU, memory, throughput, latency, jitter and packet loss where forwarding is supported.
6. On the console, restore the original settings. Run its network test again after Polwave stops.

## QA summary

| Check | Result |
| --- | --- |
| JavaScript model, translation, local device check, and update trust suite | 15 passed |
| Chromium behavior and accessibility suite | 11 passed |
| Swift validation, rule generation and rollback suite | Passed |
| Live Apple Silicon desktop launch and native route reading | Passed |
| Mac installer contents, signature integrity checks and digest | Passed |
| Windows x64 installer file integrity and scratch install in Windows 11 | Passed |
| Windows interactive desktop, physical Xbox/PlayStation forwarding, multiplayer, IPv6 leakage, and older platforms | Pending |

## 0.2.0 update and support checks

- The macOS update worker rejected a candidate with a mismatched bundle version. It then atomically replaced a locally signed `0.2.0` test app with `0.2.1` at the original path and removed its staging directory.
- Automated feed tests rejected a forged signature, a foreign repository, unsafe asset details, redirects outside GitHub, and a bad asset hash or size.
- All 14 offline donation images decoded to the corresponding owner-published Plivvi Trust Wallet destination. No transaction was attempted.
- Desktop renderer tests covered the update version and preference controls, progress and installation states, and switching, copying, and opening donation routes using fixtures.
- A silent upgrade on a physical Windows machine is pending. The 0.2.0 release uses the tested NSIS packaging path and validated update arguments.

## 0.3.0 gateway and TV diagnostics

- Live route inspection on the development Mac matched the connected Shadowrocket network service to the active tunnel. The laptop DNS check and both certificate-validating HTTPS checks passed. The exit lookup returned a region and country. The VPN service reported a synthetic endpoint, so server-region lookup stayed unavailable.
- Multi-device PF rules passed the host’s no-action parser. Swift tests exercised two-device NAT, per-device pause, source-specific state invalidation, retained rules for the other receiver, and safe refusal to alter competing NAT.
- Browser tests cover the prominent Start and Stop controls, saving two different devices, live pause and removal, UI persistence, the TV Wi-Fi test, and the laptop TLS/forwarding displays. The HTTP probe accepts only the designated device address, method, and path.
- Physical traffic forwarding on the TV, live ExpressVPN Lightway/WireGuard/OpenVPN forwarding, and multiplayer and leak behavior remain pending. A provider displayed by macOS does not establish that it accepts forwarded traffic.

## 0.3.2 Stable Mac release

- Both DMGs mounted and passed checksum, architecture, bundle integrity, and embedded network helper checks.
- The app copied from the Apple Silicon DMG launched and read the Wi-Fi and VPN route. The Intel build also launched and passed the route check through Rosetta. A launch on physical Intel hardware remains pending.
- Gatekeeper rejected a standalone assessment of the unnotarized preview. The installation guide describes Apple’s per-app first-open approval and the local source build option. [Apple’s first-open guidance](https://support.apple.com/en-us/102445)

## 0.3.3 Gaming preview

- The macOS and Windows GitHub Actions jobs passed the unit and UI suites and produced installers. The UI tests cover English and Persian, keyboard and accessibility checks, optional public DNS, and preserving an active sharing session in the test fixture.
- Apple Silicon and Intel DMGs passed image and SHA-256 verification. The packaged apps launched on an Apple Silicon Mac, with the Intel build running through Rosetta. Both completed the FC 27 DNS probe against a live VPN and returned the same gateway status before and after the probe.
- A physical Xbox FC 27 login and match, a physical Intel Mac launch, and an interactive Windows installation require device tests. [Build results](https://github.com/ramt11n/polwave/actions/runs/49036127920)

## 0.3.4 Update channels

- macOS and Windows automation verified the preview selector, version ordering, tag matching, signature checks and status messages. The Apple Silicon, Intel, universal Mac and Windows packages passed the release staging checks. [Automated tests](https://github.com/ramt11n/polwave/actions/runs/49041586121) · [Release staging](https://github.com/ramt11n/polwave/actions/runs/49041681170)
- An isolated copy of the packaged 0.3.2 Apple Silicon app installed 0.3.4 at its existing path using the exact signed release archive. The test supplied the signed GitHub files from local disk and ran the real updater and replacement worker. Its Persian language setting and automatic-update preference persisted. The preview switch was off by default and persisted when enabled.

## 0.3.5 Device DNS

- Unit and UI tests cover validated custom IPv4 addresses, the Iranian and public preset list, saved profiles, English and Persian setup, and keeping DNS-only profiles out of active VPN-sharing rules.
- The packaged Apple Silicon app opened the DNS-only wizard, saved a 403 Online profile through the actual Electron interface, and returned the same gateway state before and after the operation. [Release build and packaged smoke test](https://github.com/ramt11n/polwave/actions/runs/49123443276)
- The console’s network test and a live match on the selected ISP are the checks for access and latency. This release was tested without access to a physical console.

## 0.3.6 DNS forwarding

- Automated tests covered the device allowlist, UDP fallback, TCP DNS framing, transaction ID checks, malformed traffic, scoped firewall rules and unchanged saved console addresses. The actual macOS PF parser accepted the two IPv4 port 53 redirects alongside the existing VPN NAT and outbound guard.
- The running relay returned a real answer over UDP and TCP using the native Wi-Fi-bound upstream sockets while the Mac’s VPN was active. This test exercised the relay and upstream path from a local test client.
- The Apple Silicon package included the forwarding controls and the updated, backward-compatible network helper. The physical Xbox needs to send a query through the Mac gateway to verify the PF redirect end to end. [Release build and package test](https://github.com/ramt11n/polwave/actions/runs/49128912175)
