// The iOS app's plugin (0399): what the Swift app's KuraaApp, Page, PageDelegate and RenderPage did, in the Tauri app
// the kuraa crate's iOS entry makes (apps/tauri/src-tauri/src/mobile.rs).
//
//   - made in Tauri's Builder::build, before the thread is handed to UIApplicationMain: the system's wake-ups to sync
//     registered, the short and the longer (BGTaskScheduler asks before the app has finished launching), pushes'
//     methods put in the app's delegate (0400, Push), notifications' delegate set (a click that starts the app is
//     told only to a delegate set by then), going to the background and back heard;
//   - given Tauri's web view (load(webview:)): set as Page was, the host started, its page loaded in it once it serves,
//     and its render page beside it;
//   - what the app offers the page (Platform.swift) asked through the crate's commands (mobile.rs), which call
//     `platform` here, and `report` as the window is made; what the app tells the page, by PlatformTeller;
//   - downloads and links elsewhere are the crate's (Tauri's on_download, on_navigation), which call shareFile and
//     openUrl here; new windows are this plugin's (NewWindows), as wry answers them on macOS alone;
//   - links to Kuraa and Spotlight's results, which tao passes on only in part (Arrivals), and Shortcuts' actions
//     (the app's Intents.swift), kept for the page by Links.
import BackgroundTasks
import CoreSpotlight
import SwiftRs
import Tauri
import UIKit
import WebKit

class PathArgs: Decodable { let path: String }
class UrlArgs: Decodable { let url: String }
class NeededArgs: Decodable { let needed: Bool }

class KuraaPlugin: Plugin {
  private weak var view: WKWebView?
  /** The render page (0300), a web view of the plugin's own under Tauri's. */
  private var renders: WKWebView?
  private let rendersDelegate = RenderPageDelegate()
  /** The render page to load once the app's own page has (0981), and what watches for that. */
  private var rendersDue: URL?
  private var rendersWaiting: NSKeyValueObservation?
  /** How long the render page waits for the app's own page to load, at most, in seconds. */
  private static let rendersWaitS: TimeInterval = 5
  /** The host's page, as it last said (each start of the host a new address): the one page answered. */
  private var page: URL?
  /** The page loaded before its host was ready (1094), which has not said yet that it is. */
  private var opening = false
  /** The screen as it was left, over the page until its own first screen is there (1094). */
  private var lastScreen: LastScreen?
  /** What the app tells the page (the device's facts as they change, a notification clicked, links waiting). */
  private var teller: PlatformTeller?
  private var observers: [NSObjectProtocol] = []
  /** Kept: a web view holds its UI delegate weakly. */
  private var newWindows: NewWindows?

  override init() {
    super.init()
    // Now, before UIApplicationMain: any later, and BGTaskScheduler raises an exception, which ends the app.
    let registered = BGTaskScheduler.shared.register(forTaskWithIdentifier: KuraaHost.syncTask, using: nil) { task in
      // Woken by the system to sync (0327): the round done, or the time the system gave over (the task cancelled).
      let round = Task { @MainActor in
        await KuraaHost.shared.syncRound()
        task.setTaskCompleted(success: !Task.isCancelled)
      }
      task.expirationHandler = { round.cancel() }
    }
    if !registered { appLog.error("the system's wake-ups to sync could not be registered") }
    // The longer round while charging (0400), registered now too; and pushes that wake the app, in a build given a
    // wake relay (0400): their methods put in the app's delegate before UIKit has it.
    KuraaHost.registerLongRound()
    Push.listen()
    // Told of a notification's click, one that starts the app too (0391).
    SystemNotifications.shared.listen()
    Arrivals.listen()
    let centre = NotificationCenter.default
    observers.append(centre.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
      MainActor.assumeIsolated {
        KuraaHost.shared.toBackground()
        // The host told first, which has the least time.
        self?.keepScreen()
      }
    })
    observers.append(centre.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
      MainActor.assumeIsolated {
        // Still over the page, it is kept until it goes: left again before then, it is the next start's too.
        if self?.lastScreen?.over != true { LastScreen.forget() }
        KuraaHost.shared.toForeground()
      }
    })
    observers.append(centre.addObserver(forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: .main) { _ in
      appLog.warning("memory warning: \(Memory.said, privacy: .public)")
      // Told to the host (0401), which lets go of what it can make again: iOS ends an app that keeps too much.
      MainActor.assumeIsolated { KuraaHost.shared.memoryShort() }
    })
    // The host started now (0981), as the app begins, so that it reads its code and opens its workspaces while
    // UIKit and the web view start, in place of after them (load(webview:) started it, and still does where this did
    // not). What it says before the web view is there is kept for it (KuraaHost.onSaid). Not when launched to measure
    // (KURAA_BENCH), which asks the running app to keep the screen on.
    if Thread.isMainThread, !CommandLine.arguments.contains(where: { $0.hasPrefix("KURAA_BENCH=") }) {
      MainActor.assumeIsolated { KuraaHost.shared.start() }
    }
  }

  /** Tauri's web view for the app's window: set as the Swift app's Page was, and the host started. */
  @objc override func load(webview: WKWebView) {
    view = webview
    appLog.info("web view made, \(KuraaHost.sinceAppBegan) ms after the app began")
    // The launch screen's colour under it until its first page is drawn (0981), in place of a web view's white.
    if let colour = UIColor(named: "LaunchBackground") {
      webview.isOpaque = false
      webview.backgroundColor = colour
      webview.scrollView.backgroundColor = colour
    }
    MainActor.assumeIsolated {
      lastScreen = LastScreen.show(over: webview)
      // Said once it is on the screen: the main thread free again, the app's launch behind it.
      if lastScreen != nil { DispatchQueue.main.async { MainActor.assumeIsolated { KuraaHost.shared.tellStart("the last screen shown") } } }
    }
    webview.allowsBackForwardNavigationGestures = false
    // A long press on a link is the page's (0342: its menu, or a word selected in the text), not Safari's preview of
    // where the link goes, which opened over it, in competition.
    webview.allowsLinkPreview = false
    // The safe area is the page's to keep clear of (env(safe-area-inset-*), 0314): no insets of the scroll view's own
    // besides, which would let the whole page scroll under the status bar.
    webview.scrollView.contentInsetAdjustmentBehavior = .never
    // An app's screen is not pinched larger or smaller as a whole, nor zoomed by a double tap or a focused field: the
    // page's scale held at 1, here alone (a browser keeps its zoom, which a reader may need). A web view in an app keeps
    // to the viewport's limits, as Safari does not.
    webview.configuration.userContentController.addUserScript(WKUserScript(
      source: """
        (() => {
          let meta = document.querySelector('meta[name="viewport"]')
          if (!meta) { meta = document.createElement('meta'); meta.name = 'viewport'; document.head.append(meta) }
          meta.content = [meta.content, 'minimum-scale=1, maximum-scale=1, user-scalable=no'].filter(Boolean).join(', ')
        })()
        """,
      injectionTime: .atDocumentEnd, forMainFrameOnly: true))
    // The page's formatting bar on the keyboard's top (0315), not the system's (‹ › Done) between them.
    webview.withoutInputAccessory()
    // Where the keyboard comes to rest, told to the page (0717): WebKit's visual viewport does not always say it, and the
    // formatting bar was left partly under the keyboard.
    observers.append(contentsOf: KeyboardTeller.listen(view: webview))
    // Safari's Web Inspector, on a Mac the phone is connected to: in a build for trying it, not one for the store.
    #if DEBUG
    webview.isInspectable = true
    #endif
    teller = PlatformTeller(view: webview)
    // wry answers a new window (window.open, target="_blank") on macOS alone: on iOS Tauri's on_new_window is never
    // called, and WebKit opens nothing. In front of wry's UI delegate, the rest passed on to it.
    let windows = NewWindows(inner: webview.uiDelegate)
    webview.uiDelegate = windows
    newWindows = windows
    MainActor.assumeIsolated {
      KuraaHost.shared.onSaid = { [weak self] said in self?.heard(said) }
      KuraaHost.shared.onBack = { [weak self] away in self?.lookAtPage(away: away) }
      KuraaHost.shared.start()
    }
  }

  /** The screen kept as the app goes to the background (1094), but not a picture of the last one, still over it. */
  @MainActor private func keepScreen() {
    guard let view, page != nil, lastScreen?.over != true else { return }
    LastScreen.keep(view)
  }

  /** What the host says, shown: its page, or why there is none. */
  private func heard(_ said: KuraaHost.Said) {
    guard let view else { return }
    switch said {
    case .opening(let page):
      // Loaded while its host gets ready (1094), which answers what it asks once it is. A host started again finds the
      // page there: looked at once that host is ready, as below.
      guard self.page == nil else { return }
      self.page = page
      opening = true
      view.load(URLRequest(url: page))
    case .served(_, let renderPage) where opening:
      // The page loading already, or loaded: this is the host it asked.
      opening = false
      if view.isLoading { showRenderPageLater(renderPage, beside: view) } else { showRenderPage(renderPage, beside: view) }
      #if DEBUG
      tryScript(in: view)
      #endif
    case .served(let page, let renderPage):
      // A host started again (iOS takes its socket while the app is away) takes the page it finds (1036: its access code
      // is the app's, the same at each start): looked at, told to make its connections anew, and loaded only where it is
      // gone. Loaded each time, it went from under its person a moment after they were back. Not another person's page
      // (0479), at a port of its own that the new host may not have given their hub.
      let stays = self.page != nil && view.url?.host == page.host && view.url?.port == page.port
      self.page = page
      if stays {
        appLog.info("the host was started again: the page stays")
        lookAtPage(away: Self.anewS)
      } else {
        view.load(URLRequest(url: page))
      }
      showRenderPageLater(renderPage, beside: view)
      #if DEBUG
      tryScript(in: view)
      #endif
    case .failed(let why):
      if opening { self.page = nil }
      opening = false
      MainActor.assumeIsolated { lastScreen?.goAway() }
      view.loadHTMLString(Self.said("Kuraa could not start", why), baseURL: nil)
    case .measured(let measured):
      // The host measured (KURAA_BENCH, 0327), in place of the page.
      MainActor.assumeIsolated { lastScreen?.goAway() }
      view.loadHTMLString(Self.said("Measured", measured), baseURL: nil)
    }
  }

  /**
   * Back in front, the host answering (0717): the page looked at, and loaded again where it is gone. iOS ends a web
   * view's process for memory while the app is away, and Tauri's reload of it, at once, came while the host was paused:
   * it found nothing, and the window stayed blank on coming back. Not while it is loading (what it loads is the page).
   */
  private func lookAtPage(away: TimeInterval) {
    guard let view, let page else { return }
    looks += 1
    awayS = away
    // Loading as the app comes back (0984): what iOS began as it ended the page's process while the app was away, with
    // the host frozen. It may never end, or end with nothing, and nothing looked at it again: the window stayed as it
    // was until the app was quit. Waited for a while, then looked at as any page is; loaded anew where it goes on.
    guard !view.isLoading else {
      let look = looks
      let since = ProcessInfo.processInfo.systemUptime
      appLog.info("the page is loading on coming back: looked at once it has")
      lookOnceLoaded(view, page: page, look: look, since: since)
      return
    }
    lookAtLoadedPage()
  }

  /** What the page is told it was away for, its host another one: long, so none of its connections is believed (1036). */
  private static let anewS: TimeInterval = 3600
  /** How long the app was away, as the host last said on coming back. */
  private var awayS: TimeInterval = 0
  /** How many times the page was looked at on coming back: a look that waits is given up at the next. */
  private var looks = 0
  /** How long a page loading as the app comes back is waited for before it is loaded anew (0984). */
  private static let loadingWaitS: TimeInterval = 8

  private func lookOnceLoaded(_ view: WKWebView, page: URL, look: Int, since: TimeInterval) {
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in
      guard let self, self.looks == look, self.view === view, self.page == page else { return }
      if !view.isLoading {
        // Loaded, or failed: a moment for its code to draw, then looked at.
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in
          guard let self, self.looks == look else { return }
          self.lookAtLoadedPage()
        }
      } else if ProcessInfo.processInfo.systemUptime - since >= Self.loadingWaitS {
        appLog.warning("the page was still loading \(Int(Self.loadingWaitS)) s after coming back: loading it again")
        view.stopLoading()
        // Where it was, if the host's (another person's page, 0479), else the app's page.
        view.load(URLRequest(url: view.url.flatMap { $0.host == page.host ? $0 : nil } ?? page))
      } else {
        self.lookOnceLoaded(view, page: page, look: look, since: since)
      }
    }
  }

  /** The page told the app is back, and loaded again where nothing of it is drawn. */
  private func lookAtLoadedPage() {
    guard let view, let page, !view.isLoading else { return }
    // Its connections to the host made anew at once (0943): the host was suspended, and what the page held open to it
    // may have died without a word; the page would otherwise wait out its tries, saying it is offline meanwhile.
    view.evaluateJavaScript("window.dispatchEvent(new CustomEvent('kuraa:back', { detail: { awayMs: \(Int(awayS * 1000)) } }))", completionHandler: nil)
    // Drawn: something to see or press in the app's root (the tester's blank window had not even the sidebar's button).
    // (Not what the page shows before it is drawn, 0982: its "Starting Kuraa…".)
    let drawnScript = "(() => { const r = document.getElementById('root'); return !!r && !r.querySelector('.starting') && (r.innerText.trim().length > 0 || !!r.querySelector('button')) })()"
    view.evaluateJavaScript(drawnScript) { [weak self] drawn, error in
      guard let self, let view = self.view, self.page == page, !view.isLoading else { return }
      if error == nil, drawn as? Bool == true {
        appLog.info("the page is there on coming back")
        return
      }
      let why = error.map { String(describing: $0) } ?? "nothing drawn"
      // Where it was, if the host's (another person's page, 0479, is at a port of its own), else the app's page.
      let at = view.url.flatMap { $0.host == page.host ? $0 : nil } ?? page
      appLog.warning("the page was gone on coming back (\(why, privacy: .public)): loading it again")
      view.load(URLRequest(url: at))
    }
  }

  #if DEBUG
  /**
   * Trying the app from a computer (a build for trying it): `KURAA_TRY_SCRIPT=<an async function's body>` as a launch
   * argument runs it in the page once it has loaded, and says in the log what it returned or threw.
   */
  private func tryScript(in view: WKWebView) {
    let prefix = "KURAA_TRY_SCRIPT="
    guard let script = CommandLine.arguments.first(where: { $0.hasPrefix(prefix) })?.dropFirst(prefix.count) else { return }
    DispatchQueue.main.asyncAfter(deadline: .now() + 5) {
      view.callAsyncJavaScript(String(script), arguments: [:], in: nil, in: .page) { result in
        switch result {
        case .success(let value): appLog.info("tried: \(String(describing: value), privacy: .public)")
        case .failure(let error): appLog.error("tried, and it threw: \(String(describing: error), privacy: .public)")
        }
      }
    }
  }
  #endif

  /** A page of the app's own saying something, in place of Kuraa's. */
  private static func said(_ title: String, _ text: String) -> String {
    let escape = { (s: String) in
      s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;").replacingOccurrences(of: ">", with: "&gt;")
    }
    return """
      <!doctype html><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
      <style>:root { color-scheme: light dark; font: -apple-system-body; } body { padding: max(1rem, env(safe-area-inset-top)) 1rem; }
      pre { font: 12px ui-monospace, monospace; white-space: pre-wrap; user-select: text; -webkit-user-select: text; }</style>
      <h3>\(escape(title))</h3><pre>\(escape(text))</pre>
      """
  }

  /**
   * The render page once the app's own page has loaded (0981), or after a while: a second web view and its process
   * started beside the first took from it as the app started, and nothing renders before there is a page to ask.
   */
  private func showRenderPageLater(_ url: URL, beside view: WKWebView) {
    rendersDue = url
    let show: @MainActor () -> Void = { [weak self, weak view] in
      // Once, and only this start's: a host started again says its render page anew.
      guard let self, let view, self.rendersDue == url else { return }
      self.rendersDue = nil
      self.rendersWaiting = nil
      self.showRenderPage(url, beside: view)
    }
    rendersWaiting = view.observe(\.isLoading, options: [.new]) { _, change in
      if change.newValue == false { DispatchQueue.main.async { MainActor.assumeIsolated(show) } }
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.rendersWaitS) { MainActor.assumeIsolated(show) }
  }

  /**
   * The render page (0300): under Tauri's web view, never seen, never touched (a point's size, as WebKit runs a page it
   * does not lay out less readily), kept running while the app is in front, and loaded again if iOS ends its process.
   */
  private func showRenderPage(_ url: URL, beside view: WKWebView) {
    appLog.info("render page asked for, \(KuraaHost.sinceAppBegan) ms after the app began")
    renders?.removeFromSuperview()
    let configuration = WKWebViewConfiguration()
    // Not throttled for being out of sight: it is where renders run.
    configuration.preferences.inactiveSchedulingPolicy = .none
    let renders = WKWebView(frame: CGRect(x: 0, y: 0, width: 1, height: 1), configuration: configuration)
    renders.alpha = 0
    renders.isUserInteractionEnabled = false
    renders.accessibilityElementsHidden = true
    renders.navigationDelegate = rendersDelegate
    #if DEBUG
    renders.isInspectable = true
    #endif
    if let parent = view.superview {
      parent.insertSubview(renders, belowSubview: view)
    } else {
      view.addSubview(renders)
    }
    renders.load(URLRequest(url: url))
    self.renders = renders
  }

  // --- Commands: the crate's (mobile.rs), its own and the page's passed on ---

  /** What the app gives its page (PlatformServices.reportHere), for the crate to put before the page's scripts. Answered at once: the crate waits. */
  @objc public func report(_ invoke: Invoke) {
    invoke.resolve(["report": PlatformServices.reportHere])
  }

  /**
   * A call of the page's (`{ service, method, args }`), passed on by the crate's command for it, which the capabilities
   * give the host's page alone: answered `{ value }`, if the page showing is still the host's.
   */
  @objc public func platform(_ invoke: Invoke) {
    let call = (try? JSONSerialization.jsonObject(with: Data(invoke.getRawArgs().utf8))) as? [String: Any] ?? [:]
    guard let service = call["service"] as? String, let method = call["method"] as? String else {
      return invoke.reject("Not a call: { service, method, args }.")
    }
    let args = call["args"] as? [Any] ?? []
    DispatchQueue.main.async { [weak self] in
      let view = self?.view
      // The page is always at a port of its own (47213), so its address names it; or the page of someone else signed in
      // (0479, step 6), at their hub's port, as the host said.
      let theirs = MainActor.assumeIsolated { KuraaHost.shared.pagePorts }
      guard let page = self?.page, let shown = view?.url, shown.scheme == page.scheme, shown.host == page.host, shown.port == page.port || shown.port.map({ theirs.contains($0) }) == true else {
        return invoke.reject("Only Kuraa's own page may ask the app.")
      }
      let person = MainActor.assumeIsolated { shown.port.flatMap { KuraaHost.shared.pagePeople[$0] } }
      PlatformServices.pageCall(service, method, args, from: view, person: person) { value, error in
        if let error { return invoke.reject(error) }
        invoke.resolve(["value": value ?? NSNull()])
      }
    }
  }

  /** A download the crate's on_download kept: offered in the share sheet, its folder deleted once it is closed. */
  @objc public func shareFile(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(PathArgs.self)
    let file = URL(fileURLWithPath: args.path)
    DispatchQueue.main.async { [weak self] in
      guard let view = self?.view, let top = Sharing.top(of: view) else {
        try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
        return invoke.reject("Nothing is shown to share from.")
      }
      appLog.info("downloaded \(file.lastPathComponent, privacy: .public): offered to share")
      let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
      sheet.completionWithItemsHandler = { _, _, _, _ in
        try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
      }
      Sharing.from(view, sheet.popoverPresentationController)
      top.present(sheet, animated: true)
      invoke.resolve()
    }
  }

  /** An address elsewhere (the crate's on_navigation), opened in its own app: the page is never left. */
  @objc public func openUrl(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(UrlArgs.self)
    guard let url = URL(string: args.url), let scheme = url.scheme?.lowercased(), Sharing.elsewhere.contains(scheme) else {
      return invoke.reject("Not an address another app opens.")
    }
    DispatchQueue.main.async {
      appLog.info("a link opened in its own app: \(scheme, privacy: .public)")
      UIApplication.shared.open(url)
      invoke.resolve()
    }
  }

  /** Whether the app's player needs the host (0811, the crate's player.rs): reading with a voice it asks the host for. */
  @objc public func hostNeeded(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(NeededArgs.self)
    DispatchQueue.main.async {
      MainActor.assumeIsolated { KuraaHost.shared.readingNeedsHost(args.needed) }
      invoke.resolve()
    }
  }
}

/** The render page's: loaded again if iOS ends its web content process (for memory, as it may while it is not seen). */
final class RenderPageDelegate: NSObject, WKNavigationDelegate {
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    appLog.warning("the render page's process ended: loading it again (\(Memory.said, privacy: .public))")
    webView.reload()
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    appLog.info("render page loaded")
  }
}

/**
 * A new window asked for (`window.open`, a link with `target="_blank"`): the page opens every link elsewhere so, and a
 * web view has no windows: elsewhere, in its own app; the page's own, in the page. Every other message of WKUIDelegate
 * goes on to wry's (media capture, file uploads, alerts).
 */
final class NewWindows: NSObject, WKUIDelegate {
  private weak var inner: WKUIDelegate?

  init(inner: WKUIDelegate?) {
    self.inner = inner
  }

  override func responds(to selector: Selector!) -> Bool {
    super.responds(to: selector) || (inner?.responds(to: selector) ?? false)
  }

  override func forwardingTarget(for selector: Selector!) -> Any? {
    inner?.responds(to: selector) == true ? inner : super.forwardingTarget(for: selector)
  }

  func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
    guard let url = action.request.url, let scheme = url.scheme?.lowercased() else { return nil }
    let page = webView.url
    if url.scheme == page?.scheme && url.host == page?.host && url.port == page?.port {
      webView.load(URLRequest(url: url))
    } else if Sharing.elsewhere.contains(scheme) {
      appLog.info("a link opened in its own app: \(scheme, privacy: .public)")
      UIApplication.shared.open(url)
    }
    return nil
  }
}

/**
 * Links to Kuraa (0391, step 2) and Spotlight's results (step 3), as they reach the app, kept for the page (Links).
 * tao's scene delegate passes on to Tauri a `kuraa:` link opened while the app runs, but neither one that starts it
 * (in the scene's connection options) nor a Spotlight result (a user activity with no web address): its three methods
 * are each given one of ours in front, which takes what is Kuraa's and calls tao's. Set once the app has finished
 * launching (tao's class is made as UIApplicationMain starts), before its scene connects. Shortcuts' actions (the
 * app's Intents.swift, a module apart) post their link's action and words.
 */
enum Arrivals {
  /** What the app's Shortcuts actions post: `["action": String, "words": [[name, value]]]`. */
  static let fromIntents = Notification.Name("org.kuraa.ios.link")

  private static var observers: [NSObjectProtocol] = []

  static func listen() {
    let centre = NotificationCenter.default
    observers.append(centre.addObserver(forName: fromIntents, object: nil, queue: .main) { note in
      guard let action = note.userInfo?["action"] as? String else { return }
      let words = (note.userInfo?["words"] as? [[String]] ?? []).compactMap { $0.count == 2 ? ($0[0], Optional($0[1])) : nil }
      if let url = kuraaLink(action, words) { Links.shared.arrived(url) }
    })
    observers.append(centre.addObserver(forName: UIApplication.didFinishLaunchingNotification, object: nil, queue: .main) { _ in
      hookScenes()
    })
  }

  private static func hookScenes() {
    guard let scenes: AnyClass = NSClassFromString("TaoSceneDelegate") else {
      return appLog.error("no TaoSceneDelegate: links that start the app, and Spotlight's results, are not heard")
    }
    onlyTaoScenes(scenes)
    typealias Connect = @convention(c) (AnyObject, Selector, UIScene, UISceneSession, UIScene.ConnectionOptions) -> Void
    wrap(scenes, NSSelectorFromString("scene:willConnectToSession:options:"), Connect.self) { tao, selector in
      { (me: AnyObject, scene: UIScene, session: UISceneSession, options: UIScene.ConnectionOptions) in
        tao(me, selector, scene, session, options)
        for context in options.urlContexts { Links.shared.arrived(context.url) }
        for activity in options.userActivities { continued(activity) }
      } as @convention(block) (AnyObject, UIScene, UISceneSession, UIScene.ConnectionOptions) -> Void
    }
    typealias Open = @convention(c) (AnyObject, Selector, UIScene, NSSet) -> Void
    wrap(scenes, NSSelectorFromString("scene:openURLContexts:"), Open.self) { tao, selector in
      { (me: AnyObject, scene: UIScene, contexts: NSSet) in
        for case let context as UIOpenURLContext in contexts { Links.shared.arrived(context.url) }
        tao(me, selector, scene, contexts)
      } as @convention(block) (AnyObject, UIScene, NSSet) -> Void
    }
    typealias Continue = @convention(c) (AnyObject, Selector, UIScene, NSUserActivity) -> Void
    wrap(scenes, NSSelectorFromString("scene:continueUserActivity:"), Continue.self) { tao, selector in
      { (me: AnyObject, scene: UIScene, activity: NSUserActivity) in
        if !continued(activity) { tao(me, selector, scene, activity) }
      } as @convention(block) (AnyObject, UIScene, NSUserActivity) -> Void
    }
    appLog.info("links and Spotlight's results heard in front of tao's scene delegate")
  }

  /**
   * The app's window scenes all tao's. A scene session the system kept from the Swift app (0275–0398, SwiftUI's),
   * restored on the first start after an update to this one, names SwiftUI's scene delegate, as tao names its own only
   * for a new session: its window never shows (a black screen), and SwiftUI, asked to save the scene's state, stops the
   * app. So a configuration of the app's that names another delegate names tao's.
   */
  private static func onlyTaoScenes(_ tao: AnyClass) {
    let selector = #selector(getter: UISceneConfiguration.delegateClass)
    guard let method = class_getInstanceMethod(UISceneConfiguration.self, selector) else {
      return appLog.error("UISceneConfiguration has no delegateClass: a scene kept from the Swift app may stay black")
    }
    typealias Get = @convention(c) (UISceneConfiguration, Selector) -> AnyClass?
    let uikit = unsafeBitCast(method_getImplementation(method), to: Get.self)
    let ours: @convention(block) (UISceneConfiguration) -> AnyClass? = { configuration in
      let named = uikit(configuration, selector)
      guard configuration.role == .windowApplication, let named, named !== tao else { return named }
      appLog.warning("a scene kept from the Swift app (\(NSStringFromClass(named), privacy: .public)): given tao's delegate")
      return tao
    }
    method_setImplementation(method, imp_implementationWithBlock(ours))
  }

  /** A Spotlight result chosen: its link followed. Whether it was one. */
  @discardableResult
  private static func continued(_ activity: NSUserActivity) -> Bool {
    guard activity.activityType == CSSearchableItemActionType else { return false }
    SystemSearch.opened(activity)
    return true
  }

  /** A method of `cls` given `make`'s block in its place, which is handed the method it replaces. */
  private static func wrap<F>(_ cls: AnyClass, _ selector: Selector, _ type: F.Type, _ make: (F, Selector) -> Any) {
    guard let method = class_getInstanceMethod(cls, selector) else {
      return appLog.error("TaoSceneDelegate has no \(NSStringFromSelector(selector), privacy: .public)")
    }
    let tao = unsafeBitCast(method_getImplementation(method), to: type)
    method_setImplementation(method, imp_implementationWithBlock(make(tao, selector)))
  }
}

/**
 * The keyboard's place told to the page (0717): as it is about to move (where it will come to rest) and once it has (its
 * row of suggestions shown after it, another keyboard chosen), how much of the web view it covers, by the window event
 * the page's keyboard.ts hears (`kuraa-keyboard`). Hidden, nothing covered. A keyboard on a Mac's or an iPad's own (a
 * hardware keyboard) covers only its bar, if that: under what the page counts as a keyboard.
 */
enum KeyboardTeller {
  static func listen(view: WKWebView) -> [NSObjectProtocol] {
    let centre = NotificationCenter.default
    let told: (Notification) -> Void = { [weak view] note in
      MainActor.assumeIsolated {
        guard let view, view.window != nil else { return }
        var covered: CGFloat = 0
        if note.name != UIResponder.keyboardWillHideNotification, let end = note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect {
          // The keyboard's frame is the screen's; the web view's own, from its window.
          let frame = view.convert(end, from: nil)
          covered = max(0, view.bounds.maxY - frame.minY)
        }
        view.evaluateJavaScript("window.dispatchEvent(new CustomEvent('kuraa-keyboard', { detail: { covered: \(Int(covered.rounded())) } }))", completionHandler: nil)
      }
    }
    return [UIResponder.keyboardWillChangeFrameNotification, UIResponder.keyboardDidChangeFrameNotification, UIResponder.keyboardWillHideNotification]
      .map { centre.addObserver(forName: $0, object: nil, queue: .main, using: told) }
  }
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

@_cdecl("init_plugin_kuraa_ios")
public func initPlugin() -> Plugin {
  KuraaPlugin()
}
