// What the app offers its page of the platform's services (0369), as the desktop app does: `window.kuraaPlatform`, the
// desktop app's own bridge (apps/tauri/src/platform.ts, as phone-bridge.js), put in the page before its own scripts by
// the crate (mobile.rs), with what the app gives (`report`: each service by name, at the version its side speaks). Each
// method is a command of the crate's, by the desktop's names, given to the host's page by the capabilities
// (capabilities/ios.json), which the crate passes on to the plugin's `platform` (KuraaPlugin.swift), answered here.
// The page makes the catalog features are given from it (feature-kit's makePlatform); the contract is
// contracts/platform-kit/src/index.ts, and each service's methods here are the ones it names.
//
// The app tells the page too (0389: the device's facts as they change): `window.kuraaPlatform.on(service, event, fn)`,
// told by `window.__kuraaShell.emit('platform', …)`, as the desktop app tells its pages (PlatformTeller).
import CoreSpotlight
import KuraaSignerC
import LocalAuthentication
import Network
import UIKit
import UserNotifications
import WebKit

enum PlatformServices {
  /** What the app gives, each at the version it offers, `major.minor` (each service a point of its own, 0403). */
  static let report: [String: String] = [
    // The system's spell checker (UITextChecker), for the menus the page draws itself (a table's).
    "spelling": "1.0",
    // The share sheet (UIActivityViewController): words, an address, files.
    "share": "1.0",
    // An address in its own app (UIApplication.open), a file in another app (Open In…).
    "open": "1.0",
    // A tap felt (UIFeedbackGenerator's): an impact, a selection, a notice (0369, step 4).
    "haptics": "1.0",
    // The device's power and network (0389): Low Power Mode, the battery, the network's path.
    "device": "1.0",
    // The system's notifications (0391): shown while Kuraa is not in front, a click opening what it is about.
    "notify": "1.5",
    // Links to Kuraa other apps open (0391, step 2): kept until the page takes them.
    "links": "1.0",
    // The system's search (0391, step 3): CoreSpotlight, given each document by the host; a result opens it.
    "searchIndex": "1.1",
    // The system's key store (0391, step 4): the Keychain, for the person's credentials, the host's side; 1.1: the
    // identity's key given once the person says it is them (0578: `unlock`, Face ID, Touch ID or the passcode); 1.2:
    // this device's keys, and the identity's for an act, read into the app's signer or made there (0743, step 4:
    // `hold`, `make`, `unlockHold`), never given to the host.
    "keyStore": "1.2",
    // Models run by the app for the host (0812): ONNX Runtime in the crate (src/onnx.rs), for Kokoro's voice.
    "onnx": "1.0",
    // Waking by push (0400): only in a build given a wake relay (Wake.relay), added in `reportWithWake` below.
    // Saving is the page's own download, offered in the share sheet (Save to Files…): the crate's on_download and
    // KuraaPlugin's shareFile, not here.
  ]

  /** The report as the page has it: with the menus (1017) where iOS opens one for being asked. */
  static var reportHere: [String: String] {
    var all = report
    if Menus.offered { all["popupMenus"] = "1.4" }
    return all
  }

  /** That, with waking by push in a build given a wake relay. */
  static var reportWithWake: [String: String] {
    var all = reportHere
    if Wake.relay != nil { all["wake"] = "1.0" }
    return all
  }

  /** The report as JSON, for the host (0391: KURAA_PLATFORM), which takes the services its side has. */
  static var reportJson: String {
    (try? JSONSerialization.data(withJSONObject: reportWithWake)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
  }

  /** What the app's own host asks of the platform (0391), answered on the main thread: the host's side alone. */
  static func hostCall(_ service: String, _ method: String, _ args: [Any], reply: @escaping (Any?, String?) -> Void) {
    // CoreSpotlight answers on a queue of its own.
    let onMain: (Any?, String?) -> Void = { v, e in DispatchQueue.main.async { reply(v, e) } }
    switch (service, method) {
    case ("notify", "show"):
      DispatchQueue.main.async {
        SystemNotifications.shared.show(args.first as? [String: Any] ?? [:]) { reply($0, nil) }
      }
    case ("notify", "allow"):
      DispatchQueue.main.async { SystemNotifications.shared.allow { reply($0, nil) } }
    case ("notify", "clear"):
      // Someone signing out of the phone (0402): theirs taken away, shown and waiting; one person's alone (0479).
      let person = personOf(args.first)
      DispatchQueue.main.async {
        SystemNotifications.shared.clear(person)
        reply(NSNull(), nil)
      }
    case ("notify", "withdraw"):
      // The one shown with a tag taken away, its trouble over (0651); a person's, as it was shown (0479).
      let tag = args.first as? String ?? ""
      let person = personOf(args.dropFirst().first)
      DispatchQueue.main.async {
        if !tag.isEmpty { SystemNotifications.shared.withdraw(tag, person) }
        reply(NSNull(), nil)
      }
    case ("notify", "badge"):
      // The number on the app's icon (1114 §7): how many things are new; 0, none.
      let count = max(0, (args.first as? NSNumber)?.intValue ?? 0)
      UNUserNotificationCenter.current().setBadgeCount(count) { _ in reply(NSNull(), nil) }
    case ("searchIndex", "put"):
      SystemSearch.put(args.first as? [[String: Any]] ?? []) { onMain(nil, $0) }
    case ("searchIndex", "remove"):
      SystemSearch.remove(args.first as? String ?? "", args.dropFirst().first as? [String] ?? [], personOf(args.dropFirst(2).first)) { onMain(nil, $0) }
    case ("searchIndex", "forget"):
      SystemSearch.forget(args.first as? String ?? "", personOf(args.dropFirst().first)) { onMain(nil, $0) }
    case ("searchIndex", "clear"):
      SystemSearch.clear(personOf(args.first)) { onMain(nil, $0) }
    case ("wake", "registration"):
      DispatchQueue.main.async { Wake.shared.registration { reply($0 ?? NSNull(), nil) } }
    case ("onnx", let method):
      // A model's run takes seconds, and waits its turn while the app is in the background (src/onnx.rs): on a
      // queue of its own, one call at a time, never the main thread.
      let said = (try? JSONSerialization.data(withJSONObject: args)).flatMap { String(data: $0, encoding: .utf8) } ?? "[]"
      ModelRuns.queue.async {
        guard let out = kuraa_onnx_call(method, said) else { return onMain(nil, "The app did not answer.") }
        let text = String(cString: out)
        kuraa_onnx_free(out)
        let o = (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any]
        if let error = o?["error"] as? String { onMain(nil, error) } else { onMain(o?["ok"] ?? NSNull(), nil) }
      }
    case ("keyStore", let method):
      let name = args.first as? String ?? ""
      let secret = args.dropFirst().first as? String
      // What a name is, told in lower case, as the desktop app's keystore.rs tells it (0971).
      let lower = name.lowercased()
      DispatchQueue.global(qos: .userInitiated).async {
        let done: (Any?, String?) -> Void = { v, e in DispatchQueue.main.async { reply(v, e) } }
        do {
          switch method {
          case "get" where KeyStore.isIdentity(lower):
            done(nil, "Your identity’s key is read only into the app’s signer, for an act you confirm (keyStore.unlockHold).")
          case "get" where KeyStore.isRecovery(lower):
            done(nil, "Your recovery key is given only once you confirm it is you (keyStore.unlock).")
          case "get" where KeyStore.heldKind(lower) != nil:
            done(nil, "This device’s keys are read only into the app’s signer (keyStore.hold).")
          case "get": done(try KeyStore.get(name) ?? NSNull(), nil)
          case "hold":
            // This device's signing or box key (0743, step 4): read into the app's signer, whether it is the public
            // half's said (held then), or null where none is kept.
            let kind = KeyStore.heldKind(lower)
            guard let kind, (kind == 0 && secret == "sign") || (kind == 1 && secret == "box") else {
              return done(nil, "Only this device’s signing and box keys are held so.")
            }
            done(try KeyStore.hold(name, kind, args.dropFirst(2).first as? String ?? "") ?? NSNull(), nil)
          case "make":
            // Made by the app's signer and kept by its name, the prefix and its public half: that half.
            let kind: Int32? = secret == "sign" && name.hasSuffix("signing/") ? 0 : secret == "box" && name.hasSuffix("box/") ? 1 : nil
            guard let kind else { return done(nil, "Only this device’s signing and box keys are made so.") }
            done(try KeyStore.make(name, kind), nil)
          case "unlockHold":
            // The identity's key read into the app's signer for an act you start, once you say it is you (0578).
            guard KeyStore.isIdentity(lower) else { return done(nil, "Only your identity’s key is held so.") }
            let publicKey = args.dropFirst(2).first as? String ?? ""
            // The act it is read for (0743, step 5), declared always (0971): the dialog worded by the signer from it,
            // never from the host's words, and the key held for it alone. None, or not one: refused, nothing asked.
            guard let act = args.dropFirst(3).first as? String else { return done(nil, "Your identity’s key is read only for an act you start, declared.") }
            guard let words = KeyStore.actWords(act) else { return done(nil, "Not held: the act is not one.") }
            Presence.ask(words) { said in
              DispatchQueue.global(qos: .userInitiated).async {
                do {
                  switch said {
                  case .declined: done(["declined": true], nil)
                  case .confirmed, .unavailable: done(try KeyStore.holdForAct(name, publicKey, act) ?? NSNull(), nil)
                  }
                } catch {
                  done(nil, error.localizedDescription)
                }
              }
            }
          case "unlock" where !KeyStore.isRecovery(lower):
            done(nil, "Only your recovery key is given so; your identity’s key is read only into the app’s signer (keyStore.unlockHold).")
          case "unlock":
            // The recovery key alone (0577), once they say it is them, in the app's words, never the host's (0971).
            // Declined, nothing read. Where the phone has no passcode, as before.
            Presence.ask(KeyStore.recoveryWords) { said in
              DispatchQueue.global(qos: .userInitiated).async {
                do {
                  switch said {
                  case .declined: done(["declined": true], nil)
                  case .confirmed, .unavailable: done(try KeyStore.get(name) ?? NSNull(), nil)
                  }
                } catch {
                  done(nil, error.localizedDescription)
                }
              }
            }
          case "set" where KeyStore.heldKind(lower) != nil:
            done(nil, "This device’s keys are put in the Keychain only by the app’s signer (keyStore.make).")
          case "set" where secret != nil:
            // An identity's or a recovery key kept is never written over (0971): the same secret again is nothing to do.
            if KeyStore.isIdentity(lower) || KeyStore.isRecovery(lower), let kept = try KeyStore.get(name) {
              done(nil, KeyStore.same(kept, secret!) ? nil : "A key kept under this name is never written over.")
            } else {
              try KeyStore.set(name, secret!)
              done(nil, nil)
            }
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

  /**
   * What the page asks of the platform (the crate's commands, by way of the plugin's `platform`), answered on the main
   * thread: its value (NSNull for none), or why there is none. `view`: the page's, for what is shown over it; `person`,
   * whose the page is (0479), as the host said.
   */
  @MainActor
  static func pageCall(_ service: String, _ method: String, _ args: [Any], from view: WKWebView?, person: String?, reply: @escaping (Any?, String?) -> Void) {
    let notTheirs = "A page asks of its own person's notifications alone."
    switch (service, method) {
    case ("share", "share"):
      Sharing.share(args.first as? [String: Any] ?? [:], from: view) { reply($0, $1) }
    case ("open", "link"):
      guard let url = (args.first as? String).flatMap(URL.init(string:)), let scheme = url.scheme?.lowercased(), Sharing.elsewhere.contains(scheme) else {
        return reply(nil, "Not an address another app opens.")
      }
      UIApplication.shared.open(url)
      reply(NSNull(), nil)
    case ("open", "file"):
      Sharing.openIn(args.first as? [String: Any] ?? [:], from: view) { reply($0, $1) }
    case ("popupMenus", "show"):
      Menus.show(args.first as? [String: Any] ?? [:], over: view, reply: reply)
    case ("device", "facts"):
      reply(DeviceWatch.shared.facts, nil)
    case ("haptics", "impact"):
      Haptics.impact(args.first as? String ?? "")
      reply(NSNull(), nil)
    case ("haptics", "selection"):
      Haptics.selection()
      reply(NSNull(), nil)
    case ("haptics", "notice"):
      Haptics.notice(args.first as? String ?? "")
      reply(NSNull(), nil)
    case ("notify", "show"):
      // The page's person's (0479), as the host's are its hub's person's: taken away with theirs.
      var n = args.first as? [String: Any] ?? [:]
      let whose = AppleIds.ofPage(person, personOf(n["person"]))
      guard whose.allowed else { return reply(nil, notTheirs) }
      if let theirs = whose.person { n["person"] = theirs }
      SystemNotifications.shared.show(n) { reply($0, nil) }
    case ("notify", "allow"):
      SystemNotifications.shared.allow { reply($0, nil) }
    case ("notify", "openSettings"):
      // The system's settings of Kuraa's notifications (1123), where the person has said no to them.
      guard let url = URL(string: UIApplication.openNotificationSettingsURLString) else { return reply(false, nil) }
      UIApplication.shared.open(url) { reply($0, nil) }
    case ("notify", "clear"):
      let whose = AppleIds.ofPage(person, personOf(args.first))
      guard whose.allowed else { return reply(nil, notTheirs) }
      SystemNotifications.shared.clear(whose.person)
      reply(NSNull(), nil)
    case ("notify", "withdraw"):
      let whose = AppleIds.ofPage(person, personOf(args.dropFirst().first))
      guard whose.allowed else { return reply(nil, notTheirs) }
      if let tag = args.first as? String, !tag.isEmpty { SystemNotifications.shared.withdraw(tag, whose.person) }
      reply(NSNull(), nil)
    case ("links", "take"):
      reply(Links.shared.take(), nil)
    case ("spelling", "suggest"):
      reply(Spelling.suggest(args.first as? String ?? "") ?? NSNull(), nil)
    case ("spelling", "learn"):
      Spelling.learn(args.first as? String ?? "")
      reply(NSNull(), nil)
    default:
      reply(nil, "The app has no \(service).\(method).")
    }
  }
}

/**
 * What the app tells its page, as the page's `kuraaPlatform.on` hears it (0389, 0391): the device's facts as they
 * change, a notification clicked, links waiting. One for the window's web view; whichever page it shows is told.
 */
final class PlatformTeller {
  private weak var view: WKWebView?
  private var watching: DeviceWatch.Token?
  private var opening: SystemNotifications.Token?
  private var linking: Links.Token?

  init(view: WKWebView) {
    self.view = view
    watching = DeviceWatch.shared.onChange { [weak self] facts in self?.tell("device", "change", facts) }
    opening = SystemNotifications.shared.onOpen { [weak self] open in self?.tell("notify", "open", open) }
    linking = Links.shared.onWaiting { [weak self] in self?.tell("links", "waiting", NSNull()) }
  }

  /** Tell the page something, as its `on` hears it. */
  private func tell(_ service: String, _ event: String, _ value: Any) {
    let told: [String: Any] = ["service": service, "event": event, "value": value]
    guard let view, let data = try? JSONSerialization.data(withJSONObject: told), let json = String(data: data, encoding: .utf8) else { return }
    view.evaluateJavaScript("window.__kuraaShell && window.__kuraaShell.emit('platform', \(json))", completionHandler: nil)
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
 * Mode), each kept as last told. Told to whoever listens: the page (PlatformTeller), and the host (KuraaHost).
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
  /** The interfaces and gateways the network's path last went through, while online. */
  private var through: String?
  private var pathListeners: [UUID: () -> Void] = [:]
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
      // What it goes through now (0985): Wi-Fi to cellular, or one Wi-Fi to another, online all the while, changes none
      // of the facts, and the host's connections to the other devices are on the network that went. The interface it
      // prefers, not each one there is: a hotspot or a VPN appearing beside it is no change of network.
      let through = p.status == .satisfied
        ? (p.availableInterfaces.first.map { "\($0.type):\($0.name)" } ?? "") + "|" + p.gateways.map { "\($0)" }.joined(separator: ",")
        : nil
      DispatchQueue.main.async {
        guard let self else { return }
        self.path = (p.status == .satisfied, p.isExpensive, p.isConstrained)
        self.changed()
        if let through, let was = self.through, was != through { for fn in self.pathListeners.values { fn() } }
        if through != nil { self.through = through }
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

  /** Be told each time the network the device is on changes while it stays online (0985), while the token is kept. */
  func onPathChange(_ fn: @escaping () -> Void) -> Token {
    let token = Token { [weak self] id in DispatchQueue.main.async { self?.pathListeners[id] = nil } }
    pathListeners[token.id] = fn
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

// personOf and kuraaLink: Ids.swift, with the ids below (tested against the desktop app's, 0613 2G).

/**
 * The system's search (0391, step 3: `searchIndex`): CoreSpotlight's index of the app's own, each document given by
 * the host (its title, a line, its words), known by its `kuraa://open` link and kept with its workspace (its domain),
 * so that a workspace's are taken out together. A result chosen opens the app with that link (`opened`), followed as
 * another app's would be. Each call answered once the index has it: nil, or why not. On a phone several people are
 * signed in on at once (0479), each document is its person's: in their domain (`<person>.<workspace>`), its link saying
 * whose it is, so that one person's are taken out alone.
 */
enum SystemSearch {
  /** What a document is known by: the link that opens it, and whose it is where it is someone's (0479). */
  static func id(_ workspace: String, _ path: String, _ person: String? = nil) -> String? {
    AppleIds.document(workspace, path, person)
  }

  /** The domain a workspace's documents are kept in: their person's within it, where they are someone's (0479). */
  static func domain(_ workspace: String, _ person: String?) -> String {
    AppleIds.domain(workspace, person)
  }

  static func put(_ items: [[String: Any]], done: @escaping (String?) -> Void) {
    let searchable: [CSSearchableItem] = items.compactMap { i in
      let person = personOf(i["person"])
      guard let ws = i["workspace"] as? String, let path = i["path"] as? String, let title = i["title"] as? String, let id = id(ws, path, person) else { return nil }
      let a = CSSearchableItemAttributeSet(contentType: .text)
      a.title = title
      a.displayName = title
      a.contentDescription = i["description"] as? String
      a.textContent = i["text"] as? String
      return CSSearchableItem(uniqueIdentifier: id, domainIdentifier: domain(ws, person), attributeSet: a)
    }
    CSSearchableIndex.default().indexSearchableItems(searchable) { done($0?.localizedDescription) }
  }

  static func remove(_ workspace: String, _ paths: [String], _ person: String?, done: @escaping (String?) -> Void) {
    CSSearchableIndex.default().deleteSearchableItems(withIdentifiers: paths.compactMap { id(workspace, $0, person) }) { done($0?.localizedDescription) }
  }

  static func forget(_ workspace: String, _ person: String?, done: @escaping (String?) -> Void) {
    CSSearchableIndex.default().deleteSearchableItems(withDomainIdentifiers: [domain(workspace, person)]) { done($0?.localizedDescription) }
  }

  /** All of Kuraa's taken out; one person's alone, by their domain (0479). */
  static func clear(_ person: String?, done: @escaping (String?) -> Void) {
    guard let person else { return CSSearchableIndex.default().deleteAllSearchableItems { done($0?.localizedDescription) } }
    CSSearchableIndex.default().deleteSearchableItems(withDomainIdentifiers: [person]) { done($0?.localizedDescription) }
  }

  /** A result chosen in the system's search: its link followed. */
  static func opened(_ activity: NSUserActivity) {
    guard let id = activity.userInfo?[CSSearchableItemActivityIdentifier] as? String, let url = URL(string: id) else { return }
    Links.shared.arrived(url)
  }
}

/**
 * The system's key store (0391, step 4: `keyStore`): the Keychain's generic passwords of the app's own, each by its
 * name (`features.device-remarkable/pairing`), readable after the phone is first unlocked (the background rounds sync while it is
 * locked), and on this phone only: neither in its backups nor in iCloud's Keychain (the person's computers have their
 * credentials by 0206's sealed copies).
 */
enum KeyStore {
  static let service = "Kuraa"

  /** What the dialog says as the recovery key is given (0577): the app's words, as keystore.rs says them. */
  static let recoveryWords = "use your recovery key"

  /** Whether two secrets are the same, in a time that does not say where they differ. */
  static func same(_ a: String, _ b: String) -> Bool {
    let (x, y) = (Array(a.utf8), Array(b.utf8))
    guard x.count == y.count else { return false }
    return zip(x, y).reduce(UInt8(0)) { $0 | ($1.0 ^ $1.1) } == 0
  }

  struct Failed: LocalizedError {
    let status: OSStatus
    var errorDescription: String? { (SecCopyErrorMessageString(status, nil) as String?) ?? "The Keychain said \(status)." }
  }

  private static func query(_ name: String) -> [String: Any] {
    [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: name]
  }

  /** Whether a name is an identity's key (0454: `identity/<public key>`, alone or after a person's folder): given only by `unlock`. */
  static func isIdentity(_ name: String) -> Bool {
    let parts = name.split(separator: "/", omittingEmptySubsequences: false)
    guard parts.count >= 2, parts[parts.count - 2] == "identity" else { return false }
    let key = parts[parts.count - 1]
    return (key.count == 64 || key.count == 66) && key.allSatisfy(\.isHexDigit)
  }

  /** Whether a name is the recovery key waiting to be saved (0577: `recovery/<public key>`): given only by `unlock`, as the identity's. */
  static func isRecovery(_ name: String) -> Bool {
    let parts = name.split(separator: "/", omittingEmptySubsequences: false)
    guard parts.count >= 2, parts[parts.count - 2] == "recovery" else { return false }
    let key = parts[parts.count - 1]
    return key.count == 64 && key.allSatisfy(\.isHexDigit)
  }

  /**
   * Whether a name is one of this device's keys the app's signer holds (0743: `signing/<public key>`, `box/<public
   * key>`, alone or after a person's folder): its kind (0 signing, 1 box), never given by `get`.
   */
  static func heldKind(_ name: String) -> Int32? {
    let parts = name.split(separator: "/", omittingEmptySubsequences: false)
    guard parts.count >= 2, parts[parts.count - 1].count == 64, parts[parts.count - 1].allSatisfy(\.isHexDigit) else { return nil }
    switch parts[parts.count - 2] {
    case "signing": return 0
    case "box": return 1
    default: return nil
    }
  }

  static func get(_ name: String) throws -> String? {
    guard var data = try read(name) else { return nil }
    defer { data.resetBytes(in: 0..<data.count) }
    return String(data: data, encoding: .utf8)
  }

  private static func read(_ name: String) throws -> Data? {
    var q = query(name)
    q[kSecReturnData as String] = true
    q[kSecMatchLimit as String] = kSecMatchLimitOne
    var found: CFTypeRef?
    let status = SecItemCopyMatching(q as CFDictionary, &found)
    if status == errSecItemNotFound { return nil }
    guard status == errSecSuccess, let data = found as? Data else { throw Failed(status: status) }
    return data
  }

  /**
   * The key kept by `name` read into the app's signer (0743, step 4: signer_ios.rs), never into the host: whether it is
   * the one `publicKey` names (held then), or nil where none is kept.
   */
  static func hold(_ name: String, _ kind: Int32, _ publicKey: String) throws -> Bool? {
    guard var secret = try read(name) else { return nil }
    defer { secret.resetBytes(in: 0..<secret.count) }
    let named = Array(publicKey.utf8)
    let held = secret.withUnsafeBytes { s in
      named.withUnsafeBufferPointer { p in
        kuraa_signer_hold(kind, s.bindMemory(to: UInt8.self).baseAddress, s.count, p.baseAddress, p.count)
      }
    }
    return held == 1
  }

  /** What the dialog says of an act the host declared (0743, step 5): the signer's words, or nil where it is not one. */
  static func actWords(_ act: String) -> String? {
    let given = Array(act.utf8)
    var out = [UInt8](repeating: 0, count: 1024)
    let n = given.withUnsafeBufferPointer { a in kuraa_signer_act_words(a.baseAddress, a.count, &out, out.count) }
    return n < 0 ? nil : String(decoding: out[0..<n], as: UTF8.self)
  }

  /** The identity's key kept by `name` held by the app's signer for the act declared alone: as `hold`. */
  static func holdForAct(_ name: String, _ publicKey: String, _ act: String) throws -> Bool? {
    guard var secret = try read(name) else { return nil }
    defer { secret.resetBytes(in: 0..<secret.count) }
    let named = Array(publicKey.utf8)
    let given = Array(act.utf8)
    let held = secret.withUnsafeBytes { s in
      named.withUnsafeBufferPointer { p in
        given.withUnsafeBufferPointer { a in
          kuraa_signer_hold_for_act(s.bindMemory(to: UInt8.self).baseAddress, s.count, p.baseAddress, p.count, a.baseAddress, a.count)
        }
      }
    }
    return held == 1
  }

  /** A key made by the app's signer and kept by `prefix` and its public half, which is said. */
  static func make(_ prefix: String, _ kind: Int32) throws -> String {
    var publicKey = [UInt8](repeating: 0, count: 64)
    var kept = [UInt8](repeating: 0, count: 256)
    defer { for i in kept.indices { kept[i] = 0 } }
    let n = kuraa_signer_make(kind, &publicKey, &kept, kept.count)
    guard n > 0 else { throw KuraaError("The app's signer made no key.") }
    let named = String(decoding: publicKey, as: UTF8.self)
    var secret = Data(kept[0..<n])
    defer { secret.resetBytes(in: 0..<secret.count) }
    do {
      try set(prefix + named, secret)
    } catch {
      kuraa_signer_forget(kind, publicKey)
      throw error
    }
    return named
  }

  static func set(_ name: String, _ secret: String) throws {
    try set(name, Data(secret.utf8))
  }

  private static func set(_ name: String, _ data: Data) throws {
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
 * The person's presence (0578): before the identity's key is given from the Keychain (`keyStore.unlock`), the phone asks
 * that it is them (LocalAuthentication's device-owner check: Face ID, Touch ID, else the passcode), the dialog saying
 * what Kuraa is trying to do. A check before the read, as the desktop app's (apps/tauri presence.rs): the item has no
 * access control of its own, so items kept before need nothing done to them. Where the phone has no passcode, it cannot
 * ask: the key is given as before.
 */
enum Presence {
  enum Said { case confirmed, declined, unavailable }

  static func ask(_ reason: String, done: @escaping (Said) -> Void) {
    let context = LAContext()
    var error: NSError?
    guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error) else { return done(.unavailable) }
    let line = reason.split(whereSeparator: \.isWhitespace).joined(separator: " ")
    let said = line.isEmpty ? "use your identity" : String(line.prefix(150))
    // The context kept until it answers.
    context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: said) { ok, _ in
      withExtendedLifetime(context) { done(ok ? .confirmed : .declined) }
    }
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

  /**
   * Every one of Kuraa's taken away, those shown and those waiting (0402: someone signing out of the phone); `person`,
   * theirs alone (0479), as the centre lists them.
   */
  func clear(_ person: String? = nil) {
    let center = UNUserNotificationCenter.current()
    guard let person else {
      center.removeAllDeliveredNotifications()
      center.removeAllPendingNotificationRequests()
      return
    }
    center.getDeliveredNotifications { list in
      let theirs = list.map(\.request.identifier).filter { Self.persons($0, person) }
      if !theirs.isEmpty { center.removeDeliveredNotifications(withIdentifiers: theirs) }
    }
    center.getPendingNotificationRequests { list in
      let theirs = list.map(\.identifier).filter { Self.persons($0, person) }
      if !theirs.isEmpty { center.removePendingNotificationRequests(withIdentifiers: theirs) }
    }
  }

  /**
   * What a notification is known by in the centre: a tag's takes the last one's place, any other is its own; each its
   * person's where it is someone's (0479), so that a tag is theirs alone and theirs are taken away alone.
   */
  static func requestId(_ tag: String?, _ person: String?) -> String {
    AppleIds.notification(tag, person, unique: UUID().uuidString)
  }

  /** The one shown with this tag taken away, and one waiting (0651: sync trouble that has ended); a person's (0479). */
  func withdraw(_ tag: String, _ person: String? = nil) {
    let center = UNUserNotificationCenter.current()
    let id = Self.requestId(tag, person)
    center.removeDeliveredNotifications(withIdentifiers: [id])
    center.removePendingNotificationRequests(withIdentifiers: [id])
  }

  /** Whether a notification, by what it is known by, is this person's (requestId). */
  static func persons(_ id: String, _ person: String) -> Bool {
    AppleIds.notificationIsTheirs(id, person)
  }

  /** What a click opens, as the contract says it: `{ workspace, path?, person? }` (whose, 0479), or nil. */
  static func opened(_ said: Any?) -> [String: String]? {
    guard let o = said as? [String: Any], let workspace = o["workspace"] as? String, !workspace.isEmpty else { return nil }
    var out = ["workspace": workspace]
    if let path = o["path"] as? String, !path.isEmpty { out["path"] = path }
    if let person = personOf(o["person"]) { out["person"] = person }
    return out
  }

  /** Whether the person allows them, asked the first time (a prompt only while the app is in front). */
  func allow(done: @escaping (Bool) -> Void) {
    UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
      DispatchQueue.main.async { done(granted) }
    }
  }

  /** Shown, once allowed and while Kuraa is not in front: whether it was, on the main thread. */
  func show(_ n: [String: Any], done: @escaping (Bool) -> Void) {
    let reply = { (shown: Bool) in DispatchQueue.main.async { done(shown) } }
    guard let title = n["title"] as? String, !title.isEmpty else { return reply(false) }
    guard UIApplication.shared.applicationState != .active else { return reply(false) }
    let center = UNUserNotificationCenter.current()
    center.requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
      guard granted else { return reply(false) }
      let content = UNMutableNotificationContent()
      content.title = String(title.prefix(200))
      if let body = n["body"] as? String { content.body = String(body.prefix(1000)) }
      let tag = n["tag"] as? String
      if let tag { content.threadIdentifier = tag }
      if let open = Self.opened(n["open"]) { content.userInfo = [Self.openKey: open] }
      // A tag's takes the last one's place; any other is its own; each its person's (0479).
      let id = Self.requestId(tag, personOf(n["person"]))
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

/** The device's models (0812) run one at a time, off the main thread: the app's Rust runs them on one thread. */
enum ModelRuns {
  static let queue = DispatchQueue(label: "org.kuraa.onnx", qos: .userInitiated)
}
