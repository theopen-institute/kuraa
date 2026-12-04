// Kuraa on iOS (0221's step 8, 0275, 0291): the host in a Bare worklet (bare-kit), as the desktop app runs it in Node;
// its page in a web view, as a computer's browser shows it. The host says on Bare's channel to it, a JSON object a line
// (packages/host-bare/src/phone.ts): where its page is and its access code, or why it could not start; each line of
// its log; that it has saved and let its devices go, once the app is going to the background. Beside the page, hidden,
// its render page (render.html, 0300), where the host has pandoc and Typst run: the host's V8 runs no WebAssembly.
import BareKit
import OSLog
import SwiftUI
import WebKit

/** What the app says (Console.app, Xcode, `log stream --predicate 'subsystem == "org.kuraa.ios"'`). */
let appLog = Logger(subsystem: "org.kuraa.ios", category: "app")
/** What the host says: its own log lines and every library's console. */
let hostLog = Logger(subsystem: "org.kuraa.ios", category: "host")

@main
struct KuraaApp: App {
  @StateObject private var host = KuraaHost()
  @Environment(\.scenePhase) private var phase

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
      .onReceive(NotificationCenter.default.publisher(for: UIApplication.didReceiveMemoryWarningNotification)) { _ in
        appLog.warning("memory warning: \(Memory.said, privacy: .public)")
      }
    }
    .onChange(of: phase) { _, now in
      switch now {
      case .background: host.toBackground()
      case .active: host.toForeground()
      default: break
      }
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
  @Published var page: URL?
  /** The render page (0300), at the same host, with its access code after the #. */
  @Published var renderPage: URL?
  @Published var failed: String?
  private var worklet: Worklet?
  private var ipc: IPC?
  /** Where the host serves its page, once it says (asked again on coming back). */
  private var served: URL?
  private var suspended = false
  private var background: UIBackgroundTaskIdentifier = .invalid
  /** When this start began, for how long the host took to serve (ProcessInfo's uptime, in seconds). */
  private var startedAt: TimeInterval = 0

  /** How long the worklet may run once suspended before it idles: what is left of the system's ~30 s, and a margin. */
  private static let lingerMs: Int32 = 25_000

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
        // This device's name to the others, as iOS tells an app: the name its person gave it ("Ada's iPhone") where Apple
        // has granted the app the entitlement for it (0324), else "iPhone" or "iPad"; the host's own would be
        // "localhost". Renamed in the app as anywhere.
        "KURAA_DEVICE_NAME=\(UIDevice.current.name)",
      ] + CommandLine.arguments.dropFirst().filter { $0.hasPrefix("KURAA_") && $0.contains("=") })
      // (And any NAME=value it was launched with: trying it from a computer, KURAA_BOOTSTRAP or KURAA_HOST_TOKEN, say.)
      self.worklet = worklet
      self.ipc = ipc
      appLog.info("host starting: \(Memory.said, privacy: .public)")
      Task { await listen(ipc) }
    } catch {
      appLog.error("host could not start: \(String(describing: error), privacy: .public)")
      failed = "\(error)"
    }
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

  private func heard(_ line: Data) {
    guard let told = try? JSONSerialization.jsonObject(with: line) as? [String: Any] else { return }
    if let text = told["log"] as? String {
      switch told["level"] as? String {
      case "error": hostLog.error("\(text, privacy: .public)")
      case "warn": hostLog.warning("\(text, privacy: .public)")
      case "debug": hostLog.debug("\(text, privacy: .public)")
      default: hostLog.info("\(text, privacy: .public)")
      }
    } else if told["suspended"] as? Bool == true {
      appLog.info("host saved and suspended: \(Memory.said, privacy: .public)")
      endBackground()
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
 * The page, as a browser shows it. What it saves (an export, a compiled book, the files a render was made from) is a
 * download, which a web view drops unless asked: kept, then offered in the share sheet (Save to Files, AirDrop, Mail…),
 * as an iPhone has no Downloads folder of a browser's.
 */
struct Page: UIViewRepresentable {
  let url: URL

  func makeCoordinator() -> Downloads { Downloads() }

  func makeUIView(context: Context) -> WKWebView {
    let view = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
    view.navigationDelegate = context.coordinator
    view.allowsBackForwardNavigationGestures = false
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

/** The page's downloads: each kept in a folder of the app's own, then offered in the share sheet. */
final class Downloads: NSObject, WKNavigationDelegate, WKDownloadDelegate {
  /** Where each download is kept until it is shared: a folder of its own, so two of one name never meet. */
  private var kept: [ObjectIdentifier: URL] = [:]
  private weak var view: WKWebView?

  func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, preferences: WKWebpagePreferences, decisionHandler: @escaping (WKNavigationActionPolicy, WKWebpagePreferences) -> Void) {
    decisionHandler(action.shouldPerformDownload ? .download : .allow, preferences)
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
    guard let view, var top = view.window?.rootViewController else { return }
    while let shown = top.presentedViewController { top = shown }
    let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
    sheet.completionWithItemsHandler = { _, _, _, _ in
      try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
    }
    // On an iPad, from the middle of the page.
    sheet.popoverPresentationController?.sourceView = view
    sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 0, height: 0)
    sheet.popoverPresentationController?.permittedArrowDirections = []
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
