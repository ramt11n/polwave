import Foundation

func output(_ text: String = "") -> Result { Result(status: 0, output: text) }

@main struct GatewayTests {
    static func main() throws {
        let client = Client(ip: "192.0.2.24", dns1: "1.1.1.1", dns2: "1.0.0.1", enabled: true)
        let tv = Client(ip: "192.0.2.26", dns1: "1.1.1.1", dns2: "", enabled: true)
        let payload = String(decoding: try JSONEncoder().encode([client, tv]), as: UTF8.self)
        let session = try Session(["133", "en7", "192.0.2.10", "utun4", payload])
        let rule = session.rules(subnet: "192.0.2.0/24")
        precondition(rule.contains("nat on utun4 inet from 192.0.2.24/32"))
        precondition(rule.contains("nat on utun4 inet from 192.0.2.26/32"))
        precondition(rule.contains("block drop out quick on ! utun4 inet from 192.0.2.24/32"))
        var forwarded = client
        forwarded.relayPort = 50053
        let dnsSession = try Session(["133", "en7", "192.0.2.10", "utun4",
            String(decoding: try JSONEncoder().encode([forwarded, tv]), as: UTF8.self)])
        let dnsRules = dnsSession.rules(subnet: "192.0.2.0/24")
        for proto in ["udp", "tcp"] {
            precondition(dnsRules.contains("rdr on en7 inet proto \(proto) from 192.0.2.24/32 to any port 53 -> 192.0.2.10 port 50053"))
        }
        precondition(!dnsRules.contains("from 192.0.2.26/32 to any port 53"))
        precondition(dnsRules.contains("nat on utun4 inet from 192.0.2.24/32"))
        let redirectUnavailable = System(command: { _, _, _ in output() })
        do {
            try redirectUnavailable.requireRedirectAnchor(dnsSession)
            fatalError("expected missing redirect anchor to be rejected")
        } catch let error as Failure {
            precondition(error.code == "firewallUnavailable")
        }
        var unsafeForward = forwarded
        unsafeForward.relayPort = 53
        var invalid = session
        precondition((try? invalid.replace(JSONEncoder().encode([unsafeForward]))) == nil)
        var toggled = session
        try toggled.replace(JSONEncoder().encode([tv]))
        let changed = toggled.rules(subnet: "192.0.2.0/24")
        precondition(!changed.contains("nat on utun4 inet from 192.0.2.24/32"))
        precondition(changed.contains("block drop in quick on en7 inet from 192.0.2.24/32"))
        precondition(changed.contains("nat on utun4 inet from 192.0.2.26/32"))
        precondition((try? toggled.replace(JSONEncoder().encode([tv, tv]))) == nil)
        for bad in ["en7;echo x", "awdl0", "lo0", "en7\n"] {
            precondition((try? Session(["133", bad, "192.0.2.10", "utun4", payload])) == nil)
        }
        precondition(number("1.2.003.4") == nil && number("1.2.3.256") == nil)
        precondition(!isUnicast("224.0.0.1") && !isUnicast("169.254.1.1"))
        precondition(dotted(0xc0000218) == "192.0.2.24")

        func test(failure: String?, rejectExisting: Bool = false) throws {
            var calls: [[String]] = []
            var installedRule = ""
            let mock = System(command: { binary, args, stdin in
                calls.append([binary] + args)
                if binary == systool && args == ["-n", "net.inet.ip.forwarding"] {
                    return output(rejectExisting ? "1" : "0")
                }
                if args == ["-sn"] { return output("nat-anchor \"com.apple/*\" all\n") }
                if args == ["-sr"] { return output("anchor \"com.apple/*\" all\n") }
                if args == ["-E"] {
                    if failure == "enable" { return Result(status: 1, output: "") }
                    return output("pf enabled\nToken : 42\n")
                }
                if args == ["-a", anchor, "-f", "-"], let stdin {
                    if failure == "load" && stdin == rule { return Result(status: 1, output: "") }
                    installedRule = stdin
                }
                if args == ["-a", anchor, "-sn"] || args == ["-a", anchor, "-sr"] {
                    return output(installedRule)
                }
                if binary == "/usr/sbin/ipconfig" { return output("192.0.2.10\n") }
                if binary == "/sbin/ifconfig" {
                    return output(args.first == "en7" ? "\tinet 192.0.2.10 netmask 0xffffff00\n" : "\tinet 198.18.0.1 netmask 0xffffff00\n")
                }
                if binary == "/sbin/route" {
                    if args.contains("-ifscope") { return output("interface: en7\ngateway: 192.0.2.1\n") }
                    return output(args.last?.hasPrefix("192.0.2.") == true ? "interface: en7\n" : "interface: utun4\n")
                }
                if args == ["-w", "net.inet.ip.forwarding=1"], failure == "forward" {
                    return Result(status: 1, output: "")
                }
                return output()
            })
            if rejectExisting {
                do {
                    try mock.requireAvailable()
                    fatalError("expected refusal")
                } catch let error as Failure {
                    precondition(error.code == "forwardingInUse")
                    precondition(calls.count == 1)
                }
                return
            }
            try mock.requireAvailable()
            let path = try mock.preflight(session)
            precondition(path == PathFingerprint(subnet: "192.0.2.0/24", router: "192.0.2.1", tunnelAddress: "198.18.0.1"))
            var receipt = Receipt(devices: session.enabled.sorted())
            var journal: [Receipt] = []
            let persist: (Receipt) throws -> Void = { journal.append($0) }
            do {
                try mock.install(session, path: path, receipt: &receipt, persist: persist)
                precondition(failure == nil)
            } catch {
                precondition(failure != nil)
            }
            if failure == nil {
                try mock.reconfigure(toggled, previous: session, path: path)
                precondition(installedRule == changed)
                precondition(calls.last(where: { $0.count > 1 && $0[1] == "-k" })?.last == client.ip)
            }
            try mock.restore(&receipt, persist: persist)
            precondition(!receipt.ownsForwarding && !receipt.ownsRules && receipt.token == nil)
            let actions = calls.map { $0.joined(separator: " ") }
            if failure == "enable" {
                precondition(!actions.contains("\(pf) -X 42"))
                precondition(journal.isEmpty)
            } else {
                precondition(actions.last == "\(pf) -X 42")
                precondition(journal.first?.token == "42")
                precondition(actions.filter { $0 == "\(pf) -a \(anchor) -f -" }.count == (failure == nil ? 3 : 2))
            }
            if failure == nil || failure == "forward" {
                precondition(actions.contains("\(systool) -w net.inet.ip.forwarding=0"))
            } else {
                precondition(!actions.contains("\(systool) -w net.inet.ip.forwarding=0"))
            }
            precondition(!actions.contains(where: { $0 == "\(pf) -d" || $0 == "\(pf) -F all" }))
        }

        try test(failure: nil)
        try test(failure: "enable")
        try test(failure: "load")
        try test(failure: "forward")
        try test(failure: nil, rejectExisting: true)
        var repaired = false
        let prepared = System(command: { binary, args, _ in
            if binary == systool && args == ["-n", "net.inet.ip.forwarding"] { return output("1") }
            if binary == systool && args == ["-w", "net.inet.ip.forwarding=0"] { repaired = true }
            return output()
        })
        try prepared.prepareForwarding()
        precondition(repaired)
        let conflict = System(command: { binary, args, _ in
            if binary == systool && args == ["-n", "net.inet.ip.forwarding"] { return output("1") }
            if binary == pf { return output("nat on en0 inet from 192.0.2.0/24 to any -> (en0)") }
            return output()
        })
        do { try conflict.prepareForwarding(); fatalError("Existing NAT must be preserved.") }
        catch let failure as Failure { precondition(failure.code == "externalSharingActive") }
        print("Native multi-device rules, targeted pause, route preflight, conflict refusal and rollback passed.")
    }
}
