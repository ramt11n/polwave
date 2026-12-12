import Foundation
import Darwin

let runtime = "/private/var/run/polwave"
let anchor = "com.apple/app.polwave.gateway"
let pf = "/sbin/pfctl"
let systool = "/usr/sbin/sysctl"
let probes = ["1.1.1.1", "9.9.9.9"]
let files = FileManager.default

struct Failure: Error {
    let code: String
    init(_ code: String) { self.code = code }
}

struct Receipt: Codable {
    let device: String
    var token: String?
    var ownsRules = false
    var ownsForwarding = false
}

struct Status: Codable {
    let phase: String
    let reason: String?
    let lease: Int32?
    let worker: Int32?
    let revision: String?
}

struct Result {
    let status: Int32
    let output: String
}

typealias Command = (String, [String], String?) throws -> Result

func run(_ program: String, _ arguments: [String], _ input: String? = nil) throws -> Result {
    let task = Process()
    task.executableURL = URL(fileURLWithPath: program)
    task.arguments = arguments
    task.environment = ["PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "LC_ALL": "C"]
    let channel = Pipe()
    task.standardOutput = channel
    task.standardError = channel
    if input != nil {
        task.standardInput = Pipe()
    } else {
        task.standardInput = FileHandle.nullDevice
    }
    try task.run()
    if let input, let pipe = task.standardInput as? Pipe {
        pipe.fileHandleForWriting.write(Data(input.utf8))
        try pipe.fileHandleForWriting.close()
    }
    let data = channel.fileHandleForReading.readDataToEndOfFile()
    task.waitUntilExit()
    return Result(status: task.terminationStatus, output: String(decoding: data, as: UTF8.self))
}

func matches(_ string: String, _ pattern: String) -> Bool {
    string.range(of: pattern, options: .regularExpression) != nil
}

func number(_ address: String) -> UInt32? {
    guard address.utf8.count <= 15 else { return nil }
    var value: UInt32 = 0
    let parts = address.split(separator: ".", omittingEmptySubsequences: false)
    guard parts.count == 4 else { return nil }
    for part in parts {
        guard let octet = UInt8(part), String(octet) == part else { return nil }
        value = (value << 8) | UInt32(octet)
    }
    return value
}

func dotted(_ value: UInt32) -> String {
    [24, 16, 8, 0].map { String((value >> $0) & 255) }.joined(separator: ".")
}

func isUnicast(_ address: String) -> Bool {
    guard let value = number(address) else { return false }
    let first = value >> 24
    return first > 0 && first != 127 && first < 224 && value >> 16 != 0xa9fe
}

struct Session {
    let lease: Int32
    let lan: String
    let local: String
    let client: String
    let tunnel: String
    let dns: [String]

    init(_ values: [String]) throws {
        guard values.count == 6 || values.count == 7,
              let lease = Int32(values[0]), lease > 1, String(lease) == values[0],
              matches(values[1], #"\Aen[0-9]{1,6}\z"#),
              isUnicast(values[2]), isUnicast(values[3]), values[2] != values[3],
              matches(values[4], #"\A(utun|tun|tap|ppp)[0-9]{1,6}\z"#),
              values.dropFirst(5).allSatisfy(isUnicast), Set(values.dropFirst(5)).count == values.count - 5
        else { throw Failure("invalidDevice") }
        self.lease = lease
        lan = values[1]
        local = values[2]
        client = values[3]
        tunnel = values[4]
        dns = Array(values.dropFirst(5))
    }

    func rules(subnet: String) -> String {
        """
        nat on \(tunnel) inet from \(client)/32 to any -> (\(tunnel))
        block drop out quick on ! \(tunnel) inet from \(client)/32 to ! \(subnet)

        """
    }
}

struct PathFingerprint: Equatable {
    let subnet: String
    let router: String
    let tunnelAddress: String
}

struct System {
    var command: Command = run

    func checked(_ program: String, _ args: [String], _ code: String, _ input: String? = nil) throws -> String {
        let result = try command(program, args, input)
        guard result.status == 0 else { throw Failure(code) }
        return result.output
    }

    func route(_ arguments: [String]) throws -> [String: String] {
        let output = try checked("/sbin/route", ["-n", "get"] + arguments, "routeChanged")
        var result: [String: String] = [:]
        for line in output.split(separator: "\n") {
            let parts = line.split(separator: ":", maxSplits: 1)
            if parts.count == 2 {
                result[parts[0].trimmingCharacters(in: .whitespaces)] =
                    parts[1].trimmingCharacters(in: .whitespaces)
            }
        }
        return result
    }

    func leaseIdentity(_ lease: Int32) throws -> String {
        let row = try checked("/bin/ps", ["-p", String(lease), "-o", "uid=,ppid=,lstart=,comm="], "leaseEnded")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        let fields = row.split(whereSeparator: \.isWhitespace)
        guard fields.count >= 8, let uid = UInt32(fields[0]), uid >= 501,
              Int(fields[1]) ?? 0 > 1, fields.last == "/bin/cat" else { throw Failure("leaseEnded") }
        return row
    }

    func preflight(_ session: Session) throws -> PathFingerprint {
        let local = try checked("/usr/sbin/ipconfig", ["getifaddr", session.lan], "routeChanged")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        guard local == session.local, let localNumber = number(local), let deviceNumber = number(session.client)
        else { throw Failure("routeChanged") }
        let iface = try checked("/sbin/ifconfig", [session.lan, "inet"], "noLan")
        let components = iface.split(whereSeparator: \.isWhitespace)
        guard let entry = components.firstIndex(of: Substring(local)), components.count > entry + 2,
              components[entry + 1] == "netmask",
              let mask = UInt32(components[entry + 2].dropFirst(2), radix: 16) else { throw Failure("noLan") }
        let span = ~mask
        let low = localNumber & mask
        let high = low | span
        guard span >= 3, span <= 0x3fffffff, (span & (span + 1)) == 0,
              localNumber > low, localNumber < high,
              deviceNumber > low, deviceNumber < high else { throw Failure("outsideSubnet") }

        let scoped = try route(["-ifscope", session.lan, "default"])
        guard scoped["interface"] == session.lan, let router = scoped["gateway"], isUnicast(router),
              let routerNumber = number(router), routerNumber > low, routerNumber < high,
              router != session.client, router != local, try route([session.client])["interface"] == session.lan
        else { throw Failure("reservedAddress") }

        for dest in probes + session.dns {
            guard try route([dest])["interface"] == session.tunnel else { throw Failure("routeChanged") }
        }
        let tunnel = try checked("/sbin/ifconfig", [session.tunnel, "inet"], "routeChanged")
        let addresses = tunnel.split(whereSeparator: \.isNewline).compactMap { line -> String? in
            let atoms = line.split(whereSeparator: \.isWhitespace)
            guard atoms.count > 1, atoms[0] == "inet", isUnicast(String(atoms[1])) else { return nil }
            return String(atoms[1])
        }
        guard let address = addresses.first, !tunnel.contains("status: inactive") else { throw Failure("routeChanged") }
        return PathFingerprint(subnet: "\(dotted(low))/\(mask.nonzeroBitCount)", router: router, tunnelAddress: address)
    }

    func requireAvailable() throws {
        guard try checked(systool, ["-n", "net.inet.ip.forwarding"], "systemError")
            .trimmingCharacters(in: .whitespacesAndNewlines) == "0" else { throw Failure("forwardingInUse") }
        let nat = try checked(pf, ["-sn"], "firewallUnavailable")
        let filter = try checked(pf, ["-sr"], "firewallUnavailable")
        guard matches(nat, #"(?m)^nat-anchor "com\.apple/\*" all\s*$"#),
              matches(filter, #"(?m)^anchor "com\.apple/\*" all\s*$"#) else {
            throw Failure("firewallUnavailable")
        }
        let ownNat = try currentAnchorRules("-sn")
        let ownFilter = try currentAnchorRules("-sr")
        guard !hasRules(ownNat), !hasRules(ownFilter) else { throw Failure("firewallInUse") }
    }

    func currentAnchorRules(_ kind: String) throws -> String {
        let listing = try command(pf, ["-a", anchor, kind], nil)
        if listing.status == 0 { return listing.output }
        if listing.output.contains("Anchor or Ruleset does not exist.") { return "" }
        throw Failure("firewallUnavailable")
    }

    func hasRules(_ output: String) -> Bool {
        matches(output, #"(?m)^(nat|no nat|binat|rdr|pass|block|match|anchor|table) "#)
    }

    func install(_ session: Session, path: PathFingerprint, receipt: inout Receipt,
                 persist: (Receipt) throws -> Void) throws {
        let rules = session.rules(subnet: path.subnet)
        _ = try checked(pf, ["-n", "-a", anchor, "-f", "-"], "ruleRejected", rules)
        let enable = try checked(pf, ["-E"], "firewallUnavailable")
        guard let line = enable.split(separator: "\n").first(where: { $0.hasPrefix("Token") }),
              let token = line.split(whereSeparator: \.isWhitespace).last, UInt64(token) != nil
        else { throw Failure("tokenUnavailable") }

        receipt.token = String(token)
        try persist(receipt)
        receipt.ownsRules = true
        try persist(receipt)
        _ = try checked(pf, ["-a", anchor, "-f", "-"], "ruleRejected", rules)
        let nat = try checked(pf, ["-a", anchor, "-sn"], "ruleRejected")
        let filter = try checked(pf, ["-a", anchor, "-sr"], "ruleRejected")
        guard nat.contains(session.client), filter.contains(session.client) else { throw Failure("ruleRejected") }
        guard try preflight(session) == path,
              try checked(systool, ["-n", "net.inet.ip.forwarding"], "systemError")
                .trimmingCharacters(in: .whitespacesAndNewlines) == "0" else { throw Failure("routeChanged") }
        receipt.ownsForwarding = true
        try persist(receipt)
        _ = try checked(systool, ["-w", "net.inet.ip.forwarding=1"], "systemError")
    }

    func restore(_ receipt: inout Receipt, persist: (Receipt) throws -> Void) throws {
        if receipt.ownsForwarding {
            _ = try checked(systool, ["-w", "net.inet.ip.forwarding=0"], "recoveryRequired")
            receipt.ownsForwarding = false
            try persist(receipt)
        }
        if receipt.ownsRules {
            _ = try checked(pf, ["-a", anchor, "-f", "-"], "recoveryRequired", "\n")
            receipt.ownsRules = false
            try persist(receipt)
        }
        if let token = receipt.token {
            guard UInt64(token) != nil else { throw Failure("recoveryRequired") }
            let released = try command(pf, ["-X", token], nil)
            guard released.status == 0 || released.output.contains("token not found") else {
                throw Failure("recoveryRequired")
            }
            receipt.token = nil
            try persist(receipt)
        }
    }
}

func write<T: Encodable>(_ value: T, file: String) throws {
    let data = try JSONEncoder().encode(value)
    try data.write(to: URL(fileURLWithPath: runtime + "/" + file), options: .atomic)
}

func persist(_ receipt: Receipt) throws {
    try write(receipt, file: "private/receipt.json")
    guard chmod(runtime + "/private/receipt.json", 0o600) == 0 else { throw Failure("systemError") }
}

func display(_ phase: String, _ reason: String? = nil, _ session: Session? = nil, _ revision: String? = nil) {
    try? write(Status(phase: phase, reason: reason, lease: session?.lease,
                      worker: phase == "running" ? getpid() : nil, revision: revision), file: "status.json")
}

func openRuntime() throws -> Int32 {
    if mkdir(runtime, 0o755) != 0 && errno != EEXIST { throw Failure("systemError") }
    var info = stat()
    guard lstat(runtime, &info) == 0, info.st_uid == 0,
          (info.st_mode & S_IFMT) == S_IFDIR, info.st_mode & 0o022 == 0 else { throw Failure("systemError") }
    let privateDirectory = runtime + "/private"
    if mkdir(privateDirectory, 0o700) != 0 && errno != EEXIST { throw Failure("systemError") }
    guard lstat(privateDirectory, &info) == 0, info.st_uid == 0,
          (info.st_mode & S_IFMT) == S_IFDIR, info.st_mode & 0o077 == 0 else { throw Failure("systemError") }
    let lock = open(privateDirectory + "/lock", O_CREAT | O_NOFOLLOW | O_CLOEXEC | O_RDWR, 0o600)
    guard lock >= 0 else { throw Failure("systemError") }
    guard flock(lock, LOCK_EX | LOCK_NB) == 0 else {
        close(lock)
        throw Failure("sessionBusy")
    }
    return lock
}

func pruneReceipt() throws {
    try files.removeItem(atPath: runtime + "/private/receipt.json")
}

func runHelper() throws {
    let arguments = Array(CommandLine.arguments.dropFirst())
    if arguments == ["version"] { print("1"); return }
    guard geteuid() == 0 else { throw Failure("permissionDenied") }
    _ = umask(0o022)
    _ = signal(SIGPIPE, SIG_IGN)
    let lock = try openRuntime()
    defer { close(lock) }
    let system = System()
    if arguments == ["recover"] {
        let path = runtime + "/private/receipt.json"
        if files.fileExists(atPath: path) {
            var receipt = try JSONDecoder().decode(Receipt.self, from: Data(contentsOf: URL(fileURLWithPath: path)))
            try system.restore(&receipt, persist: persist)
            try pruneReceipt()
        }
        display("idle")
        return
    }

    guard arguments.first == "serve" else { throw Failure("invalidDevice") }
    let receiptPath = runtime + "/private/receipt.json"
    guard !files.fileExists(atPath: receiptPath) else { throw Failure("recoveryRequired") }
    let session = try Session(Array(arguments.dropFirst()))
    let identity = try system.leaseIdentity(session.lease)
    let path = try system.preflight(session)
    try system.requireAvailable()
    let revision = UUID().uuidString
    var receipt = Receipt(device: session.client)
    try persist(receipt)
    var reason: String?
    do {
        try system.install(session, path: path, receipt: &receipt, persist: persist)
        display("running", nil, session, revision)
        while true {
            Thread.sleep(forTimeInterval: 1.0)
            guard (try? system.leaseIdentity(session.lease)) == identity else { break }
            guard (try? system.preflight(session)) == path,
                  (try? system.checked(systool, ["-n", "net.inet.ip.forwarding"], "routeChanged")
                    .trimmingCharacters(in: .whitespacesAndNewlines)) == "1",
                  (try? system.checked(pf, ["-s", "info"], "routeChanged"))?.contains("Status: Enabled") == true,
                  (try? system.checked(pf, ["-a", anchor, "-sn"], "routeChanged"))?.contains(session.client) == true,
                  (try? system.checked(pf, ["-a", anchor, "-sr"], "routeChanged"))?.contains(session.client) == true
            else { reason = "routeChanged"; break }
        }
    } catch {
        reason = (error as? Failure)?.code ?? "systemError"
    }
    do {
        try system.restore(&receipt, persist: persist)
        try pruneReceipt()
        display(reason == nil ? "idle" : "paused", reason, nil, revision)
    } catch {
        display("recovery", "recoveryRequired")
        throw Failure("recoveryRequired")
    }
    if let reason { throw Failure(reason) }
}

#if !TESTING
@main enum EntryPoint {
    static func main() {
        do {
            try runHelper()
        } catch {
            let code = (error as? Failure)?.code ?? "systemError"
            FileHandle.standardError.write(Data(("POLWAVE:" + code + "\n").utf8))
            exit(1)
        }
    }
}
#endif
