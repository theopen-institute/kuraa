// Kuraa's host for the notes (0601): core/host-bare's notes.bundle in a Bare worklet, started once the window is up,
// so that nothing the app shows waits for it. Once it is ready the app saves through it, so that a save is never written
// over what came meanwhile (merged with it); it commits what the app writes, syncs, and writes what other devices made,
// which the app sees by watching the folder. On Bare's channel it says, a JSON object a line, that it is ready, how its
// devices stand, whether saving is paused, what it wrote of each save, and the invite links asked of it.
//
// From the Sync menu, or the window's foot: an invite link made, for Kuraa or another notes app to join
// these notes by; or another workspace joined by one, the notes here carried into it (`join`).
import BareKit
import Foundation
import Network
#if os(iOS)
import BackgroundTasks
import UIKit
#endif

#if os(macOS)
/**
 * What the host calls this device among the notes' devices, and the person the notes app is where it is made a first
 * time: named as this Mac and its user are.
 */
let deviceName = "\(Host.current().localizedName ?? "Mac") (notes)"
let personName = NSFullUserName().isEmpty ? "Notes" : NSFullUserName()
#else
/**
 * On a phone, its kind (its own name is the system's to give only to apps granted it); the person "Notes" until it is
 * one of theirs.
 */
@MainActor let deviceName = "\(UIDevice.current.model) (notes)"
let personName = "Notes"
#endif

/** Whose the notes app is: its person's name, and whether it is one of their devices (vouched for, 0454). */
struct Whose: Equatable {
  let name: String
  let vouched: Bool
}

/** Asking to be one of its person's devices: the words not yet come, the words, whose it is now, or why not. */
enum Asking: Equatable {
  case starting
  case words(String)
  case done(String)
  case failed(String)
}

/** Why sync did what it did not, in words for the window. */
struct SyncError: LocalizedError {
  let message: String
  var errorDescription: String? { message }
}

@MainActor
final class NotesHost: ObservableObject {
  /** What the window's foot says of syncing. */
  @Published private(set) var said = "Not syncing yet"
  /** The device that last held all this one's notes, and when (0551; a round in the background counts), if one has. */
  @Published private(set) var lastSynced: Synced?
  /** Whether any of its other devices is connected now. */
  @Published private(set) var othersOnline = false

  struct Synced: Equatable {
    let name: String
    let at: Date
  }

  /** When the notes last synced, in words, as of `now`: "Last synced with Kuraa 3 minutes ago"; nil if never. */
  func syncedSaid(now: Date = Date(), short: Bool = false) -> String? {
    guard let lastSynced else { return nil }
    let f = RelativeDateTimeFormatter()
    f.dateTimeStyle = .named
    // Within the minute the foot is looked at again in: just now, not seconds that stand for a minute.
    let when = now.timeIntervalSince(lastSynced.at) < 60 ? "just now" : f.localizedString(for: lastSynced.at, relativeTo: now)
    return short ? "synced \(when)" : "Last synced with \(lastSynced.name) \(when)"
  }

  /** What the window's foot says of syncing: how it stands, and when it last synced while no other device is there. */
  func footSaid(now: Date = Date()) -> String {
    if let joining { return joining }
    if bundlesFolder == nil { return "Not syncing" }
    return [said, othersOnline ? nil : syncedSaid(now: now, short: true), notKept.isEmpty ? nil : "changes not kept"].compactMap { $0 }.joined(separator: " · ")
  }
  /** A change of its person's that the other devices did not keep (1154): of which note, and the note as they wrote it. */
  struct NotKept: Identifiable, Equatable {
    let id: String
    let title: String
    let at: Date
    let text: String
  }

  /** Those not looked at yet: said at the window's foot and in the Sync menu, listed by `NotKeptSheet`. */
  @Published private(set) var notKept: [NotKept] = []
  private static let seenKey = "notKeptSeen"

  /** Looked at: not said again on this device. */
  func notKeptSeen() {
    let seen = UserDefaults.standard.stringArray(forKey: Self.seenKey) ?? []
    UserDefaults.standard.set(Array((seen + notKept.map(\.id)).suffix(500)), forKey: Self.seenKey)
    notKept = []
  }

  /** What the menu says of them, which lists them. */
  var notKeptSaid: String { notKept.count == 1 ? "A Change of Yours Wasn’t Kept…" : "\(notKept.count) Changes of Yours Weren’t Kept…" }
  /** Whether it is up (ready): an invite link can be made. */
  @Published private(set) var ready = false
  /** Joining another workspace, as it goes; nil when not. */
  @Published private(set) var joining: String?
  /** Which of sync's dialogs the window shows (App.swift). */
  @Published var sheet: SyncSheet?
  /** Whose the notes app is, once its host says: their name, and whether it is one of their devices or on its own. */
  @Published private(set) var whose: Whose?
  /** Asking to be one of its person's devices, as it goes; nil when not asking. */
  @Published private(set) var asking: Asking?
  /** Started again once it ends: its key new, once vouched for. */
  private var startAgain = false
  /** The notes, which save through this host once it is ready. */
  weak var store: NoteStore?
  private var worklet: Worklet?
  private var ipc: IPC?
  private var started: Date?
  /** Where it runs: the notes, the app's own data, the bundles (kept to start it again). */
  private var place: (folder: URL, data: URL, bundles: URL)?
  /** What it said last of failing: why a start or a join did not. */
  private var failure: String?
  private var readyWaiters: [CheckedContinuation<Void, Error>] = []
  private var inviteWaiters: [CheckedContinuation<String, Error>] = []
  private var exitWaiters: [CheckedContinuation<Void, Never>] = []
  /** The line last given the host to write (`send`): the next written after it. */
  private var writing: Task<Void, Error>?
  /** V8 set to keep less once, before the first worklet: a setting of the process's. */
  private static var memorySet = false

  /**
   * Started with the folder, the app's own data folder, and where the bundles are (in the app, its Resources/host; else
   * core/host-bare/dist); an invite link joins the workspace where the folder is not there yet.
   */
  func start(folder: URL, data: URL, bundles: URL, invite: String? = nil) {
    guard worklet == nil else { return }
    place = (folder, data, bundles)
    started = Date()
    failure = nil
    do {
      // V8 set to keep less (0601 §5): its heap about 11 MB smaller, the host's most held 71 → 55 MB, its ready a few
      // tens of ms later if at all. Before the first worklet starts.
      if !Self.memorySet {
        Worklet.optimizeForMemory(true)
        Self.memorySet = true
      }
      let worklet = try Worklet()
      let ipc = try IPC(worklet: worklet)
      var arguments = [
        "KURAA_NOTES_DIR=\(folder.path)",
        "KURAA_NOTES_DATA=\(data.path)",
        // libgit2 alone, no git program beside it (as on a phone): its long calls on a thread of their own (build.mjs).
        "KURAA_GIT=libgit2-alone",
        "KURAA_DEVICE_NAME=\(deviceName)",
        "KURAA_PERSON_NAME=\(personName)",
      ]
      if let invite { arguments.append("KURAA_INVITE=\(invite)") }
      try worklet.start(bundles.appendingPathComponent("notes.bundle"), arguments: arguments)
      self.worklet = worklet
      self.ipc = ipc
      said = invite == nil ? "Starting sync…" : "Joining…"
      watchDevice()
      Task { await listen(ipc) }
      Task {
        let code = await worklet.wait()
        print("host: worklet exited with \(code)")
        self.exited(worklet, code)
      }
    } catch {
      said = "Sync could not start: \(error)"
    }
  }

  /** The worklet gone: every wait answered, the notes written by the app again. */
  private func exited(_ w: Worklet, _ code: Int32) {
    guard worklet === w else { return }
    worklet = nil
    ipc = nil
    writing = nil
    ready = false
    if joining == nil { said = code == 0 ? "Sync stopped" : failure.map { "Sync failed: \($0)" } ?? "Sync stopped (\(code))" }
    store?.hostGone()
    let why = SyncError(message: failure ?? "Sync stopped (\(code))")
    for c in readyWaiters { c.resume(throwing: why) }
    for c in inviteWaiters { c.resume(throwing: why) }
    for c in exitWaiters { c.resume() }
    readyWaiters = []
    inviteWaiters = []
    exitWaiters = []
    if case .words = asking { asking = .failed(why.message) }
    if asking == .starting { asking = .failed(why.message) }
    // Vouched for: started again with its new key, as one of its person's devices.
    if startAgain, let place {
      startAgain = false
      start(folder: place.folder, data: place.data, bundles: place.bundles)
    }
  }

  /**
   * Asking to be one of its person's devices (0454): its host shows four words (`asking`, .words), to be typed on the
   * device holding their identity (Kuraa: Settings › You › Add a device…); once vouched for, it is theirs (.done), and
   * the host starts again with its new key. Asked again while words stand: the same words.
   */
  func askToBeYours() {
    guard let ipc, ready else {
      asking = .failed("Sync is not running yet")
      return
    }
    if case .words = asking {} else { asking = .starting }
    let written = send(Data("{\"yours\":true}\n".utf8), to: ipc)
    Task {
      do { try await written.value } catch { self.asking = .failed("\(error)") }
    }
  }

  /** The dialog closed: what it said is let go (words still standing go on standing until they expire). */
  func doneAsking() {
    if case .words = asking { return }
    asking = nil
  }

  /** What the system says of the device, listened to from the first start for as long as the app runs (`watchDevice`). */
  private var network: NWPathMonitor?
  /** The interface and gateways the network's path last went through, while online. */
  private var through: String?
  #if os(macOS)
  private var pressure: DispatchSourceMemoryPressure?
  #else
  private var memoryWarning: NSObjectProtocol?
  #endif

  /**
   * The host told, as Kuraa's own apps tell theirs, when the device is short of memory (0401), which has it let go of
   * what it can make again, and when the network changed under it while online (0985), which has it look its devices up
   * again: a JSON line each, `{"memory":"low"|"critical"}` and `{"network":"changed"}`.
   */
  private func watchDevice() {
    guard network == nil else { return }
    let monitor = NWPathMonitor()
    network = monitor
    monitor.pathUpdateHandler = { [weak self] p in
      // The interface it prefers, not each one there is: a hotspot or a VPN appearing beside it is no change of network
      // (as apps/ios's DeviceWatch has it).
      guard p.status == .satisfied else { return }
      let now = (p.availableInterfaces.first.map { "\($0.type):\($0.name)" } ?? "") + "|" + p.gateways.map { "\($0)" }.joined(separator: ",")
      Task { @MainActor in self?.networkNow(now) }
    }
    monitor.start(queue: DispatchQueue(label: "org.kuraa.notes.network"))
    #if os(macOS)
    let source = DispatchSource.makeMemoryPressureSource(eventMask: [.warning, .critical], queue: .main)
    source.setEventHandler { [weak self] in
      MainActor.assumeIsolated {
        guard let self, let said = self.pressure?.data else { return }
        self.tell(["memory": said.contains(.critical) ? "critical" : "low"])
      }
    }
    pressure = source
    source.resume()
    #else
    // iOS says it once, as it is about to end apps that keep too much.
    memoryWarning = NotificationCenter.default.addObserver(forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: .main) { [weak self] _ in
      MainActor.assumeIsolated { self?.tell(["memory": "critical"]) }
    }
    #endif
  }

  /** What the network goes through now: the host told where that is not what it was. */
  private func networkNow(_ now: String) {
    if let through, through != now { tell(["network": "changed"]) }
    through = now
  }

  /** A line for the host while it runs; one it was not there for is not kept: it starts on what is so then. */
  private func tell(_ said: [String: String]) {
    guard let ipc, var line = try? JSONSerialization.data(withJSONObject: said) else { return }
    line.append(10)
    print("notes: \(said.map { "\($0) \($1)" }.joined()): the host told")
    _ = send(line, to: ipc)
  }

  /** Saved and stopped (the app quitting). */
  func close() async {
    guard let ipc else { return }
    try? await send(Data("{\"close\":true}\n".utf8), to: ipc).value
  }

  /** Saved and stopped, and waited for: ended if it has not within 15 s. */
  func stop() async {
    guard let w = worklet else { return }
    await close()
    let ending = Task { @MainActor in
      try? await Task.sleep(for: .seconds(15))
      if self.worklet === w { w.terminate() }
    }
    await withCheckedContinuation { c in
      if worklet !== w { c.resume() } else { exitWaiters.append(c) }
    }
    ending.cancel()
  }

  #if os(iOS)
  /** Suspended (a phone's app in the background), and the system's time asked for meanwhile. */
  private var suspended = false
  private var background: UIBackgroundTaskIdentifier = .invalid

  /**
   * Going to the background: the host told (Bare's suspend: it commits what changed and lets its devices go), and
   * given the system's time for it; it says when it is done (`suspended`), which gives that time back.
   */
  func toBackground() {
    guard let worklet, !suspended else { return }
    suspended = true
    background = UIApplication.shared.beginBackgroundTask(withName: "Notes saved") { [weak self] in self?.suspendedNow() }
    worklet.suspend(linger: 25_000)
  }

  /** Back: the host resumed (Bare's resume), reaching its devices again. */
  func toForeground() {
    guard let worklet, suspended else { return }
    suspended = false
    suspendedNow()
    worklet.resume()
    print("host: resumed")
  }

  /** The system's task that wakes the app to sync (0327), as the Info.plist permits it (apps/notes-ios/build.mjs). */
  nonisolated static let syncTask = "org.kuraa.notes.sync"
  /** How many times the host has said it suspended, and that a round was done: what a round waits on. */
  private var suspends = 0
  private var rounds = 0

  /** Ask the system to wake the app to sync, no sooner than 15 minutes from now (one asked for replaces the last). */
  nonisolated static func scheduleSync() {
    let request = BGAppRefreshTaskRequest(identifier: syncTask)
    request.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60)
    do {
      try BGTaskScheduler.shared.submit(request)
    } catch {
      // The Simulator, or Background App Refresh turned off for the app in Settings: no rounds, as asked.
      print("notes: not woken to sync: \(error)")
    }
  }

  /**
   * A round woken by the system to sync (0327): the host woken (Bare's wakeup) for as long as `ms`, to reach its
   * devices, take their work and give them its own, then commit and idle again; done once it says so, or once the
   * system takes back the time it gave (this task cancelled; the host idles at its deadline whatever it is doing).
   * The host already started (the app started by the system for the round starts it first: NotesApp.swift).
   */
  func syncRound(ms: Int32 = 25_000) async {
    Self.scheduleSync()
    do { try await untilReady() } catch { return print("notes: woken to sync, but sync did not start: \(error.localizedDescription)") }
    // In front (the person opened it as the round came): nothing to wake.
    guard let worklet, UIApplication.shared.applicationState != .active else { return }
    let began = Date()
    if !suspended {
      let was = suspends
      suspended = true
      worklet.suspend(linger: 25_000)
      guard await waitFor(seconds: 10, { self.suspends > was }) else { return }
    }
    let was = rounds
    worklet.wakeup(deadline: ms)
    let done = await waitFor(seconds: TimeInterval(ms) / 1000 + 3) { self.rounds > was }
    print("notes: round \(done ? "done" : "not done") in \(Int(Date().timeIntervalSince(began) * 1000)) ms\(Task.isCancelled ? ": the system took its time back" : "")")
  }

  /** Whether `holds` came to hold within so long, looked at every tenth of a second; no longer once this task is cancelled. */
  private func waitFor(seconds: TimeInterval, _ holds: () -> Bool) async -> Bool {
    let until = Date().addingTimeInterval(seconds)
    while !holds() {
      if Task.isCancelled || Date() >= until { return false }
      try? await Task.sleep(for: .milliseconds(100))
    }
    return true
  }
  #endif

  /** The host has committed and let its devices go: the system's time given back. */
  private func suspendedNow() {
    #if os(iOS)
    if background != .invalid {
      UIApplication.shared.endBackgroundTask(background)
      background = .invalid
    }
    #endif
  }

  /** Until it is ready, or has failed (why, then). */
  func untilReady() async throws {
    if ready { return }
    guard worklet != nil else { throw SyncError(message: failure ?? "Sync is not running") }
    try await withCheckedThrowingContinuation { readyWaiters.append($0) }
  }

  /** An invite link to these notes, for one device to join by within `hours` (Kuraa, or another notes app). */
  func invite(hours: Int = 24) async throws -> String {
    guard let ipc, ready else { throw SyncError(message: "Sync is not running yet") }
    let line = Data("{\"invite\":{\"hours\":\(hours)}}\n".utf8)
    return try await withCheckedThrowingContinuation { c in
      inviteWaiters.append(c)
      let written = send(line, to: ipc)
      Task {
        do { try await written.value } catch {
          if !self.inviteWaiters.isEmpty { self.inviteWaiters.removeFirst().resume(throwing: error) }
        }
      }
    }
  }

  /**
   * Another workspace joined by an invite link, and the notes here carried into it: the host stopped (what was typed
   * saved and committed first), the notes' folder set aside, the workspace joined where it was, then each note set aside
   * added to it (one of the same name and other text kept beside, "… (this Mac)"), and committed and synced as any.
   * Where the join fails, the folder set aside is put back as it was, and sync starts again on it. The folder set aside
   * stays, beside, until the person removes it: nothing of theirs is deleted.
   */
  func join(_ link: String) async throws {
    guard let place, let store else { throw SyncError(message: "Sync is not set up in this app") }
    let fm = FileManager.default
    joining = "Saving…"
    defer { joining = nil }
    store.writeEverything()
    await stop()
    let stamp = Date().formatted(.iso8601.year().month().day().time(includingFractionalSeconds: false)).replacingOccurrences(of: ":", with: ".")
    let aside = place.folder.deletingLastPathComponent().appendingPathComponent("\(place.folder.lastPathComponent) before joining \(stamp)")
    let had = fm.fileExists(atPath: place.folder.path)
    if had { try fm.moveItem(at: place.folder, to: aside) }
    store.reload()
    joining = "Joining…"
    start(folder: place.folder, data: place.data, bundles: place.bundles, invite: link.trimmingCharacters(in: .whitespacesAndNewlines))
    do {
      try await untilReady()
    } catch {
      // Put back as it was: what the join made of the folder in the Trash, the notes where they were.
      await stop()
      if fm.fileExists(atPath: place.folder.path) { try? fm.trashItem(at: place.folder, resultingItemURL: nil) }
      if had { try? fm.moveItem(at: aside, to: place.folder) }
      store.reload()
      joining = nil
      start(folder: place.folder, data: place.data, bundles: place.bundles)
      throw SyncError(message: "Could not join: \(error.localizedDescription)")
    }
    joining = "Adding your notes…"
    if had { carry(from: aside, into: place.folder) }
    store.reload()
  }

  /** The notes in `from` added to `into`: one there by the same name with other text kept beside it, "… (this Mac)". */
  private func carry(from: URL, into: URL) {
    let fm = FileManager.default
    let files = (try? fm.contentsOfDirectory(at: from, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles])) ?? []
    for src in files where NoteStore.kinds.contains(src.pathExtension.lowercased()) {
      guard let text = try? String(contentsOf: src, encoding: .utf8) else { continue }
      var dest = into.appendingPathComponent(src.lastPathComponent)
      if let there = try? String(contentsOf: dest, encoding: .utf8) {
        if there == text { continue }
        let title = src.deletingPathExtension().lastPathComponent
        var n = 1
        repeat {
          dest = into.appendingPathComponent("\(title) (this Mac\(n == 1 ? "" : " \(n)")).\(src.pathExtension)")
          n += 1
        } while fm.fileExists(atPath: dest.path)
      }
      do { try text.write(to: dest, atomically: true, encoding: .utf8) } catch { print("notes: could not carry \(src.lastPathComponent): \(error)") }
    }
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
    let written = send(line, to: ipc)
    Task {
      do { try await written.value } catch { self.store?.saveFailed(file, "\(error)") }
    }
  }

  /**
   * A line for the host, written once the one before it has been (0613 M5): each written from a task of its own, two
   * saves' lines could go in either order, or into each other where a write waits for room partway.
   */
  private func send(_ line: Data, to ipc: IPC) -> Task<Void, Error> {
    let before = writing
    let this = Task {
      _ = await before?.result
      try await ipc.write(line)
    }
    writing = this
    return this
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
  }

  private func heard(_ line: Data) {
    guard let o = try? JSONSerialization.jsonObject(with: line) as? [String: Any] else { return }
    if let log = o["log"] as? String { print("host: \(log)") }
    // What it wrote of other devices' work: read again (a phone has no FSEvents; on a Mac, read once more at most).
    if let changed = o["changed"] as? [String], let store {
      store.changedOnDisk(changed.map { store.folder.appendingPathComponent($0).path })
    }
    if o["suspended"] as? Bool == true {
      print("host: suspended")
      #if os(iOS)
      suspends += 1
      #endif
      suspendedNow()
    }
    #if os(iOS)
    if o["round"] != nil { rounds += 1 }
    #endif
    if o["ready"] != nil {
      let ms = Int(Date().timeIntervalSince(started ?? Date()) * 1000)
      print("host: ready \(ms) ms after the worklet was started (inside: \(o["ms"] ?? "?") ms), memory \(o["memory"] ?? "?")")
      said = "Syncing"
      ready = true
      if let you = o["you"] as? [String: Any], let name = you["name"] as? String {
        whose = Whose(name: name, vouched: you["vouched"] as? Bool ?? false)
      }
      // From now on the notes are saved through the host.
      store?.saver = { [weak self] file, base, text in self?.save(file, base: base, text: text) }
      // Its folder made by joining (an invite at the first start): read now, as a Mac's FSEvents would have it.
      if let store, store.notes.isEmpty { store.changedOnDisk([store.folder.path]) }
      for c in readyWaiters { c.resume() }
      readyWaiters = []
    }
    if let link = o["invite"] as? String, !inviteWaiters.isEmpty {
      inviteWaiters.removeFirst().resume(returning: link)
    }
    if let error = o["error"] as? String {
      print("host: error: \(error)")
      if !inviteWaiters.isEmpty { inviteWaiters.removeFirst().resume(throwing: SyncError(message: error)) }
    }
    if let words = o["yoursWords"] as? String { asking = .words(words) }
    if let failed = o["yoursFailed"] as? String { asking = .failed(failed) }
    if let yours = o["yours"] as? [String: Any], let name = yours["name"] as? String {
      // The worklet ends now, to be started again (exited).
      asking = .done(name)
      startAgain = true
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
    if let lost = o["notKept"] as? [[String: Any]] {
      let seen = Set(UserDefaults.standard.stringArray(forKey: Self.seenKey) ?? [])
      notKept = lost.compactMap { n in
        guard let commit = n["commit"] as? String, !seen.contains(commit), let path = n["path"] as? String, let at = n["at"] as? Double, let text = n["text"] as? String else { return nil }
        return NotKept(id: commit, title: ((path as NSString).lastPathComponent as NSString).deletingPathExtension, at: Date(timeIntervalSince1970: at / 1000), text: text)
      }
    }
    if o.keys.contains("status") {
      if let s = o["status"] as? [String: Any], let devices = s["devices"] as? Int, let online = s["online"] as? Int {
        said = devices == 0 ? "No other devices yet" : online == 0 ? "Other devices offline" : "In sync with \(online) device\(online == 1 ? "" : "s")"
        othersOnline = online > 0
        if let synced = s["synced"] as? [String: Any], let name = synced["name"] as? String, let at = synced["at"] as? Double {
          lastSynced = Synced(name: name, at: Date(timeIntervalSince1970: at / 1000))
        }
      }
    }
    if let failed = o["failed"] as? String {
      print("host: failed: \(failed)")
      // Its first line, without the error's name where it has one.
      let first = String(failed.split(separator: "\n").first ?? "")
      let why = first.replacingOccurrences(of: #"^\w*Error: "#, with: "", options: .regularExpression)
      failure = why
      said = "Sync failed: \(why)"
    }
  }
}
