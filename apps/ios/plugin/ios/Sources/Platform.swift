// What the app offers its page of the platform's services (0369), as the desktop app does: `window.kuraaPlatform`, put
// in the page before its own scripts, with what the app gives (each service by name, at the version its side speaks)
// and one call to any of them, answered here (a WKScriptMessageHandlerWithReply, the same shape as Tauri's invoke).
// The page makes the catalog features are given from it (feature-kit's makePlatform); the contract is
// packages/feature-kit/src/platform.ts, and each service's methods here are the ones it names.
//
// Only the page's own frame, at the host's own address, is answered: nothing else is shown in this web view, as links
// elsewhere open in their own apps (the crate's on_navigation, KuraaPlugin's NewWindows).
//
// The app tells the page too (0389: the device's facts as they change): `window.kuraaPlatform.on(service, event, fn)`,
// as the desktop app's bridge has it, called from here by `window.__kuraaPlatformTell`.
import CoreSpotlight
import Network
import UIKit
import UserNotifications
import WebKit

final class PlatformServices: NSObject, WKScriptMessageHandlerWithReply {
  /** The name the page reaches it by: `window.webkit.messageHandlers.kuraaPlatform`. */
  static let handler = "kuraaPlatform"

  /** What the app gives, each at the version its side speaks (the contract's PLATFORM_SERVICES). */
  static let report: [String: Int] = [
    // The system's spell checker (UITextChecker), for the menus the page draws itself (a table's).
    "spelling": 1,
    // The share sheet (UIActivityViewController): words, an address, files.
    "share": 1,
    // An address in its own app (UIApplication.open), a file in another app (Open In…).
    "open": 1,
    // A tap felt (UIFeedbackGenerator's): an impact, a selection, a notice (0369, step 4).
    "haptics": 1,
    // The device's power and network (0389): Low Power Mode, the battery, the network's path.
    "device": 1,
    // The system's notifications (0391): shown while Kuraa is not in front, a click opening what it is about.
    "notify": 1,
    // Links to Kuraa other apps open (0391, step 2): kept until the page takes them.
    "links": 1,
    // The system's search (0391, step 3): CoreSpotlight, given each document by the host; a result opens it.
    "searchIndex": 1,
    // The system's key store (0391, step 4): the Keychain, for the person's credentials, the host's side.
    "keyStore": 1,
    // Waking by push (0400): only in a build given a wake relay (Wake.relay), added in `reportJson` below.
    // Saving is the page's own download, offered in the share sheet (Save to Files…): the crate's on_download and
    // KuraaPlugin's shareFile, not here.
  ]

  /** The report as JSON, for the host (0391: KURAA_PLATFORM), which takes the services its side has. */
  static var reportJson: String {
    var all = report
    if Wake.relay != nil { all["wake"] = 1 }
    return (try? JSONSerialization.data(withJSONObject: all)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
  }

  /** What the app's own host asks of the platform (0391), answered on the main thread: the host's side alone. */
  static func hostCall(_ service: String, _ method: String, _ args: [Any], reply: @escaping (Any?, String?) -> Void) {
    switch (service, method) {
    case ("notify", "show"):
      DispatchQueue.main.async {
        SystemNotifications.shared.show(args.first as? [String: Any] ?? [:]) { reply($0, nil) }
      }
    case ("notify", "allow"):
      DispatchQueue.main.async { SystemNotifications.shared.allow { reply($0, nil) } }
    case ("device", "facts"):
      DispatchQueue.main.async { reply(DeviceWatch.shared.facts, nil) }
    case ("searchIndex", "put"):
      SystemSearch.put(args.first as? [[String: Any]] ?? []) { reply(nil, $0) }
    case ("searchIndex", "remove"):
      SystemSearch.remove(args.first as? String ?? "", args.dropFirst().first as? [String] ?? []) { reply(nil, $0) }
    case ("searchIndex", "forget"):
      SystemSearch.forget(args.first as? String ?? "") { reply(nil, $0) }
    case ("searchIndex", "clear"):
      SystemSearch.clear { reply(nil, $0) }
    case ("wake", "registration"):
      DispatchQueue.main.async { Wake.shared.registration { reply($0 ?? NSNull(), nil) } }
    case ("keyStore", let method):
      let name = args.first as? String ?? ""
      let secret = args.dropFirst().first as? String
      DispatchQueue.global(qos: .userInitiated).async {
        let done: (Any?, String?) -> Void = { v, e in DispatchQueue.main.async { reply(v, e) } }
        do {
          switch method {
          case "get": done(try KeyStore.get(name) ?? NSNull(), nil)
          case "set" where secret != nil: try KeyStore.set(name, secret!); done(nil, nil)
          case "remove": try KeyStore.remove(name); done(nil, nil)
          default: done(nil, "The app gives its host no keyStore.\(method).")
          }
        } catch {
          done(nil, error.localizedDescription)
        }
      }
    default:
      DispatchQueue.main.async { reply(nil, "The app gives its host no \(service).\(method).") }
    }
  }

  /** The page's side: `window.kuraaPlatform`, before the page's own scripts, in its own frame only. */
  static var script: WKUserScript {
    let report = (try? JSONSerialization.data(withJSONObject: Self.report)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
    let source = """
    (() => {
      const handler = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.\(handler);
      if (!handler) return;
      const call = (service, method, args) => handler.postMessage({ service: String(service), method: String(method), args: Array.isArray(args) ? args : [] });
      const listeners = new Map();
      const on = (service, event, fn) => {
        const key = String(service) + ':' + String(event);
        const set = listeners.get(key) || new Set();
        listeners.set(key, set.add(fn));
        return () => void set.delete(fn);
      };
      Object.defineProperty(window, '__kuraaPlatformTell', { value: (service, event, value) => { for (const fn of listeners.get(service + ':' + event) || []) fn(value); }, configurable: false, writable: false });
      Object.defineProperty(window, 'kuraaPlatform', { value: Object.freeze({ report: Object.freeze(\(report)), call, on }), configurable: false, writable: false });
    })();
    """
    return WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true)
  }

  /** The page it answers: its address's host and port. */
  private let page: URL
  /** The page it tells (0389: the device's facts as they change), once shown. */
  weak var view: WKWebView?
  private var watching: DeviceWatch.Token?
  private var opening: SystemNotifications.Token?
  private var linking: Links.Token?

  init(page: URL) {
    self.page = page
    super.init()
    watching = DeviceWatch.shared.onChange { [weak self] facts in self?.tell("device", "change", facts) }
    opening = SystemNotifications.shared.onOpen { [weak self] open in self?.tell("notify", "open", open) }
    linking = Links.shared.onWaiting { [weak self] in self?.tell("links", "waiting", NSNull()) }
  }

  /** Tell the page something, as its `on` hears it. */
  private func tell(_ service: String, _ event: String, _ value: Any) {
    guard let view, let data = try? JSONSerialization.data(withJSONObject: [service, event, value]), let args = String(data: data, encoding: .utf8) else { return }
    view.evaluateJavaScript("window.__kuraaPlatformTell && window.__kuraaPlatformTell(...\(args))", completionHandler: nil)
  }

  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
    let origin = message.frameInfo.securityOrigin
    // The page is always at a port of its own (47213), so the origin names it.
    guard message.frameInfo.isMainFrame, origin.protocol == page.scheme, origin.host == page.host, origin.port == (page.port ?? 0) else {
      return replyHandler(nil, "Only Kuraa's own page may ask the app.")
    }
    guard let body = message.body as? [String: Any], let service = body["service"] as? String, let method = body["method"] as? String else {
      return replyHandler(nil, "Not a call: { service, method, args }.")
    }
    let args = body["args"] as? [Any] ?? []
    let view = message.webView
    switch (service, method) {
    case ("share", "share"):
      Sharing.share(args.first as? [String: Any] ?? [:], from: view) { replyHandler($0, $1) }
    case ("open", "link"):
      guard let url = (args.first as? String).flatMap(URL.init(string:)), let scheme = url.scheme?.lowercased(), Sharing.elsewhere.contains(scheme) else {
        return replyHandler(nil, "Not an address another app opens.")
      }
      UIApplication.shared.open(url)
      replyHandler(NSNull(), nil)
    case ("open", "file"):
      Sharing.openIn(args.first as? [String: Any] ?? [:], from: view) { replyHandler($0, $1) }
    case ("device", "facts"):
      replyHandler(DeviceWatch.shared.facts, nil)
    case ("haptics", "impact"):
      Haptics.impact(args.first as? String ?? "")
      replyHandler(NSNull(), nil)
    case ("haptics", "selection"):
      Haptics.selection()
      replyHandler(NSNull(), nil)
    case ("haptics", "notice"):
      Haptics.notice(args.first as? String ?? "")
      replyHandler(NSNull(), nil)
    case ("notify", "show"):
      SystemNotifications.shared.show(args.first as? [String: Any] ?? [:]) { replyHandler($0, nil) }
    case ("notify", "allow"):
      SystemNotifications.shared.allow { replyHandler($0, nil) }
    case ("links", "take"):
      replyHandler(Links.shared.take(), nil)
    case ("spelling", "suggest"):
      replyHandler(Spelling.suggest(args.first as? String ?? "") ?? NSNull(), nil)
    case ("spelling", "learn"):
      Spelling.learn(args.first as? String ?? "")
      replyHandler(NSNull(), nil)
    default:
      replyHandler(nil, "The app has no \(service).\(method).")
    }
  }
}

/**
 * The system's spell checker (UITextChecker), in the language the person reads first that it has: a misspelled word's
 * suggestions, or nil if it is spelled right; a word learnt for good. As the desktop app's on a Mac (NSSpellChecker).
 */
enum Spelling {
  /** The most of a word asked: anything longer is not one. */
  private static let longest = 100

  /** UITextChecker's language ("en_US") nearest the person's first: the same, or the same language anywhere. */
  static var language: String {
    let available = UITextChecker.availableLanguages
    for preferred in Locale.preferredLanguages {
      let wanted = preferred.replacingOccurrences(of: "-", with: "_")
      if available.contains(wanted) { return wanted }
      let base = String(wanted.prefix { $0 != "_" })
      if let near = available.first(where: { $0 == base || $0.hasPrefix(base + "_") }) { return near }
    }
    return available.contains("en_US") ? "en_US" : (available.first ?? "en_US")
  }

  static func suggest(_ word: String) -> [String]? {
    guard !word.isEmpty, word.count <= longest else { return nil }
    let checker = UITextChecker()
    let language = Self.language
    let all = NSRange(location: 0, length: (word as NSString).length)
    let wrong = checker.rangeOfMisspelledWord(in: word, range: all, startingAt: 0, wrap: false, language: language)
    guard wrong.location != NSNotFound else { return nil }
    return checker.guesses(forWordRange: wrong, in: word, language: language) ?? []
  }

  static func learn(_ word: String) {
    guard !word.isEmpty, word.count <= longest else { return }
    UITextChecker.learnWord(word)
  }
}

/**
 * What the device says of its power and its network (0389, the platform's `device`): Low Power Mode (told when it
 * changes), whether it runs on its battery, and the network's path (offline, a costly one such as cellular, Low Data
 * Mode), each kept as last told. Told to whoever listens: each page's PlatformServices, and the host (KuraaHost).
 */
final class DeviceWatch {
  static let shared = DeviceWatch()

  /** Whoever listens, until its token goes. */
  final class Token {
    fileprivate let id = UUID()
    fileprivate let stop: (UUID) -> Void
    fileprivate init(stop: @escaping (UUID) -> Void) { self.stop = stop }
    deinit { stop(id) }
  }

  private var lowPower = ProcessInfo.processInfo.isLowPowerModeEnabled
  private var onBattery: Bool?
  private var path: (online: Bool, expensive: Bool, constrained: Bool)?
  private var listeners: [UUID: ([String: Bool]) -> Void] = [:]
  private let monitor = NWPathMonitor()

  private init() {
    UIDevice.current.isBatteryMonitoringEnabled = true
    onBattery = Self.battery()
    let center = NotificationCenter.default
    center.addObserver(forName: .NSProcessInfoPowerStateDidChange, object: nil, queue: .main) { [weak self] _ in
      self?.lowPower = ProcessInfo.processInfo.isLowPowerModeEnabled
      self?.changed()
    }
    center.addObserver(forName: UIDevice.batteryStateDidChangeNotification, object: nil, queue: .main) { [weak self] _ in
      self?.onBattery = Self.battery()
      self?.changed()
    }
    monitor.pathUpdateHandler = { [weak self] p in
      DispatchQueue.main.async {
        self?.path = (p.status == .satisfied, p.isExpensive, p.isConstrained)
        self?.changed()
      }
    }
    monitor.start(queue: DispatchQueue(label: "org.kuraa.device.network"))
  }

  /** On its battery, or not; none where the system does not know (the Simulator). */
  private static func battery() -> Bool? {
    switch UIDevice.current.batteryState {
    case .unplugged: return true
    case .charging, .full: return false
    default: return nil
    }
  }

  /** The facts as the contract names them (`DeviceFacts`), each where told. */
  var facts: [String: Bool] {
    var out = ["lowPower": lowPower]
    if let onBattery { out["onBattery"] = onBattery }
    if let path {
      out["online"] = path.online
      out["expensive"] = path.expensive
      out["constrained"] = path.constrained
    }
    return out
  }

  /** Be told each time the facts change (on the main thread), while the token is kept. */
  func onChange(_ fn: @escaping ([String: Bool]) -> Void) -> Token {
    let token = Token { [weak self] id in DispatchQueue.main.async { self?.listeners[id] = nil } }
    listeners[token.id] = fn
    return token
  }

  private var told: [String: Bool]?
  private func changed() {
    let now = facts
    guard now != told else { return }
    told = now
    for fn in listeners.values { fn(now) }
  }
}

/** What a link's words may have as they are: the rest is percent-encoded, `+` too, which a page reads as a space. */
private let unreserved = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")

/** A `kuraa:` link of an action and its words (0391), each given only where it says something. */
func kuraaLink(_ action: String, _ items: [(String, String?)]) -> URL? {
  var c = URLComponents()
  c.scheme = "kuraa"
  c.host = action
  let given = items.compactMap { k, v in
    v.flatMap { $0.isEmpty ? nil : $0.addingPercentEncoding(withAllowedCharacters: unreserved).map { URLQueryItem(name: k, value: $0) } }
  }
  if !given.isEmpty { c.percentEncodedQueryItems = given }
  return c.url
}

/**
 * The system's search (0391, step 3: `searchIndex`): CoreSpotlight's index of the app's own, each document given by
 * the host (its title, a line, its words), known by its `kuraa://open` link and kept with its workspace (its domain),
 * so that a workspace's are taken out together. A result chosen opens the app with that link (`opened`), followed as
 * another app's would be. Each call answered once the index has it: nil, or why not.
 */
enum SystemSearch {
  /** What a document is known by: the link that opens it. */
  static func id(_ workspace: String, _ path: String) -> String? {
    kuraaLink("open", [("workspace", workspace), ("path", path)])?.absoluteString
  }

  static func put(_ items: [[String: Any]], done: @escaping (String?) -> Void) {
    let searchable: [CSSearchableItem] = items.compactMap { i in
      guard let ws = i["workspace"] as? String, let path = i["path"] as? String, let title = i["title"] as? String, let id = id(ws, path) else { return nil }
      let a = CSSearchableItemAttributeSet(contentType: .text)
      a.title = title
      a.displayName = title
      a.contentDescription = i["description"] as? String
      a.textContent = i["text"] as? String
      return CSSearchableItem(uniqueIdentifier: id, domainIdentifier: ws, attributeSet: a)
    }
    CSSearchableIndex.default().indexSearchableItems(searchable) { done($0?.localizedDescription) }
  }

  static func remove(_ workspace: String, _ paths: [String], done: @escaping (String?) -> Void) {
    CSSearchableIndex.default().deleteSearchableItems(withIdentifiers: paths.compactMap { id(workspace, $0) }) { done($0?.localizedDescription) }
  }

  static func forget(_ workspace: String, done: @escaping (String?) -> Void) {
    CSSearchableIndex.default().deleteSearchableItems(withDomainIdentifiers: [workspace]) { done($0?.localizedDescription) }
  }

  static func clear(done: @escaping (String?) -> Void) {
    CSSearchableIndex.default().deleteAllSearchableItems { done($0?.localizedDescription) }
  }

  /** A result chosen in the system's search: its link followed. */
  static func opened(_ activity: NSUserActivity) {
    guard let id = activity.userInfo?[CSSearchableItemActivityIdentifier] as? String, let url = URL(string: id) else { return }
    Links.shared.arrived(url)
  }
}

/**
 * The system's key store (0391, step 4: `keyStore`): the Keychain's generic passwords of the app's own, each by its
 * name (`references/zotero`), readable after the phone is first unlocked (the background rounds sync while it is
 * locked), and on this phone only: neither in its backups nor in iCloud's Keychain (the person's computers have their
 * credentials by 0206's sealed copies).
 */
enum KeyStore {
  static let service = "Kuraa"

  struct Failed: LocalizedError {
    let status: OSStatus
    var errorDescription: String? { (SecCopyErrorMessageString(status, nil) as String?) ?? "The Keychain said \(status)." }
  }

  private static func query(_ name: String) -> [String: Any] {
    [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: name]
  }

  static func get(_ name: String) throws -> String? {
    var q = query(name)
    q[kSecReturnData as String] = true
    q[kSecMatchLimit as String] = kSecMatchLimitOne
    var found: CFTypeRef?
    let status = SecItemCopyMatching(q as CFDictionary, &found)
    if status == errSecItemNotFound { return nil }
    guard status == errSecSuccess, let data = found as? Data else { throw Failed(status: status) }
    return String(data: data, encoding: .utf8)
  }

  static func set(_ name: String, _ secret: String) throws {
    let data = Data(secret.utf8)
    var status = SecItemUpdate(query(name) as CFDictionary, [kSecValueData as String: data] as CFDictionary)
    if status == errSecItemNotFound {
      var add = query(name)
      add[kSecValueData as String] = data
      add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
      status = SecItemAdd(add as CFDictionary, nil)
    }
    guard status == errSecSuccess else { throw Failed(status: status) }
  }

  static func remove(_ name: String) throws {
    let status = SecItemDelete(query(name) as CFDictionary)
    guard status == errSecSuccess || status == errSecItemNotFound else { throw Failed(status: status) }
  }
}

/**
 * Waking by push (0400: `wake`): in a build given a wake relay (its Info.plist's `KuraaWakeRelay`, apps/ios/build.mjs),
 * the app registers for background pushes as it starts (no permission asked: they show nothing), and the host, asking
 * for its registration, registers with the relay and tells the devices it syncs with how to wake it. A background push
 * wakes the app for a round (0327's).
 */
@MainActor
final class Wake {
  static let shared = Wake()

  /** The wake relay this build registers with: none where it was given none. */
  nonisolated static var relay: String? {
    (Bundle.main.object(forInfoDictionaryKey: "KuraaWakeRelay") as? String).flatMap { $0.hasPrefix("https://") ? $0 : nil }
  }

  /** Whether this build's pushes come from the push service's sandbox (a build from Xcode). */
  nonisolated static var sandbox: Bool {
    Bundle.main.object(forInfoDictionaryKey: "KuraaPushSandbox") as? Bool ?? false
  }

  private var token: String?
  private var failed = false
  private var waiting: [([String: Any]?) -> Void] = []

  /** The push token the system gave the app, as hex. */
  func got(_ device: Data) {
    token = device.map { String(format: "%02x", $0) }.joined()
    appLog.info("push token given")
    tell()
  }

  /** The system gave none (push off for the app's identifier, the Simulator). */
  func refused(_ error: Error) {
    appLog.info("no push token: \(error.localizedDescription, privacy: .public)")
    failed = true
    tell()
  }

  private var answer: [String: Any]? {
    guard let relay = Self.relay, let token else { return nil }
    return ["relay": relay, "device": token, "sandbox": Self.sandbox]
  }

  private func tell() {
    let now = answer
    for fn in waiting { fn(now) }
    waiting = []
  }

  /** The registration, once the system has said (within 30 seconds); nil where there is none. */
  func registration(_ reply: @escaping ([String: Any]?) -> Void) {
    if Self.relay == nil || failed || token != nil { return reply(answer) }
    waiting.append(reply)
    DispatchQueue.main.asyncAfter(deadline: .now() + 30) { [weak self] in
      guard let self, !self.waiting.isEmpty else { return }
      self.tell()
    }
  }
}

/**
 * The system's word of push (0400), told to the app's delegate: its push token, or why none, and a background push.
 * The delegate is tao's (Tauri's), which has none of these methods, and UIKit reads which a delegate has as it is set:
 * so `listen`, before UIApplicationMain (as the plugin is made), puts ours in `UIApplication.setDelegate:`, which adds
 * them to the delegate's class before UIKit has it. Only in a build given a wake relay; it registers for pushes as
 * the app finishes launching.
 */
enum Push {
  private static var observer: NSObjectProtocol?

  static func listen() {
    guard Wake.relay != nil, let method = class_getInstanceMethod(UIApplication.self, #selector(setter: UIApplication.delegate)) else { return }
    typealias SetDelegate = @convention(c) (UIApplication, Selector, AnyObject?) -> Void
    let uikit = unsafeBitCast(method_getImplementation(method), to: SetDelegate.self)
    let selector = #selector(setter: UIApplication.delegate)
    let ours: @convention(block) (UIApplication, AnyObject?) -> Void = { app, delegate in
      if let delegate { add(to: type(of: delegate)) }
      uikit(app, selector, delegate)
    }
    method_setImplementation(method, imp_implementationWithBlock(ours))
    observer = NotificationCenter.default.addObserver(forName: UIApplication.didFinishLaunchingNotification, object: nil, queue: .main) { _ in
      UIApplication.shared.registerForRemoteNotifications()
    }
  }

  /** The delegate's class given the three methods, where it has none of its own. */
  private static func add(to cls: AnyClass) {
    let token: @convention(block) (AnyObject, UIApplication, NSData) -> Void = { _, _, token in
      MainActor.assumeIsolated { Wake.shared.got(token as Data) }
    }
    let refused: @convention(block) (AnyObject, UIApplication, NSError) -> Void = { _, _, error in
      MainActor.assumeIsolated { Wake.shared.refused(error) }
    }
    // A background push from the wake relay: a round (0327's), then the system told it is done.
    let pushed: @convention(block) (AnyObject, UIApplication, NSDictionary, @escaping @convention(block) (UInt) -> Void) -> Void = { _, _, _, done in
      appLog.info("woken by push")
      MainActor.assumeIsolated {
        Task {
          await KuraaHost.shared.syncRound()
          done(UIBackgroundFetchResult.newData.rawValue)
        }
      }
    }
    let methods: [(String, Any, String)] = [
      ("application:didRegisterForRemoteNotificationsWithDeviceToken:", token, "v@:@@"),
      ("application:didFailToRegisterForRemoteNotificationsWithError:", refused, "v@:@@"),
      ("application:didReceiveRemoteNotification:fetchCompletionHandler:", pushed, "v@:@@@?"),
    ]
    for (name, block, types) in methods where !class_addMethod(cls, NSSelectorFromString(name), imp_implementationWithBlock(block), types) {
      appLog.error("the app's delegate has \(name, privacy: .public) of its own: pushes may not reach the app")
    }
    appLog.info("push: the app's delegate (\(NSStringFromClass(cls), privacy: .public)) told of pushes")
  }
}

/**
 * Links to Kuraa other apps open (0391, step 2: `links`): `kuraa://…`, from Shortcuts, another app, a web page, given
 * the app by the system (`onOpenURL`). Kept until the page takes them, the page told there are some: a link that
 * started the app waits for the page to come. The page does what each says.
 */
final class Links {
  static let shared = Links()

  /** Told no more once let go. */
  final class Token {
    let id = UUID()
    private let drop: (UUID) -> Void
    init(_ drop: @escaping (UUID) -> Void) { self.drop = drop }
    deinit { drop(id) }
  }

  private var waiting: [String] = []
  private var listeners: [UUID: () -> Void] = [:]

  /** A link opened, on the main thread: kept, and whoever listens told. Only Kuraa's own, and not too many. */
  func arrived(_ url: URL) {
    guard url.scheme?.lowercased() == "kuraa", waiting.count < 20 else { return }
    waiting.append(url.absoluteString)
    appLog.info("a link to Kuraa: \(url.host ?? "?", privacy: .public), \(self.listeners.isEmpty ? "kept for the page" : "the page told", privacy: .public)")
    for fn in listeners.values { fn() }
  }

  /** The links waiting, taken: each told once. */
  func take() -> [String] {
    defer { waiting = [] }
    return waiting
  }

  /** Be told when links are waiting, while the token is kept. */
  func onWaiting(_ fn: @escaping () -> Void) -> Token {
    let token = Token { [weak self] id in DispatchQueue.main.async { self?.listeners[id] = nil } }
    listeners[token.id] = fn
    return token
  }
}

/**
 * The system's notifications (0391: `notify`), local ones (UNUserNotificationCenter, no server): the person asked the
 * first time one would be shown; none while Kuraa is in front (the system shows none for the app in front unless asked,
 * and this never asks), so `show` says false then. What a click opens goes with the notification (its userInfo): told
 * to the page as it listens (`notify`'s `open`), or kept for the page to come, when the click started the app. Its
 * delegate is set as the plugin is made (KuraaPlugin, before the app has finished launching), as the system tells a
 * click only to a delegate set by then.
 */
final class SystemNotifications: NSObject, UNUserNotificationCenterDelegate {
  static let shared = SystemNotifications()

  /** Told no more once let go. */
  final class Token {
    let id = UUID()
    private let drop: (UUID) -> Void
    init(_ drop: @escaping (UUID) -> Void) { self.drop = drop }
    deinit { drop(id) }
  }

  /** The key in a notification's userInfo for what it opens. */
  private static let openKey = "kuraaOpen"

  private var listeners: [UUID: ([String: String]) -> Void] = [:]
  /** A click told before any page listened (it started the app): told to the first that does. */
  private var unheard: [String: String]?

  /** Set as the centre's delegate: as the app starts. */
  func listen() {
    UNUserNotificationCenter.current().delegate = self
  }

  /** What a click opens, as the contract says it: `{ workspace, path? }`, or nil. */
  static func opened(_ said: Any?) -> [String: String]? {
    guard let o = said as? [String: Any], let workspace = o["workspace"] as? String, !workspace.isEmpty else { return nil }
    var out = ["workspace": workspace]
    if let path = o["path"] as? String, !path.isEmpty { out["path"] = path }
    return out
  }

  /** Whether the person allows them, asked the first time (a prompt only while the app is in front). */
  func allow(done: @escaping (Bool) -> Void) {
    UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, _ in
      DispatchQueue.main.async { done(granted) }
    }
  }

  /** Shown, once allowed and while Kuraa is not in front: whether it was, on the main thread. */
  func show(_ n: [String: Any], done: @escaping (Bool) -> Void) {
    let reply = { (shown: Bool) in DispatchQueue.main.async { done(shown) } }
    guard let title = n["title"] as? String, !title.isEmpty else { return reply(false) }
    guard UIApplication.shared.applicationState != .active else { return reply(false) }
    let center = UNUserNotificationCenter.current()
    center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
      guard granted else { return reply(false) }
      let content = UNMutableNotificationContent()
      content.title = String(title.prefix(200))
      if let body = n["body"] as? String { content.body = String(body.prefix(1000)) }
      let tag = n["tag"] as? String
      if let tag { content.threadIdentifier = tag }
      if let open = Self.opened(n["open"]) { content.userInfo = [Self.openKey: open] }
      // A tag's takes the last one's place; any other is its own.
      let id = tag.map { "kuraa-tag:\($0)" } ?? "kuraa:\(UUID().uuidString)"
      center.add(UNNotificationRequest(identifier: id, content: content, trigger: nil)) { error in reply(error == nil) }
    }
  }

  /** Be told of each click (on the main thread), while the token is kept; one that started the app, at once. */
  func onOpen(_ fn: @escaping ([String: String]) -> Void) -> Token {
    let token = Token { [weak self] id in DispatchQueue.main.async { self?.listeners[id] = nil } }
    listeners[token.id] = fn
    if let open = unheard {
      unheard = nil
      DispatchQueue.main.async { fn(open) }
    }
    return token
  }

  /** In front: shown nowhere (the person is looking at Kuraa). */
  func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
    done([])
  }

  func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) {
    let open = Self.opened(response.notification.request.content.userInfo[Self.openKey])
    DispatchQueue.main.async { [self] in
      if let open {
        if listeners.isEmpty { unheard = open } else { for fn in listeners.values { fn(open) } }
      }
      done()
    }
  }
}

/**
 * The system's touch feedback (0369, step 4: `haptics`), as its own apps give it: a tap of a weight, a selection's
 * tick, a notice's pattern. Felt where the phone has a Taptic Engine and the person has not turned System Haptics off;
 * nothing else (an iPad), as the system decides.
 */
enum Haptics {
  static func impact(_ weight: String) {
    let style: UIImpactFeedbackGenerator.FeedbackStyle = weight == "light" ? .light : weight == "heavy" ? .heavy : .medium
    UIImpactFeedbackGenerator(style: style).impactOccurred()
  }

  static func selection() {
    UISelectionFeedbackGenerator().selectionChanged()
  }

  static func notice(_ kind: String) {
    let type: UINotificationFeedbackGenerator.FeedbackType = kind == "warning" ? .warning : kind == "error" ? .error : .success
    UINotificationFeedbackGenerator().notificationOccurred(type)
  }
}

/**
 * The share sheet and Open In… (0369, step 3), over whatever is shown: what the page hands over, its files (`{ name,
 * type, base64 }`, the contract's fileForCall) kept in a folder of their own until the sheet is closed.
 */
enum Sharing {
  /** What opens in another app: the web (Safari, or the app a link belongs to), mail, calls and messages. */
  static let elsewhere: Set<String> = ["http", "https", "mailto", "tel", "sms", "facetime"]

  /** The controller shown on top, to present over. */
  static func top(of view: UIView?) -> UIViewController? {
    guard var top = view?.window?.rootViewController else { return nil }
    while let shown = top.presentedViewController { top = shown }
    return top
  }

  /** On an iPad, from the middle of the page. */
  static func from(_ view: UIView, _ popover: UIPopoverPresentationController?) {
    popover?.sourceView = view
    popover?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 0, height: 0)
    popover?.permittedArrowDirections = []
  }

  /** Files handed over, kept in a folder of their own (so two of one name never meet); nil if one is not a file. */
  static func keep(_ files: [Any]) -> (folder: URL, files: [URL])? {
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent("Shared").appendingPathComponent(UUID().uuidString)
    var kept: [URL] = []
    do {
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
      for f in files {
        guard let f = f as? [String: Any], let base64 = f["base64"] as? String, let data = Data(base64Encoded: base64) else {
          try? FileManager.default.removeItem(at: folder)
          return nil
        }
        // Its own name, never a path.
        let name = ((f["name"] as? String ?? "") as NSString).lastPathComponent
        let file = folder.appendingPathComponent(name.isEmpty ? "File" : name)
        try data.write(to: file)
        kept.append(file)
      }
    } catch {
      appLog.error("files to share could not be kept: \(String(describing: error), privacy: .public)")
      try? FileManager.default.removeItem(at: folder)
      return nil
    }
    return (folder, kept)
  }

  /** The share sheet with words, an address and files; answers whether the person shared (true) or closed it (false). */
  static func share(_ what: [String: Any], from view: WKWebView?, reply: @escaping (Any?, String?) -> Void) {
    guard let view, let top = top(of: view) else { return reply(nil, "Nothing is shown to share from.") }
    guard let kept = keep(what["files"] as? [Any] ?? []) else { return reply(nil, "A file to share could not be read.") }
    var items: [Any] = []
    if let text = what["text"] as? String, !text.isEmpty { items.append(text) }
    if let url = (what["url"] as? String).flatMap(URL.init(string:)) { items.append(url) }
    items.append(contentsOf: kept.files)
    guard !items.isEmpty else {
      try? FileManager.default.removeItem(at: kept.folder)
      return reply(nil, "Nothing to share.")
    }
    let sheet = UIActivityViewController(activityItems: items, applicationActivities: nil)
    // The subject a mail is given.
    if let title = what["title"] as? String, !title.isEmpty { sheet.setValue(title, forKey: "subject") }
    sheet.completionWithItemsHandler = { _, completed, _, _ in
      try? FileManager.default.removeItem(at: kept.folder)
      reply(completed, nil)
    }
    from(view, sheet.popoverPresentationController)
    top.present(sheet, animated: true)
  }

  /** Open In…: the apps that open this file. Answers once the list is closed (an app chosen or none); fails where none can. */
  static func openIn(_ file: [String: Any], from view: WKWebView?, reply: @escaping (Any?, String?) -> Void) {
    guard let view, view.window != nil else { return reply(nil, "Nothing is shown to open it from.") }
    guard let kept = keep([file]), let url = kept.files.first else { return reply(nil, "The file could not be read.") }
    let opening = OpeningIn(url: url, folder: kept.folder, reply: reply)
    let rect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 0, height: 0)
    if !opening.controller.presentOpenInMenu(from: rect, in: view, animated: true) {
      opening.failed("No app here opens \(url.lastPathComponent).")
    }
  }
}

/** One Open In…, kept alive until it is closed (UIDocumentInteractionController holds its delegate weakly). */
private final class OpeningIn: NSObject, UIDocumentInteractionControllerDelegate {
  private static var open: Set<OpeningIn> = []
  /** How long the file is kept after the list closes: the app chosen copies it after. */
  private static let kept: TimeInterval = 120
  let controller: UIDocumentInteractionController
  private let folder: URL
  private var reply: ((Any?, String?) -> Void)?

  init(url: URL, folder: URL, reply: @escaping (Any?, String?) -> Void) {
    controller = UIDocumentInteractionController(url: url)
    self.folder = folder
    self.reply = reply
    super.init()
    controller.delegate = self
    Self.open.insert(self)
  }

  func failed(_ error: String) {
    reply?(nil, error)
    reply = nil
    try? FileManager.default.removeItem(at: folder)
    Self.open.remove(self)
  }

  func documentInteractionController(_ controller: UIDocumentInteractionController, didEndSendingToApplication application: String?) {
    try? FileManager.default.removeItem(at: folder)
  }

  func documentInteractionControllerDidDismissOpenInMenu(_ controller: UIDocumentInteractionController) {
    reply?(NSNull(), nil)
    reply = nil
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.kept) { [self] in
      try? FileManager.default.removeItem(at: folder)
      Self.open.remove(self)
    }
  }
}
