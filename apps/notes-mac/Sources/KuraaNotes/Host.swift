// Kuraa's host for the notes (0601): packages/host-bare's notes.bundle in a Bare worklet, started once the window is up,
// so that nothing the app shows waits for it. It commits what the app writes, syncs, and writes what other devices made,
// which the app sees by watching the folder; on Bare's channel it says, a JSON object a line, that it is ready and how
// its devices stand.
import BareKit
import Foundation

@MainActor
final class NotesHost: ObservableObject {
  /** What the window's foot says of syncing. */
  @Published private(set) var said = "Not syncing yet"
  private var worklet: Worklet?
  private var ipc: IPC?
  private var started: Date?

  /**
   * Started with the folder, the app's own data folder, and where the bundles are (`bundles`: packages/host-bare/dist in
   * the spike); an invite link joins the workspace where the folder is not there yet.
   */
  func start(folder: URL, data: URL, bundles: URL, invite: String?) {
    guard worklet == nil else { return }
    started = Date()
    do {
      // V8 set to keep less (0601 §5): its heap about 11 MB smaller, the host's most held 71 → 55 MB, its ready a few
      // tens of ms later if at all. Before the first worklet starts.
      Worklet.optimizeForMemory(true)
      let worklet = try Worklet()
      let ipc = try IPC(worklet: worklet)
      var arguments = [
        "KURAA_NOTES_DIR=\(folder.path)",
        "KURAA_NOTES_DATA=\(data.path)",
        // libgit2 on the host's own thread, as the notes entry has it (build.mjs): no thread of libgit2's, and with it
        // no git-worker.bundle.
        "KURAA_GIT=libgit2-alone",
        "KURAA_DEVICE_NAME=\(Host.current().localizedName ?? "Mac") (notes)",
      ]
      if let invite { arguments.append("KURAA_INVITE=\(invite)") }
      try worklet.start(bundles.appendingPathComponent("notes.bundle"), arguments: arguments)
      self.worklet = worklet
      self.ipc = ipc
      said = "Starting sync…"
      Task { await listen(ipc) }
      Task {
        let code = await worklet.wait()
        print("host: worklet exited with \(code)")
        self.said = "Sync stopped (\(code))"
      }
    } catch {
      said = "Sync could not start: \(error)"
    }
  }

  /** Saved and stopped (the app quitting). */
  func close() async {
    guard let ipc else { return }
    try? await ipc.write(Data("{\"close\":true}\n".utf8))
  }

  private func listen(_ ipc: IPC) async {
    var buffer = Data()
    for await data in ipc {
      buffer.append(data)
      while let end = buffer.firstIndex(of: 10) {
        let line = buffer[buffer.startIndex..<end]
        buffer = Data(buffer[buffer.index(after: end)...])
        heard(line)
      }
    }
    said = "Sync stopped"
  }

  private func heard(_ line: Data) {
    guard let o = try? JSONSerialization.jsonObject(with: line) as? [String: Any] else { return }
    if let log = o["log"] as? String { print("host: \(log)") }
    if o["ready"] != nil {
      let ms = Int(Date().timeIntervalSince(started ?? Date()) * 1000)
      print("host: ready \(ms) ms after the worklet was started (inside: \(o["ms"] ?? "?") ms), memory \(o["memory"] ?? "?")")
      said = "Syncing"
    }
    if o.keys.contains("status") {
      if let s = o["status"] as? [String: Any], let devices = s["devices"] as? Int, let online = s["online"] as? Int {
        said = devices == 0 ? "No other devices yet" : online == 0 ? "Other devices offline" : "In sync with \(online) device\(online == 1 ? "" : "s")"
      }
    }
    if let failed = o["failed"] as? String {
      print("host: failed: \(failed)")
      said = "Sync failed: \(failed.split(separator: "\n").first ?? "")"
    }
  }
}
