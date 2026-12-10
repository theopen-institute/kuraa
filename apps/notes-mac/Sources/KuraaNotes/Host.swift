// Kuraa's host for the notes (0601): packages/host-bare's notes.bundle in a Bare worklet, started once the window is up,
// so that nothing the app shows waits for it. Once it is ready the app saves through it, so that a save is never written
// over what came meanwhile (merged with it); it commits what the app writes, syncs, and writes what other devices made,
// which the app sees by watching the folder. On Bare's channel it says, a JSON object a line, that it is ready, how its
// devices stand, whether saving is paused, and what it wrote of each save.
import BareKit
import Foundation

@MainActor
final class NotesHost: ObservableObject {
  /** What the window's foot says of syncing. */
  @Published private(set) var said = "Not syncing yet"
  /** The notes, which save through this host once it is ready. */
  weak var store: NoteStore?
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
        self.store?.hostGone()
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

  /** A note saved: the host writes it, merged with what came since `base` where the file has moved on (`saved`). */
  func save(_ file: String, base: String?, text: String) {
    guard let ipc else {
      store?.saveFailed(file, "sync is not running")
      return
    }
    let message: [String: Any] = ["save": ["path": file, "base": base.map { $0 as Any } ?? NSNull(), "text": text] as [String: Any]]
    guard var line = try? JSONSerialization.data(withJSONObject: message) else {
      store?.saveFailed(file, "could not be said to the host")
      return
    }
    line.append(10)
    Task {
      do { try await ipc.write(line) } catch { self.store?.saveFailed(file, "\(error)") }
    }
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
      // From now on the notes are saved through the host.
      store?.saver = { [weak self] file, base, text in self?.save(file, base: base, text: text) }
    }
    if let saved = o["saved"] as? [String: Any], let file = saved["path"] as? String, let text = saved["text"] as? String {
      store?.saved(file, text)
    }
    if let failed = o["saveFailed"] as? [String: Any], let file = failed["path"] as? String {
      store?.saveFailed(file, failed["error"] as? String ?? "")
    }
    if o.keys.contains("paused") {
      // Saving paused (nothing committed or synced, the notes kept here as typed), or going again.
      if let why = o["paused"] as? String {
        print("host: \(why)")
        said = why
      } else {
        said = "Syncing"
      }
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
