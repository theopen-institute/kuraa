// What the app offers its page of the platform's services (0369), as the desktop app does: `window.kuraaPlatform`, put
// in the page before its own scripts, with what the app gives (each service by name, at the version its side speaks)
// and one call to any of them, answered here (a WKScriptMessageHandlerWithReply, the same shape as Tauri's invoke).
// The page makes the catalog features are given from it (feature-kit's makePlatform); the contract is
// packages/feature-kit/src/platform.ts, and each service's methods here are the ones it names.
//
// Only the page's own frame, at the host's own address, is answered: nothing else is shown in this web view, as links
// elsewhere open in their own apps (Page's PageDelegate).
import UIKit
import WebKit

final class PlatformServices: NSObject, WKScriptMessageHandlerWithReply {
  /** The name the page reaches it by: `window.webkit.messageHandlers.kuraaPlatform`. */
  static let handler = "kuraaPlatform"

  /** What the app gives, each at the version its side speaks (the contract's PLATFORM_SERVICES). */
  static let report: [String: Int] = [
    // The system's spell checker (UITextChecker), for the menus the page draws itself (a table's).
    "spelling": 1,
  ]

  /** The page's side: `window.kuraaPlatform`, before the page's own scripts, in its own frame only. */
  static var script: WKUserScript {
    let report = (try? JSONSerialization.data(withJSONObject: Self.report)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
    let source = """
    (() => {
      const handler = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.\(handler);
      if (!handler) return;
      const call = (service, method, args) => handler.postMessage({ service: String(service), method: String(method), args: Array.isArray(args) ? args : [] });
      Object.defineProperty(window, 'kuraaPlatform', { value: Object.freeze({ report: Object.freeze(\(report)), call }), configurable: false, writable: false });
    })();
    """
    return WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true)
  }

  /** The page it answers: its address's host and port. */
  private let page: URL

  init(page: URL) {
    self.page = page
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
    switch (service, method) {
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
