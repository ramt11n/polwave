import Foundation
import Darwin

struct InvalidUpdate: Error {}

func runTool(_ program: String, _ arguments: [String]) throws -> String {
    let task = Process()
    let output = Pipe()
    task.executableURL = URL(fileURLWithPath: program)
    task.arguments = arguments
    task.standardInput = FileHandle.nullDevice
    task.standardOutput = output
    task.standardError = output
    try task.run()
    let data = output.fileHandleForReading.readDataToEndOfFile()
    task.waitUntilExit()
    guard task.terminationStatus == 0 else { throw InvalidUpdate() }
    return String(decoding: data, as: UTF8.self)
}

func team(_ path: String) throws -> String {
    let metadata = try runTool("/usr/bin/codesign", ["-d", "--verbose=4", path])
    guard let record = metadata.split(separator: "\n").first(where: { $0.hasPrefix("TeamIdentifier=") })
        else { throw InvalidUpdate() }
    return String(record.dropFirst("TeamIdentifier=".count))
}

func inspect(_ url: URL, version: String?) throws {
    let folder = url.path
    var info = stat()
    guard lstat(folder, &info) == 0, info.st_uid == getuid(),
          info.st_mode & S_IFMT == S_IFDIR,
          let bundle = Bundle(url: url), bundle.bundleIdentifier == "app.polwave.desktop",
          bundle.infoDictionary?["CFBundleShortVersionString"] is String,
          version == nil || bundle.infoDictionary?["CFBundleShortVersionString"] as? String == version,
          let executable = bundle.executableURL, FileManager.default.isExecutableFile(atPath: executable.path)
        else { throw InvalidUpdate() }
    _ = try runTool("/usr/bin/codesign", ["--verify", "--deep", "--strict", folder])
}

func swap(_ from: URL, _ to: URL) throws {
    guard renameatx_np(AT_FDCWD, from.path, AT_FDCWD, to.path, UInt32(RENAME_SWAP)) == 0 else { throw InvalidUpdate() }
}

@main enum UpdateSwap {
    static func main() {
        do {
            let args = Array(CommandLine.arguments.dropFirst())
            guard args.count == 4, getuid() != 0, let pid = Int32(args[0]), pid > 1, pid != getpid()
                else { throw InvalidUpdate() }
            let app = URL(fileURLWithPath: args[1]).standardizedFileURL
            let candidate = URL(fileURLWithPath: args[2]).standardizedFileURL
            let staging = candidate.deletingLastPathComponent()
            guard app.pathExtension == "app", candidate.lastPathComponent == "Polwave.app",
                  staging.lastPathComponent.hasPrefix(".polwave-update-"),
                  staging.deletingLastPathComponent().path == app.deletingLastPathComponent().path,
                  staging.path == staging.resolvingSymlinksInPath().path,
                  app.path == app.resolvingSymlinksInPath().path else { throw InvalidUpdate() }
            try inspect(app, version: nil)
            try inspect(candidate, version: args[3])
            let oldTeam = try team(app.path)
            guard oldTeam == "not set" || oldTeam == (try? team(candidate.path)) else { throw InvalidUpdate() }
            for _ in 0..<120 {
                if kill(pid, 0) != 0 && errno == ESRCH { break }
                Thread.sleep(forTimeInterval: 0.25)
            }
            guard kill(pid, 0) != 0 && errno == ESRCH else { throw InvalidUpdate() }
            try swap(app, candidate)
            do {
                _ = try runTool("/usr/bin/open", ["-n", app.path])
            } catch {
                try swap(app, candidate)
                _ = try? runTool("/usr/bin/open", ["-n", app.path])
                throw error
            }
            try? FileManager.default.removeItem(at: staging)
        } catch {
            FileHandle.standardError.write(Data("Polwave could not apply the update.\n".utf8))
            exit(1)
        }
    }
}
