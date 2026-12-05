// Kuraa on iOS (0221's step 8, 0275, 0291): the host in a Bare worklet (bare-kit), as the desktop app runs it in Node;
// its page in a web view, as a computer's browser shows it. The host says on Bare's channel to it, a JSON object a line
// (packages/host-bare/src/phone.ts): where its page is and its access code, or why it could not start; each line of
// its log; that it has saved and let its devices go, once the app is going to the background. Beside the page, hidden,
// its render page (render.html, 0300), where the host has pandoc and Typst run: the host's V8 runs no WebAssembly.
// Now and then, while it is in the background, the system wakes it for a while to sync (0327), and for longer while
// it is charging (0400).
import BackgroundTasks
import BareKit
import CoreSpotlight
import OSLog
import SwiftUI
import WebKit

/** What the app says (Console.app, Xcode, `log stream --predicate 'subsystem == "org.kuraa.ios"'`). */
let appLog = Logger(subsystem: "org.kuraa.ios", category: "app")
/** What the host says: its own log lines and every library's console. */
let hostLog = Logger(subsystem: "org.kuraa.ios", category: "host")

@main
struct KuraaApp: App {
  /** The one host, which the system's wake-ups to sync reach too (they come with no view to hold it). */
  @ObservedObject private var host = KuraaHost.shared
  @Environment(\.scenePhase) private var phase
  /** The system's word of push (0400): its push token, and a background push that wakes the app to sync. */
  @UIApplicationDelegateAdaptor(PushDelegate.self) private var pushDelegate

  init() {
    // Told of a notification's click, one that starts the app too (0391): the centre's delegate set before it is told.
    SystemNotifications.shared.listen()
    // The longer round while charging (0400): registered before the app has finished launching, as the system asks.
    KuraaHost.registerLongRound()
  }

  var body: some Scene {
    WindowGroup {
      Group {
        if let page = host.page {
          ZStack {
            // The render page first, under the page: never seen, never touched (a point's size, as WebKit runs a page
            // it does not lay out less readily).
            if let renders = host.renderPage {
              RenderPage(url: renders).id(renders).frame(width: 1, height: 1).opacity(0).allowsHitTesting(false).accessibilityHidden(true)
            }
            // A page of its own for each start of the host (a new address and code), drawn to the screen's edges,
            // under the status bar and the home indicator: the page keeps clear of the notch and the corners itself
            // (viewport-fit=cover and the safe area's insets, 0314). The keyboard's area is not ignored: the page is made
            // smaller above it, as the page does for itself in a browser.
            Page(url: page).id(page).ignoresSafeArea(.container, edges: .all)
          }
        } else if let measured = host.measured {
          // The host measured (KURAA_BENCH, 0327), in place of the page.
          ScrollView { Text(measured).font(.footnote.monospaced()).textSelection(.enabled).padding() }
        } else if let failed = host.failed {
          VStack(spacing: 12) {
            Text("Kuraa could not start").font(.headline)
            Text(failed).font(.footnote).foregroundStyle(.secondary).textSelection(.enabled)
          }
          .padding()
        } else {
          ProgressView("Starting Kuraa…")
        }
      }
      .task { host.start() }
      // A link to Kuraa from another app (0391, step 2): kept for the page, which does what it says.
      .onOpenURL { url in Links.shared.arrived(url) }
      // A document chosen in the system's search (0391, step 3): its link followed.
      .onContinueUserActivity(CSSearchableItemActionType) { SystemSearch.opened($0) }
      .onReceive(NotificationCenter.default.publisher(for: UIApplication.didReceiveMemoryWarningNotification)) { _ in
        appLog.warning("memory warning: \(Memory.said, privacy: .public)")
        // Told to the host (0401), which lets go of what it can make again: iOS ends an app that keeps too much.
        host.memoryShort()
      }
    }
    .onChange(of: phase) { _, now in
      switch now {
      case .background: host.toBackground()
      case .active: host.toForeground()
      default: break
      }
    }
    // Woken by the system to sync (0327): the round done, or the time the system gave over (the task cancelled).
    .backgroundTask(.appRefresh(KuraaHost.syncTask)) {
      await KuraaHost.shared.syncRound()
    }
  }
}

/**
 * The host: started in a worklet of its own, with its folders and what it carries; its page, once it says it. Going to
 * the background, it saves and lets its devices go while the system gives the app time (a background task), then
 * idles; back, it reaches them again, and is started anew if the system took its loopback server meanwhile.
 */
@MainActor
final class KuraaHost: ObservableObject {
  static let shared = KuraaHost()
  /** The system's task that wakes the app to sync (0327), as the Info.plist permits it (apps/ios/build.mjs). */
  nonisolated static let syncTask = "org.kuraa.ios.sync"
  /** The system's task for a longer round while the phone is charging (0400): a first copy, a long fetch. */
  nonisolated static let longTask = "org.kuraa.ios.sync-long"
  @Published var page: URL?
  /** The render page (0300), at the same host, with its access code after the #. */
  @Published var renderPage: URL?
  @Published var failed: String?
  /** What the host measured, when launched to measure it (KURAA_BENCH, 0327). */
  @Published var measured: String?
  /** The app's footprint at each of the bench's steps, as the host said them. */
  private var footprints: [String] = []
  private var worklet: Worklet?
  private var ipc: IPC?
  /** The device's facts told the host as they change (0389, step 3), while this is kept. */
  private var deviceWatching: DeviceWatch.Token?
  /** Where the host serves its page, once it says (asked again on coming back). */
  private var served: URL?
  private var suspended = false
  private var background: UIBackgroundTaskIdentifier = .invalid
  /** When this start began, for how long the host took to serve (ProcessInfo's uptime, in seconds). */
  private var startedAt: TimeInterval = 0

  /** How long the worklet may run once suspended before it idles: what is left of the system's ~30 s, and a margin. */
  private static let lingerMs: Int32 = 25_000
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
      let worklet = try Worklet()
      let ipc = try IPC(worklet: worklet)
      try worklet.start(resources.appendingPathComponent("host.bundle"), arguments: [
        "KURAA_GIT=libgit2-alone",
        "KURAA_GIT_WORKER=\(resources.appendingPathComponent("git-worker.bundle").path)",
        "KURAA_APP_DIR=\(app.path)",
        "KURAA_WORKSPACES_DIR=\(documents.path)",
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
      ] + CommandLine.arguments.dropFirst().filter { $0.hasPrefix("KURAA_") && $0.contains("=") })
      // (And any NAME=value it was launched with: trying it from a computer, KURAA_BOOTSTRAP or KURAA_HOST_TOKEN, say.)
      self.worklet = worklet
      self.ipc = ipc
      // Measuring (KURAA_BENCH, 0327): the screen kept on, as the phone locking would send the app to the background
      // and the host to sleep halfway.
      if CommandLine.arguments.contains(where: { $0.hasPrefix("KURAA_BENCH=") }) {
        UIApplication.shared.isIdleTimerDisabled = true
      }
      appLog.info("host starting: \(Memory.said, privacy: .public)")
      Task { await listen(ipc) }
      // What the device says of its power and network (0389): the host told at once, then as it changes, and makes
      // its budget from it (what it does on its own, paced).
      tellDevice(DeviceWatch.shared.facts)
      deviceWatching = DeviceWatch.shared.onChange { [weak self] facts in
        MainActor.assumeIsolated { self?.tellDevice(facts) }
      }
    } catch {
      appLog.error("host could not start: \(String(describing: error), privacy: .public)")
      failed = "\(error)"
    }
  }

  /**
   * Memory short (0401): the system's warning to the host, a JSON line on Bare's channel, `{ "memory": "critical" }`
   * (iOS says it once, as it is about to end apps that keep too much).
   */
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
      PlatformServices.hostCall(service, method, args) { [weak self] ok, error in
        MainActor.assumeIsolated { self?.answer(call, ok, error) }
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
    } else if told["round"] as? Bool == true {
      appLog.info("host synced in the background\(told["back"] as? Bool == true ? " (and the app is back)" : ""): \(Memory.said, privacy: .public)")
      rounds += 1
    } else if let label = told["memory"] as? String {
      appLog.info("bench: memory, \(label, privacy: .public): \(Memory.said, privacy: .public)")
      footprints.append("\(label): \(Memory.said)")
    } else if let table = told["bench"] as? String {
      appLog.info("bench: done: \(Memory.said, privacy: .public)\n\(table, privacy: .public)")
      measured = ([table, "", "The app's memory:"] + footprints + ["done: \(Memory.said)"]).joined(separator: "\n")
    } else if let why = told["failed"] as? String {
      failed = why
    } else if let url = told["url"] as? String, let token = told["token"] as? String {
      let took = Int((ProcessInfo.processInfo.systemUptime - startedAt) * 1000)
      appLog.info("host serving in \(took) ms: \(Memory.said, privacy: .public)")
      served = URL(string: url)
      page = URL(string: "\(url)/?token=\(token)")
      renderPage = URL(string: "\(url)/render.html#token=\(token)")
    }
  }

  /** Going to the background: the host told (Bare's suspend), and given the time it needs to save. */
  func toBackground() {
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
   * The longer round while charging (0400, the system's BGProcessingTask, which SwiftUI's `backgroundTask` does not
   * offer): registered as the app starts; run as syncRound is, with minutes in place of seconds; cut short where the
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
    // In front (the person opened it as the round came): nothing to wake.
    guard UIApplication.shared.applicationState != .active else { return }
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

  /** Back: the host resumed (Bare's resume), and started anew if its page no longer answers. */
  func toForeground() {
    guard let worklet, suspended else { return }
    suspended = false
    endBackground()
    worklet.resume()
    appLog.info("back from the background: \(Memory.said, privacy: .public)")
    guard let served else { return }
    Task {
      if await Self.answers(served) { return }
      appLog.warning("the host's page no longer answers: starting it again")
      await restart()
    }
  }

  private func endBackground() {
    guard background != .invalid else { return }
    UIApplication.shared.endBackgroundTask(background)
    background = .invalid
  }

  /**
   * The host started again: iOS may take an app's listening socket while it is suspended (Apple's TN2277), and the
   * page would find no one there. It saved everything going to the background, so nothing is lost.
   */
  private func restart() async {
    guard let worklet else { return }
    page = nil
    renderPage = nil
    served = nil
    ipc?.close()
    worklet.terminate()
    await worklet.wait()
    self.worklet = nil
    self.ipc = nil
    start()
  }

  /** Whether anything answers at the host's address, soon. */
  private static func answers(_ url: URL) async -> Bool {
    var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 3)
    request.httpMethod = "HEAD"
    return (try? await URLSession.shared.data(for: request)) != nil
  }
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

/**
 * The page, as a browser shows it, with what the app offers of the platform's services (0369: `window.kuraaPlatform`,
 * Platform.swift). What it saves (an export, a compiled book, the files a render was made from) is a download, which a
 * web view drops unless asked: kept, then offered in the share sheet (Save to Files, AirDrop, Mail…), as an iPhone has
 * no Downloads folder of a browser's. A link elsewhere opens in its own app (Safari, Mail), as a computer's browser
 * opens it in a tab of its own: the page is never left.
 */
struct Page: UIViewRepresentable {
  let url: URL

  func makeCoordinator() -> PageDelegate { PageDelegate(page: url) }

  func makeUIView(context: Context) -> WKWebView {
    let configuration = WKWebViewConfiguration()
    configuration.userContentController.addUserScript(PlatformServices.script)
    let services = PlatformServices(page: url)
    configuration.userContentController.addScriptMessageHandler(services, contentWorld: .page, name: PlatformServices.handler)
    let view = WKWebView(frame: .zero, configuration: configuration)
    services.view = view
    view.navigationDelegate = context.coordinator
    view.uiDelegate = context.coordinator
    view.allowsBackForwardNavigationGestures = false
    // A long press on a link is the page's (0342: its menu, or a word selected in the text), not Safari's preview of
    // where the link goes, which opened over it, in competition.
    view.allowsLinkPreview = false
    // The safe area is the page's to keep clear of (env(safe-area-inset-*), 0314): no insets of the scroll view's own
    // besides, which would let the whole page scroll under the status bar.
    view.scrollView.contentInsetAdjustmentBehavior = .never
    // The page's formatting bar on the keyboard's top (0315), not the system's (‹ › Done) between them.
    view.withoutInputAccessory()
    // Safari's Web Inspector, on a Mac the phone is connected to: in a build for trying it, not one for the store.
    #if DEBUG
    view.isInspectable = true
    #endif
    view.load(URLRequest(url: url))
    return view
  }

  func updateUIView(_ view: WKWebView, context: Context) {}
}

extension WKWebView {
  /**
   * No bar of the system's above the keyboard (‹ › Done, for moving between a form's fields): the page has its own
   * (0315). The view the web view types into (its content view) made one of a subclass that has none, as Capacitor's
   * keyboard plugin does: public calls of the Objective-C runtime, no private API called.
   */
  func withoutInputAccessory() {
    guard let content = scrollView.subviews.first(where: { NSStringFromClass(type(of: $0)).hasPrefix("WKContent") }) else {
      appLog.warning("no content view in the web view: the system's bar above the keyboard stays")
      return
    }
    let base: AnyClass = type(of: content)
    let name = "\(NSStringFromClass(base))_KuraaNoAccessory"
    var without: AnyClass? = NSClassFromString(name)
    if without == nil, let made = objc_allocateClassPair(base, name, 0) {
      let none: @convention(block) (AnyObject) -> AnyObject? = { _ in nil }
      class_addMethod(made, #selector(getter: UIResponder.inputAccessoryView), imp_implementationWithBlock(none), "@@:")
      objc_registerClassPair(made)
      without = made
    }
    if let without { object_setClass(content, without) }
  }
}

/**
 * Where the page goes: its downloads, each kept in a folder of the app's own, then offered in the share sheet; and its
 * links elsewhere, each opened in its own app, never in place of the page.
 */
final class PageDelegate: NSObject, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
  /** Where each download is kept until it is shared: a folder of its own, so two of one name never meet. */
  private var kept: [ObjectIdentifier: URL] = [:]
  private weak var view: WKWebView?
  /** The page: its address's scheme, host and port are its own; any other is elsewhere. */
  private let page: URL

  init(page: URL) {
    self.page = page
  }

  /** Whether an address is the page's own host's. */
  private func own(_ url: URL) -> Bool {
    url.scheme == page.scheme && url.host == page.host && url.port == page.port
  }

  /** An address elsewhere, opened in its own app; whether it was one. */
  private func openedElsewhere(_ url: URL?) -> Bool {
    guard let url, let scheme = url.scheme?.lowercased(), Sharing.elsewhere.contains(scheme), !own(url) else { return false }
    appLog.info("a link opened in its own app: \(scheme, privacy: .public)")
    UIApplication.shared.open(url)
    return true
  }

  func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, preferences: WKWebpagePreferences, decisionHandler: @escaping (WKNavigationActionPolicy, WKWebpagePreferences) -> Void) {
    if action.shouldPerformDownload { return decisionHandler(.download, preferences) }
    // A link elsewhere in the page's own frame would take the page away, with no way back: opened in its app.
    if action.targetFrame?.isMainFrame ?? true, openedElsewhere(action.request.url) { return decisionHandler(.cancel, preferences) }
    decisionHandler(.allow, preferences)
  }

  /**
   * A new window asked for (`window.open`, a link with `target="_blank"`): the page opens every link elsewhere so, and a
   * web view has no windows: elsewhere, in its own app; the page's own, in the page.
   */
  func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
    if !openedElsewhere(action.request.url), let url = action.request.url, own(url) { webView.load(URLRequest(url: url)) }
    return nil
  }

  func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
    let attachment = ((response.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition") ?? "").lowercased().hasPrefix("attachment")
    decisionHandler(attachment || !response.canShowMIMEType ? .download : .allow)
  }

  func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
    view = webView
    download.delegate = self
  }

  func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
    view = webView
    download.delegate = self
  }

  func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent("Downloads").appendingPathComponent(UUID().uuidString)
    do {
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    } catch {
      appLog.error("a download could not be kept: \(String(describing: error), privacy: .public)")
      return completionHandler(nil)
    }
    // Its own name, never a path.
    let name = (suggestedFilename as NSString).lastPathComponent
    let file = folder.appendingPathComponent(name.isEmpty ? "Download" : name)
    kept[ObjectIdentifier(download)] = file
    completionHandler(file)
  }

  func downloadDidFinish(_ download: WKDownload) {
    guard let file = kept.removeValue(forKey: ObjectIdentifier(download)) else { return }
    appLog.info("downloaded \(file.lastPathComponent, privacy: .public): offered to share")
    share(file)
  }

  func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
    kept.removeValue(forKey: ObjectIdentifier(download))
    appLog.error("a download failed: \(String(describing: error), privacy: .public)")
  }

  /** The share sheet, over whatever is shown, its file deleted once it is closed (shared, saved or not). */
  private func share(_ file: URL) {
    guard let view, let top = Sharing.top(of: view) else { return }
    let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
    sheet.completionWithItemsHandler = { _, _, _, _ in
      try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
    }
    Sharing.from(view, sheet.popoverPresentationController)
    top.present(sheet, animated: true)
  }
}

/**
 * The render page (0300): loaded as the page is, kept running while the app is in front though it is never seen, and
 * loaded again if iOS ends its web content process (for memory, as it may while it is not seen).
 */
struct RenderPage: UIViewRepresentable {
  let url: URL

  func makeCoordinator() -> Coordinator { Coordinator() }

  func makeUIView(context: Context) -> WKWebView {
    let configuration = WKWebViewConfiguration()
    // Not throttled for being out of sight: it is where renders run.
    configuration.preferences.inactiveSchedulingPolicy = .none
    let view = WKWebView(frame: .zero, configuration: configuration)
    view.navigationDelegate = context.coordinator
    #if DEBUG
    view.isInspectable = true
    #endif
    view.load(URLRequest(url: url))
    return view
  }

  func updateUIView(_ view: WKWebView, context: Context) {}

  final class Coordinator: NSObject, WKNavigationDelegate {
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
      appLog.warning("the render page's process ended: loading it again (\(Memory.said, privacy: .public))")
      webView.reload()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
      appLog.info("render page loaded")
    }
  }
}
