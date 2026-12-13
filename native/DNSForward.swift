import Darwin
import Foundation

// Called as the logged-in user. Pin only these upstream DNS sockets to Wi-Fi.
func forwardDNS(_ args: [String]) throws {
    guard args.count == 3, matches(args[0], #"\Aen[0-9]{1,6}\z"#),
          isUnicast(args[1]), args[2] == "udp" || args[2] == "tcp"
    else { throw Failure("invalidDns") }
    var query = Data()
    while let chunk = try FileHandle.standardInput.read(upToCount: 4097 - query.count), !chunk.isEmpty {
        query += chunk
        guard query.count <= 4096 else { throw Failure("invalidDns") }
    }
    guard query.count >= 12 else { throw Failure("invalidDns") }
    let tcp = args[2] == "tcp"
    var iface = if_nametoindex(args[0])
    guard iface != 0 else { throw Failure("routeChanged") }
    let fd = socket(AF_INET, tcp ? SOCK_STREAM : SOCK_DGRAM, tcp ? IPPROTO_TCP : IPPROTO_UDP)
    guard fd >= 0 else { throw Failure("dnsUnavailable") }
    defer { Darwin.close(fd) }
    var one: Int32 = 1
    guard setsockopt(fd, IPPROTO_IP, IP_BOUND_IF, &iface, socklen_t(MemoryLayout.size(ofValue: iface))) == 0,
          setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &one, socklen_t(MemoryLayout.size(ofValue: one))) == 0
    else { throw Failure("dnsUnavailable") }
    var remote = sockaddr_in()
    let length = socklen_t(MemoryLayout<sockaddr_in>.size)
    remote.sin_len = UInt8(length)
    remote.sin_family = sa_family_t(AF_INET)
    remote.sin_port = UInt16(53).bigEndian
    guard inet_pton(AF_INET, args[1], &remote.sin_addr) == 1,
          withUnsafePointer(to: &remote, { p in
              p.withMemoryRebound(to: sockaddr.self, capacity: 1) { connect(fd, $0, length) }
          }) == 0 else { throw Failure("dnsUnavailable") }

    func sendBytes(_ data: Data) throws {
        try data.withUnsafeBytes { bytes in
            var offset = 0
            while offset < bytes.count {
                let count = send(fd, bytes.baseAddress! + offset, bytes.count - offset, 0)
                guard count > 0 else { throw Failure("dnsUnavailable") }
                offset += count
            }
        }
    }

    func readBytes(_ size: Int) throws -> Data {
        var buffer = Data(count: size)
        var offset = 0
        repeat {
            let count = buffer.withUnsafeMutableBytes { recv(fd, $0.baseAddress! + offset, size - offset, 0) }
            guard count > 0 else { throw Failure("dnsUnavailable") }
            offset += count
        } while tcp && offset < size
        return buffer.prefix(offset)
    }

    if tcp {
        try sendBytes(Data([UInt8(query.count >> 8), UInt8(query.count & 255)]) + query)
        let length = try readBytes(2)
        let count = Int(length[0]) << 8 | Int(length[1])
        guard count >= 12 else { throw Failure("dnsUnavailable") }
        try FileHandle.standardOutput.write(contentsOf: readBytes(count))
    } else {
        try sendBytes(query)
        try FileHandle.standardOutput.write(contentsOf: readBytes(65535))
    }
}
