// Kuraa on iOS (0221's step 8, 0275, 0291; on Tauri, 0399): the host in a Bare worklet (bare-kit), as the desktop app
// runs it in Node. The host says on Bare's channel to it, a JSON object a line (core/host-bare/src/phone.ts): where
// its page is and its access code, or why it could not start; each line of its log; that it has saved and let its
// devices go, once the app is going to the background. The plugin (KuraaPlugin.swift) shows what it says: its page in
// Tauri's web view, its render page (render.html, 0300) beside it. Now and then, while it is in the background, the
// system wakes the app for a while to sync (0327), and for longer while it is charging (0400).
import BackgroundTasks
import BareKit
import KuraaSignerC
import OSLog
import UIKit

/** What the app says (Console.app, Xcode, `log stream --predicate 'subsystem == "org.kuraa.ios"'`). */
let appLog = Logger(subsystem: "org.kuraa.ios", category: "app")
/** What the host says: its own log lines and every library's console. */
let hostLog = Logger(subsystem: "org.kuraa.ios", category: "host")

/**
 * The host: started in a worklet of its own, with its folders and what it carries; its page, once it says it. Going to
 * the background, it saves and lets its devices go while the system gives the app time (a background task), then
 * idles; back, it listens at its address again and reaches them, and is started anew only where it cannot (1083).
 */
@MainActor
final class KuraaHost {
  static let shared = KuraaHost()
  /** The system's task that wakes the app to sync (0327), as the Info.plist permits it (apps/ios/build.mjs). */
  nonisolated static let syncTask = "org.kuraa.ios.sync"
  /** The system's task for a longer round while the phone is charging (0400): a first copy, a long fetch. */
  nonisolated static let longTask = "org.kuraa.ios.sync-long"

  /**
   * What the plugin is told: the page (with its access code) as soon as the host serves it, while it gets ready (1094);
   * the page and the render page (0300, its code after the #), once it is ready for what they ask; why it could not
   * start; or what it measured, when launched to measure it (KURAA_BENCH, 0327).
   */
  enum Said { case opening(page: URL), served(page: URL, renders: URL), failed(String), measured(String) }
  /** Whoever shows what the host says: told the last thing said as it is set, then each as it is said. */
  var onSaid: ((Said) -> Void)? {
    didSet { if let last { onSaid?(last) } }
  }
  private var last: Said?
  private var failed: String?
  /** The app's footprint at each of the bench's steps, as the host said them. */
  private var footprints: [String] = []
  private var worklet: Worklet?
  private var ipc: IPC?
  /** The host's ends of its channel to the app's signer (0743, step 4: signer_ios.rs), closed once it is gone. */
  private var signerFds: [Int32] = []
  /** The device's facts told the host as they change (0389, step 3), while this is kept. */
  private var deviceWatching: DeviceWatch.Token?
  /** The network's changes told the host (0985), while this is kept. */
  private var pathWatching: DeviceWatch.Token?
  /**
   * The host's access code, one for as long as the app runs (1036): a host started again takes the page the one before
   * it served, which stays as it is and makes its connections anew, and is not loaded over what its person was doing.
   */
  private let code: String = (0..<32).map { _ in String(format: "%02x", UInt8.random(in: 0...255)) }.joined()
  /** Where the host serves its page, once it says (asked again on coming back). */
  private var served: URL?
  /**
   * The ports of the pages of everyone signed in (0479, step 6), as the host last said: the window shows whichever of
   * theirs is chosen, and each is answered as the app's own page is.
   */
  private(set) var pagePorts: Set<Int> = []
  /** Whose each of those pages is, by its port: the word the system is told whose a thing is by (0479). */
  private(set) var pagePeople: [Int: String] = [:]
  private var suspended = false
  /** Whether the app is in the background, as the plugin last said. */
  private var inBackground = false
  /**
   * Whether the app's player reads with a voice of the host's, which it asks the host for (0811): while it does, the
   * host is not suspended in the background, so that it can say the passages; once it stops or pauses, it is.
   */
  private var readingHolds = false
  /** Whether the host was kept running in the background for a reading: looked at as the app comes back. */
  private var keptForReading = false
  /**
   * Back from the background with the host still answering (0717): for the window to look at its page, which iOS may
   * have ended meanwhile (one started again says so by `onSaid`).
   */
  var onBack: ((TimeInterval) -> Void)?
  private var background: UIBackgroundTaskIdentifier = .invalid
  /** When this start began, for how long the host took to serve (ProcessInfo's uptime, in seconds). */
  private var startedAt: TimeInterval = 0

  /** How long the worklet may run once suspended before it idles: what is left of the system's ~30 s, and a margin. */
  private static let lingerMs: Int32 = 25_000
  /** How long a host that listens but says nothing is waited for on coming back, before it is started again (0984). */
  private static let backWaitS: TimeInterval = 10
  /** How long a host told to end is waited for before a new one is started (0984), where it still holds its address. */
  private static let endWaitS: TimeInterval = 10
  /**
   * The same where nothing listens at its address any longer (1015): there is no port to wait for, and the page has no
   * host until the new one serves. A host that ends at all does so in well under a second.
   */
  private static let goneWaitS: TimeInterval = 1.5
  /**
   * How long a host just back is given to listen again (1083), where it has not said yet whether it does: it let go of
   * its address as the app went, so that no one listens there at first says nothing of it.
   */
  private static let listenWaitS: TimeInterval = 3
  /** Whether the host listens again since the app last came back, as it said; nil until it has. */
  private var listensAgain: Bool?
  /** Why the host was started again, and what it took (1015): told the new one, for its log, which the app's own is not in. */
  private var startedAgain: String?
  /** When the app went to the background, while it is there. */
  private var wentAway: Date?
  /** What an app that was never seen to leave is taken to have been away for. */
  private static let longAwayS: TimeInterval = 3600
  /** Each coming back counted: a look at the host begun at one is not gone on with after the next. */
  private var backs = 0
  /** How long a round woken to sync may run (Bare's deadline, after which the worklet idles): under the system's ~30 s. */
  nonisolated static let roundMs: Int32 = 25_000
  /** How soon after it goes to the background, or after a round, the app asks to be woken to sync: the system decides when. */
  private static let syncEvery: TimeInterval = 15 * 60
  /**
   * How long a round while charging may run (0400): the system gives a processing task minutes, not a fixed number,
   * and takes them back when it likes; three is well within what it gives, and what a first copy of a large workspace
   * or a long fetch needs is most of it.
   */
  nonisolated private static let longRoundMs: Int32 = 180_000
  /** How soon after a long round, or after going to the background, the next is asked for: the system waits for power. */
  nonisolated private static let longEvery: TimeInterval = 60 * 60
  /** What the host has said so far that a round waits on: that it suspended, that a round was done (a count of each). */
  private var suspends = 0
  private var rounds = 0
  /** A round tried by hand already (KURAA_TRY_ROUND, a build for trying it): once a launch. */
  private var triedRound = false

  private init() {}

  /** How long ago the app began, in milliseconds, for the app's own log. */
  nonisolated static var sinceAppBegan: Int64 { Int64(Date().timeIntervalSince1970 * 1000) - appBegan }

  /**
   * When the app's process began (0981), in milliseconds since 1970, as the system kept it: before any of the app's
   * code ran, so what loading the app itself took is counted. 0 where the system does not say.
   */
  nonisolated static let appBegan: Int64 = {
    var info = kinfo_proc()
    var size = MemoryLayout<kinfo_proc>.stride
    var mib: [Int32] = [CTL_KERN, KERN_PROC, KERN_PROC_PID, getpid()]
    guard sysctl(&mib, UInt32(mib.count), &info, &size, nil, 0) == 0 else { return 0 }
    let at = info.kp_proc.p_starttime
    return Int64(at.tv_sec) * 1000 + Int64(at.tv_usec) / 1000
  }()

  private func say(_ said: Said) {
    last = said
    onSaid?(said)
  }

  func start() {
    guard worklet == nil else { return }
    startedAt = ProcessInfo.processInfo.systemUptime
    do {
      let files = FileManager.default
      // Your identity, keys and settings: the app's own, never shown in the Files app.
      let app = files.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Kuraa")
      // Workspaces: in Documents, which the Files app shows.
      let documents = files.urls(for: .documentDirectory, in: .userDomainMask)[0]
      try files.createDirectory(at: app, withIntermediateDirectories: true)
      // Under iOS's data protection, readable once the phone has been unlocked after it started, so the host can save
      // and sync while it is locked again: the class files made in each folder from now on take.
      for folder in [app, documents] {
        try files.setAttributes([.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication], ofItemAtPath: folder.path)
      }
      guard let resources = Bundle.main.resourceURL else { throw KuraaError("the app's resources are not there") }
      // The app's signer (0743, step 4): the host asks it over two pipes, as a computer's host asks the desktop app's,
      // and never reads this device's keys itself. Where none can be made the host does not start, as on a computer:
      // the key store gives a host that signs itself neither this device's keys nor the identity's (0743, 0971).
      var fds: [Int32] = [-1, -1]
      guard kuraa_signer_channel(&fds) == 0 else { throw KuraaError("the app's signer could not be started") }
      signerFds = fds
      let worklet = try Worklet()
      let ipc = try IPC(worklet: worklet)
      try worklet.start(resources.appendingPathComponent("host.bundle"), arguments: [
        "KURAA_GIT=libgit2-alone",
        "KURAA_GIT_WORKER=\(resources.appendingPathComponent("git-worker.bundle").path)",
        "KURAA_APP_DIR=\(app.path)",
        "KURAA_WORKSPACES_DIR=\(documents.path)",
        // What the Files app calls Documents ("On My iPhone › Kuraa"): said in place of a path no one can open.
        "KURAA_WORKSPACES_SHOWN=On My \(UIDevice.current.model) › \(Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String ?? "Kuraa")",
        "KURAA_WEB_DIR=\(resources.appendingPathComponent("web").path)",
        // pandoc, Typst and its fonts, which the render page runs (0300): the app's own, as it may download no code.
        "KURAA_PANDOC_WASM=\(resources.appendingPathComponent("render/pandoc/pandoc.wasm").path)",
        "KURAA_TYPST_WASM=\(resources.appendingPathComponent("render/typst").path)",
        "KURAA_TYPST_FONTS=\(resources.appendingPathComponent("render/typst-fonts").path)",
        // This device's name to the others until its person names it, as Kuraa first starts (0332): what iOS tells an
        // app, "iPhone" or "iPad" (the name its person gave it is Apple's to grant, and not asked: 0324); the host's own
        // would be "localhost".
        "KURAA_DEVICE_NAME=\(UIDevice.current.name)",
        // What the app offers its host of the platform (0391): the host takes those its side has, and asks them here.
        "KURAA_PLATFORM=\(PlatformServices.reportJson)",
        // Its release, as the desktop app says its own: shown in Settings, and said to the workspaces' other devices.
        "KURAA_APP_VERSION=\(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")",
        // When the app began (0981): the host says in its log how long after it each step of its start came.
        "KURAA_APP_STARTED=\(Self.appBegan)",
        // And when it asked for its host (1094).
        "KURAA_HOST_ASKED=\(Int64(Date().timeIntervalSince1970 * 1000))",
        // Why it is started again, where it is (1015).
        "KURAA_STARTED_AGAIN=\(startedAgain ?? "")",
        "KURAA_HOST_TOKEN=\(code)",
      ] + (signerFds.isEmpty ? [] : ["KURAA_SIGNER_FDS=\(signerFds[0]),\(signerFds[1])"])
        + CommandLine.arguments.dropFirst().filter { $0.hasPrefix("KURAA_") && $0.contains("=") })
      // (And any NAME=value it was launched with: trying it from a computer, KURAA_BOOTSTRAP or KURAA_HOST_TOKEN, say.)
      self.worklet = worklet
      self.ipc = ipc
      // Measuring (KURAA_BENCH, 0327): the screen kept on, as the phone locking would send the app to the background
      // and the host to sleep halfway.
      if CommandLine.arguments.contains(where: { $0.hasPrefix("KURAA_BENCH=") }) {
        UIApplication.shared.isIdleTimerDisabled = true
      }
      appLog.info("host starting, \(Self.sinceAppBegan) ms after the app began: \(Memory.said, privacy: .public)")
      Task { await listen(ipc) }
      // What the device says of its power and network (0389): the host told at once, then as it changes, and makes
      // its budget from it (what it does on its own, paced).
      tellDevice(DeviceWatch.shared.facts)
      deviceWatching = DeviceWatch.shared.onChange { [weak self] facts in
        MainActor.assumeIsolated { self?.tellDevice(facts) }
      }
      pathWatching = DeviceWatch.shared.onPathChange { [weak self] in
        MainActor.assumeIsolated { self?.networkChanged() }
      }
    } catch {
      closeSigner()
      appLog.error("host could not start: \(String(describing: error), privacy: .public)")
      failed = "\(error)"
      say(.failed("\(error)"))
    }
  }

  /**
   * Memory short (0401): the system's warning to the host, a JSON line on Bare's channel, `{ "memory": "critical" }`
   * (iOS says it once, as it is about to end apps that keep too much).
   */
  /** The network changed under the phone, online all the while (0985): the host told, `{ "network": "changed" }`. */
  private func networkChanged() {
    appLog.info("the network changed: the host told")
    guard let ipc, var line = try? JSONSerialization.data(withJSONObject: ["network": "changed"]) else { return }
    line.append(10)
    Task { try? await ipc.write(line) }
  }

  func memoryShort() {
    guard let ipc, var line = try? JSONSerialization.data(withJSONObject: ["memory": "critical"]) else { return }
    line.append(10)
    Task { try? await ipc.write(line) }
  }

  /** The device's facts to the host (0389, step 3): a JSON line on Bare's channel, `{ "device": facts }`. */
  private func tellDevice(_ facts: [String: Bool]) {
    guard let ipc, var line = try? JSONSerialization.data(withJSONObject: ["device": facts]) else { return }
    line.append(10)
    Task { try? await ipc.write(line) }
  }

  /** What the host says, a JSON object a line, until its channel closes. */
  private func listen(_ ipc: IPC) async {
    var said = Data()
    for await data in ipc {
      said.append(data)
      while let end = said.firstIndex(of: 10) {
        let line = said[said.startIndex..<end]
        said = Data(said[said.index(after: end)...])
        heard(line)
      }
    }
  }

  /** An answer to the host's call (0391), a line of its own. */
  private func answer(_ call: Int, _ ok: Any?, _ error: String?) {
    var said: [String: Any] = ["answer": call]
    if let error { said["error"] = error } else { said["ok"] = ok ?? NSNull() }
    guard let ipc, var line = try? JSONSerialization.data(withJSONObject: said) else { return }
    line.append(10)
    Task { try? await ipc.write(line) }
  }

  private func heard(_ line: Data) {
    guard let told = try? JSONSerialization.jsonObject(with: line) as? [String: Any] else { return }
    if let call = told["call"] as? Int, let service = told["service"] as? String, let method = told["method"] as? String {
      // The host asking the app's platform (0391), from a round in the background too.
      let args = told["args"] as? [Any] ?? []
      // Each answer brought to the main thread here, whatever thread its service gives it on: the system answers some on a
      // queue of its own (the number on the icon, 1114), and taken there as the main actor's it ended the app (0.39.8).
      PlatformServices.hostCall(service, method, args) { [weak self] ok, error in
        DispatchQueue.main.async { MainActor.assumeIsolated { self?.answer(call, ok, error) } }
      }
    } else if let text = told["log"] as? String {
      switch told["level"] as? String {
      case "error": hostLog.error("\(text, privacy: .public)")
      case "warn": hostLog.warning("\(text, privacy: .public)")
      case "debug": hostLog.debug("\(text, privacy: .public)")
      default: hostLog.info("\(text, privacy: .public)")
      }
    } else if told["suspended"] as? Bool == true {
      appLog.info("host saved and suspended: \(Memory.said, privacy: .public)")
      suspends += 1
      #if DEBUG
      // Trying a round by hand (KURAA_TRY_ROUND, a build for trying it): as the system's task would, at once, in the
      // background time the app already has, which it then gives back.
      if CommandLine.arguments.contains("KURAA_TRY_ROUND"), !triedRound {
        triedRound = true
        Task {
          await syncRound()
          endBackground()
        }
        return
      }
      #endif
      endBackground()
    } else if let listens = told["listening"] as? Bool {
      if !listens { appLog.warning("the host could not listen at its address again") }
      listensAgain = listens
    } else if told["round"] as? Bool == true {
      appLog.info("host synced in the background\(told["back"] as? Bool == true ? " (and the app is back)" : ""): \(Memory.said, privacy: .public)")
      rounds += 1
    } else if let label = told["memory"] as? String {
      appLog.info("bench: memory, \(label, privacy: .public): \(Memory.said, privacy: .public)")
      footprints.append("\(label): \(Memory.said)")
    } else if let table = told["bench"] as? String {
      appLog.info("bench: done: \(Memory.said, privacy: .public)\n\(table, privacy: .public)")
      say(.measured(([table, "", "The app's memory:"] + footprints + ["done: \(Memory.said)"]).joined(separator: "\n")))
    } else if let why = told["failed"] as? String {
      failed = why
      say(.failed(why))
    } else if let pages = told["pages"] as? [String] {
      pagePorts = Set(pages.compactMap { URL(string: $0)?.port })
      let people = told["people"] as? [Any] ?? []
      pagePeople = Dictionary(zip(pages, people).compactMap { page, said in
        URL(string: page)?.port.flatMap { port in personOf(said).map { (port, $0) } }
      }, uniquingKeysWith: { first, _ in first })
    } else if let url = told["page"] as? String, let token = told["token"] as? String {
      appLog.info("page served, \(Self.sinceAppBegan) ms after the app began")
      if let page = Self.pageAt(url, token) { say(.opening(page: page)) }
    } else if let url = told["url"] as? String, let token = told["token"] as? String {
      let took = Int((ProcessInfo.processInfo.systemUptime - startedAt) * 1000)
      appLog.info("host serving in \(took) ms, \(Self.sinceAppBegan) ms after the app began: \(Memory.said, privacy: .public)")
      guard let page = Self.pageAt(url, token), let renders = URL(string: "\(url)/render.html#token=\(token)") else { return }
      served = URL(string: url)
      say(.served(page: page, renders: renders))
    }
  }

  /**
   * The host's page, with its access code. Each start's at an address of its own before the #, too: to a web view, an
   * address that differs only after the # is a place in the page it shows, not a page to load, where the plugin does
   * load it (a page that is gone).
   */
  private static func pageAt(_ url: String, _ token: String) -> URL? {
    URL(string: "\(url)/?start=\(Int64(Date().timeIntervalSince1970 * 1000))#token=\(token)")
  }

  /**
   * Going to the background: the host told (Bare's suspend), and given the time it needs to save; but not while the
   * app's player reads with the host's voice (0811), which keeps the app running (the `audio` background mode) and the
   * host with it, until it stops or pauses.
   */
  func toBackground() {
    inBackground = true
    wentAway = Date()
    // The device's models (0812) kept under iOS's limit for the background's CPU: paced, as reading goes on.
    kuraa_onnx_background(1)
    guard !readingHolds else {
      keptForReading = true
      appLog.info("to the background, reading aloud with the host's voice: the host kept running while it reads")
      return
    }
    suspendHost()
  }

  /** The host suspended (Bare's suspend): it saves and lets its devices go, then idles once its time is up. */
  private func suspendHost() {
    guard let worklet, !suspended else { return }
    suspended = true
    background = UIApplication.shared.beginBackgroundTask(withName: "Kuraa saves") { [weak self] in
      appLog.warning("the system ended the background time before the host had saved")
      self?.endBackground()
    }
    appLog.info("to the background: \(Memory.said, privacy: .public)")
    worklet.suspend(linger: Self.lingerMs)
    Self.scheduleSync()
    Self.scheduleLongRound()
  }

  /**
   * The longer round while charging (0400, the system's BGProcessingTask): registered as the plugin is made, before
   * the app has finished launching; run as syncRound is, with minutes in place of seconds; cut short where the
   * system takes its time back (the round's wait ends, and the host idles at its deadline whatever it is doing).
   */
  nonisolated static func registerLongRound() {
    BGTaskScheduler.shared.register(forTaskWithIdentifier: longTask, using: .main) { task in
      let round = Task { @MainActor in
        await KuraaHost.shared.syncRound(ms: longRoundMs)
        scheduleLongRound()
        task.setTaskCompleted(success: !Task.isCancelled)
      }
      task.expirationHandler = { round.cancel() }
    }
  }

  /** Ask the system for a longer round, once the phone is on power and has the network (one asked for replaces the last). */
  nonisolated static func scheduleLongRound() {
    let request = BGProcessingTaskRequest(identifier: longTask)
    request.requiresExternalPower = true
    request.requiresNetworkConnectivity = true
    request.earliestBeginDate = Date(timeIntervalSinceNow: longEvery)
    do {
      try BGTaskScheduler.shared.submit(request)
    } catch {
      appLog.info("no longer round asked for: \(String(describing: error), privacy: .public)")
    }
  }

  /** Ask the system to wake the app to sync, no sooner than syncEvery from now (one asked for replaces the last). */
  static func scheduleSync() {
    let request = BGAppRefreshTaskRequest(identifier: syncTask)
    request.earliestBeginDate = Date(timeIntervalSinceNow: syncEvery)
    do {
      try BGTaskScheduler.shared.submit(request)
    } catch {
      // The Simulator, or Background App Refresh turned off for the app in Settings: no rounds, as asked.
      appLog.info("not woken to sync: \(String(describing: error), privacy: .public)")
    }
  }

  /**
   * A round woken by the system to sync (0327): the host woken (Bare's wakeup) for as long as roundMs, to reach its
   * devices, take their work and give them its own, then save and idle again; done once it says so, or once the system
   * takes back the time it gave (this task cancelled; the host idles at its deadline whatever it is doing). Started by
   * the system with the app (none running yet): the host started, and suspended as going to the background would.
   */
  func syncRound(ms: Int32 = KuraaHost.roundMs) async {
    if ms == Self.roundMs { Self.scheduleSync() }
    let began = ProcessInfo.processInfo.systemUptime
    appLog.info("woken to sync: \(Memory.said, privacy: .public)")
    if worklet == nil {
      start()
      guard await waitFor(seconds: 20, { self.served != nil || self.failed != nil }), served != nil else {
        appLog.error("woken to sync, but the host did not start")
        return
      }
    }
    guard let worklet else { return }
    // In front, or coming to it (the person opened it as the round came; 1153): nothing to wake, its page needs the host.
    guard UIApplication.shared.applicationState == .background else { return }
    // Kept running for a reading aloud (0811): it syncs as it would in front, and is not suspended under the reading.
    guard !(readingHolds && !suspended) else {
      appLog.info("woken to sync while reading aloud: the host is running already")
      return
    }
    if !suspended {
      let was = suspends
      suspended = true
      worklet.suspend(linger: Self.lingerMs)
      guard await waitFor(seconds: 10, { self.suspends > was }) else { return }
    }
    let was = rounds
    worklet.wakeup(deadline: ms)
    let done = await waitFor(seconds: TimeInterval(ms) / 1000 + 3, { self.rounds > was })
    let took = Int((ProcessInfo.processInfo.systemUptime - began) * 1000)
    if done {
      appLog.info("round done in \(took) ms")
    } else {
      appLog.warning("round not done in \(took) ms\(Task.isCancelled ? ": the system took its time back" : "")")
    }
  }

  /** Whether `holds` came to hold within so long, looked at every tenth of a second; no longer once this task is cancelled. */
  private func waitFor(seconds: TimeInterval, _ holds: () -> Bool) async -> Bool {
    let until = ProcessInfo.processInfo.systemUptime + seconds
    while !holds() {
      if Task.isCancelled || ProcessInfo.processInfo.systemUptime >= until { return false }
      try? await Task.sleep(for: .milliseconds(100))
    }
    return true
  }

  /**
   * The app's player reading with the host's voice, or no longer (0811, told by the crate's player.rs). In the
   * background, the host is suspended once the reading stops or pauses, and resumed where it goes on (from the lock
   * screen: the system had left the app running for its audio session, or woken it for the command).
   */
  func readingNeedsHost(_ needed: Bool) {
    guard needed != readingHolds else { return }
    readingHolds = needed
    guard inBackground, let worklet else { return }
    if needed, suspended {
      suspended = false
      keptForReading = true
      endBackground()
      worklet.resume()
      appLog.info("reading aloud with the host's voice, in the background: the host resumed")
    } else if !needed, !suspended {
      appLog.info("reading aloud stopped or paused, in the background: the host suspended")
      suspendHost()
    }
  }

  /**
   * Back: the host resumed (Bare's resume), and started anew if its page no longer answers. Told as the app begins to
   * come to the front and again once it is active (1153): the second finds it resumed, and does nothing.
   */
  func toForeground() {
    inBackground = false
    // How long the app was away (0984), by the clock: the page keeps its connections after a moment away.
    // Never seen to leave (started by the system for a round in the background, its page loaded then): long.
    let away = wentAway.map { max(0, Date().timeIntervalSince($0)) } ?? Self.longAwayS
    wentAway = nil
    kuraa_onnx_background(0)
    // Kept running for a reading (0811): nothing to resume, but its page looked at, which iOS may have ended meanwhile.
    if keptForReading, !suspended {
      keptForReading = false
      onBack?(away)
      return
    }
    keptForReading = false
    guard let worklet, suspended else { return }
    suspended = false
    listensAgain = nil
    endBackground()
    worklet.resume()
    appLog.info("back from the background after \(Int(away)) s: \(Memory.said, privacy: .public)")
    guard let served else { return }
    let was = backs + 1
    backs = was
    let began = ProcessInfo.processInfo.systemUptime
    Task {
      // A host that says nothing is not taken for one that is gone (0984): back from a long time away it reaches its
      // devices again and does what came due meanwhile, on a thread that may answer nothing for seconds. Started
      // again only where it does not come to listen at its address again, or it has said nothing for backWaitS.
      var told = false
      var gone = false
      while true {
        // Away again, or back once more, or started anew meanwhile: not this look's to decide.
        guard backs == was, !inBackground, self.served == served else { return }
        let answer = await Self.answers(served, within: told ? 3 : 1.5)
        guard backs == was, !inBackground, self.served == served else { return }
        let waited = ProcessInfo.processInfo.systemUptime - began
        if answer == .yes {
          // Told already where it was slow: told twice, the page would make its connections anew twice.
          if told {
            appLog.info("the host answered \(Int(waited * 1000)) ms after coming back")
          } else {
            onBack?(away)
          }
          return
        }
        if answer == .nobody {
          // It listens again as it comes back, a moment from now (1083): gone only where it said it could not, or has
          // said nothing for listenWaitS.
          if listensAgain != false, waited < Self.listenWaitS {
            try? await Task.sleep(for: .milliseconds(30))
            continue
          }
          appLog.warning("nothing listens at the host's address: starting it again")
          gone = true
          break
        }
        if waited >= Self.backWaitS {
          appLog.warning("the host has not answered for \(Int(waited)) s since coming back: starting it again")
          break
        }
        // The page looked at meanwhile: it is there to read, and its connections wait at the host's door.
        if !told {
          told = true
          appLog.info("the host is slow to answer on coming back: waiting for it")
          onBack?(away)
        }
        try? await Task.sleep(for: .milliseconds(300))
      }
      await restart(gone: gone, looked: ProcessInfo.processInfo.systemUptime - began)
    }
  }

  private func endBackground() {
    guard background != .invalid else { return }
    UIApplication.shared.endBackgroundTask(background)
    background = .invalid
  }

  /**
   * The host started again, where it did not come back by itself (toForeground): the page would find no one there. It
   * saved everything going to the background, so nothing is lost.
   */
  private func restart(gone: Bool, looked: TimeInterval) async {
    guard let worklet else { return }
    let began = ProcessInfo.processInfo.systemUptime
    last = nil
    served = nil
    ipc?.close()
    worklet.terminate()
    // Waited for, but not for ever (0984): a thread of its own held in a call that does not end (a fetch whose
    // connection died with the app frozen) kept the app with no host at all until it was quit.
    let ended = Ended()
    let fds = signerFds
    Task {
      await worklet.wait()
      ended.done = true
      // Its ends of the signer's channel, left to it where it was not waited for: closed sooner, their numbers would
      // be the new host's, which the old one would close as it ends.
      if ended.left { for fd in fds { Darwin.close(fd) } }
    }
    let wait = gone ? Self.goneWaitS : Self.endWaitS
    let did = await waitFor(seconds: wait, { ended.done })
    startedAgain = "\(gone ? "nothing listened at its address" : "it did not answer"), seen \(Int(looked * 1000)) ms after coming back; the one before \(did ? "ended" : "had not ended") in \(Int((ProcessInfo.processInfo.systemUptime - began) * 1000)) ms"
    if !did {
      appLog.warning("the host had not ended after \(wait) s: a new one started beside it")
      ended.left = true
      signerFds = []
    }
    self.worklet = nil
    self.ipc = nil
    closeSigner()
    start()
    // To the background while it ended (0984): the new one told, as the one before was.
    if inBackground, self.worklet != nil, !readingHolds {
      suspended = false
      suspendHost()
    }
  }

  /** The host's ends of its channel to the signer closed, once it is gone: the thread answering them ends. */
  private func closeSigner() {
    for fd in signerFds { Darwin.close(fd) }
    signerFds = []
  }

  /** What was found at the host's address: an answer; nobody listening there; or someone who said nothing in the time. */
  private enum Answer { case yes, nobody, silent }

  /** Whether anything answers at the host's address within so long, and where not, whether anything listens there. */
  private static func answers(_ url: URL, within seconds: TimeInterval) async -> Answer {
    // Asked of the socket first (1015): what URLSession calls a refused connection depends on the phone's network, and
    // with none (airplane mode) it may say only that the phone is offline, which was taken for a host that is slow.
    if let port = url.port, await refused(UInt16(port)) { return .nobody }
    var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: seconds)
    request.httpMethod = "HEAD"
    do {
      _ = try await URLSession.shared.data(for: request)
      return .yes
    } catch let error as URLError where error.code == .cannotConnectToHost {
      // Refused: the socket the host listened on is gone (TN2277). A connection lost is not that: one kept open from
      // the last asking, closed by the host meanwhile, is lost as it is written to, and the next asking makes another.
      return .nobody
    } catch {
      return .silent
    }
  }
}

/** Whether a connection to a port of this device's own is refused, as where nothing listens there: known at once. */
private func refused(_ port: UInt16) async -> Bool {
  let fd = socket(AF_INET, SOCK_STREAM, 0)
  guard fd >= 0 else { return false }
  defer { close(fd) }
  // Never waited on for long: a host whose queue of connections is full answers nothing, and is not refusing.
  guard fcntl(fd, F_SETFL, O_NONBLOCK) == 0 else { return false }
  var at = sockaddr_in()
  at.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
  at.sin_family = sa_family_t(AF_INET)
  at.sin_port = port.bigEndian
  at.sin_addr.s_addr = inet_addr("127.0.0.1")
  let size = socklen_t(MemoryLayout<sockaddr_in>.size)
  let begun = withUnsafePointer(to: &at) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { connect(fd, $0, size) } }
  if begun == 0 { return false }
  guard errno == EINPROGRESS else { return errno == ECONNREFUSED }
  var waiting = pollfd(fd: fd, events: Int16(POLLOUT), revents: 0)
  guard poll(&waiting, 1, 200) > 0 else { return false }
  var error: Int32 = 0
  var length = socklen_t(MemoryLayout<Int32>.size)
  guard getsockopt(fd, SOL_SOCKET, SO_ERROR, &error, &length) == 0 else { return false }
  return error == ECONNREFUSED
}

/** Whether a host's worklet has ended, said from the task that waits for it. */
@MainActor
private final class Ended {
  var done = false
  /** Not waited for any longer: what it held is closed once it has ended. */
  var left = false
}

/** The app's memory as iOS counts it (its footprint, what the system ends apps for), and how much more it may take. */
enum Memory {
  static var said: String {
    var info = task_vm_info_data_t()
    var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<integer_t>.size)
    let status = withUnsafeMutablePointer(to: &info) {
      $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
        task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count)
      }
    }
    let mb = { (bytes: UInt64) in "\(bytes / 1_048_576) MB" }
    let footprint = status == KERN_SUCCESS ? mb(info.phys_footprint) : "?"
    // How much more before iOS ends the app: none said where there is no limit (the Simulator).
    let left = os_proc_available_memory()
    return left > 0 ? "footprint \(footprint), \(mb(UInt64(left))) more allowed" : "footprint \(footprint)"
  }
}

struct KuraaError: Error, CustomStringConvertible {
  let description: String
  init(_ description: String) { self.description = description }
}
