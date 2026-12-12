# Security

Report vulnerabilities privately through the repository's private vulnerability reporting feature when enabled. Omit real VPN credentials, device MAC addresses, and traffic captures from public reports.

The renderer is sandboxed and uses fixed IPC commands. The main process checks the caller and validates arguments. The helper is installed separately as a root-owned binary and rechecks the route, device address and ownership before applying changes. A journal records the tool’s own operations. The helper refuses an already active IPv4 forwarding configuration.

The beta’s same-Wi-Fi design has limits. The receiving device can reach the router directly over IPv6, vendor filters can affect forwarding, and a watchdog detects changes after a polling interval. The test record includes a separate leak and crash test matrix before public use. Never provide a VPN subscription URL or credentials to Polwave.

Saved preferences stay local. Optional HTTPS tests disclose the source IP of their requests to IPinfo or Cloudflare. The clipboard summary excludes addresses and interface identifiers. Test inputs and public-IP results are held in memory during the session.

Updates come from the public Polwave GitHub Releases feed. The app verifies the pinned Ed25519 signature, version, asset name, file length, and SHA-256 before applying a download. This release signature is independent of operating-system publisher signing. See [release trust and recovery](docs/releases.md).
