import Foundation

func output(_ text: String = "") -> Result { Result(status: 0, output: text) }

@main struct GatewayTests {
    static func main() throws {
        let session = try Session(["133", "en7", "192.0.2.10", "192.0.2.24", "utun4", "1.1.1.1", "1.0.0.1"])
        let rule = session.rules(subnet: "192.0.2.0/24")
        precondition(rule.contains("nat on utun4 inet from 192.0.2.24/32"))
        precondition(rule.contains("block drop out quick on ! utun4 inet from 192.0.2.24/32"))
        for bad in ["en7;echo x", "awdl0", "lo0", "en7\n"] {
            precondition((try? Session(["133", bad, "192.0.2.10", "192.0.2.24", "utun4", "1.1.1.1"])) == nil)
        }
        precondition(number("1.2.003.4") == nil && number("1.2.3.256") == nil)
        precondition(!isUnicast("224.0.0.1") && !isUnicast("169.254.1.1"))
        precondition(dotted(0xc0000218) == "192.0.2.24")

        func test(failure: String?, rejectExisting: Bool = false) throws {
            var calls: [[String]] = []
            var phase = 0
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
                if args == ["-a", anchor, "-f", "-"], stdin == rule {
                    if failure == "load" { return Result(status: 1, output: "") }
                    phase = 1
                }
                if args == ["-a", anchor, "-sn"] || args == ["-a", anchor, "-sr"] {
                    return output(phase == 0 ? "" : rule)
                }
                if binary == "/usr/sbin/ipconfig" { return output("192.0.2.10\n") }
                if binary == "/sbin/ifconfig" {
                    return output(args.first == "en7" ? "\tinet 192.0.2.10 netmask 0xffffff00\n" : "\tinet 198.18.0.1 netmask 0xffffff00\n")
                }
                if binary == "/sbin/route" {
                    if args.contains("-ifscope") { return output("interface: en7\ngateway: 192.0.2.1\n") }
                    return output(args.last == "192.0.2.24" ? "interface: en7\n" : "interface: utun4\n")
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
            var receipt = Receipt(device: session.client)
            var journal: [Receipt] = []
            let persist: (Receipt) throws -> Void = { journal.append($0) }
            do {
                try mock.install(session, path: path, receipt: &receipt, persist: persist)
                precondition(failure == nil)
            } catch {
                precondition(failure != nil)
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
                precondition(actions.filter { $0 == "\(pf) -a \(anchor) -f -" }.count == 2)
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
        print("Native rules, route preflight, conflict refusal and rollback cases passed.")
    }
}
