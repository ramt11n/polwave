# Smart TV and VPN connection checks

[فارسی](connection-checks.fa.md) · [Install and setup](setup.md)

## When your TV shows a privacy or certificate warning

1. Put the TV and laptop on the same regular Wi-Fi. In Polwave, add the TV by its current IPv4 address. Open **Setup values → Test device on Wi-Fi**, then type the full address shown into the TV browser. A passing result means the TV can reach the laptop locally.
2. On the TV, confirm automatic date, time, and time zone. Leave the warning page and try a trusted HTTPS destination. Test the same site on the TV’s normal connection to see whether the error is specific to the shared route. [Chrome’s certificate and connection error guidance](https://support.google.com/chrome/answer/95669)
3. In Polwave, go to **Diagnostics → Check DNS and HTTPS** to test the laptop. The DNS test uses resolvers whose routes match the active tunnel when available. Two separate HTTPS requests keep certificate validation enabled.
4. If the local test passes, check the TV’s gateway against the Mac’s current Wi-Fi IPv4 and reapply the DNS values displayed by Polwave. Keep the VPN connected and press **Start sharing**. Compare the public IPv4 when the TV browser can open the test site.
5. If the laptop passes HTTPS and the TV still shows the warning on its normal connection, check the TV’s system and browser updates or its vendor guidance. If the warning appears only on the shared route, report the exact error code, TV model, and VPN client/protocol using **Support → Report on GitHub**. Keep private addresses and VPN credentials out of the report.

## When the Mac already has forwarding enabled

**Diagnostics → Laptop sharing status** shows the IPv4 forwarding flag and Polwave’s helper status. **Open macOS Sharing** opens Apple’s own controls. Turn off any active **Internet Sharing** there. For earlier tools or scripts, use that setup’s original stop procedure. **Turn off unused forwarding** requests administrator approval, checks for active configured sharing and NAT rules, and turns forwarding off only when those checks allow it. **Restore network settings** runs the Polwave helper’s own recovery. [Apple Internet Sharing documentation](https://support.apple.com/guide/mac-help/share-the-internet-connection-on-mac-mchlp1540/mac)

## Shadowrocket, ExpressVPN, and the reported location

Polwave uses the IPv4 routes exposed by macOS. It matches a connected network service name to the selected tunnel when macOS reports the interface. Some clients or protocols hide that association or only proxy selected programs. Availability for forwarded traffic depends on the client’s system tunnel, split routing, and firewall behavior.

A public IP check shows the apparent VPN exit region. The optional VPN server lookup has a separate result and is available only if the connected service reports a public endpoint. A synthetic or private address remains unavailable. Location results are approximate and the actual server location can differ from its exit location.

Use the same-device tests for each ExpressVPN protocol the desktop app offers. The currently supported same-Wi-Fi setup is a macOS IPv4 tunnel. ExpressVPN’s separate Windows hotspot/adapter procedure is documented by the vendor. [ExpressVPN troubleshooting and protocols](https://www.expressvpn.com/support/troubleshooting/vpn-connected-no-internet/) · [ExpressVPN Windows connection sharing](https://www.expressvpn.com/support/vpn-setup/share-vpn-connection-windows/)
