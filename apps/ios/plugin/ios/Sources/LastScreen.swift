// The screen as the app was left, shown at once as it starts again (1091): a picture of its page, kept as the app goes
// to the background and shown over the web view until the page's own first screen is there (its `kuraa:start:shown`
// mark: startMarks.ts), so that the app opens on what its person was reading, not on an empty screen. The picture is
// in the app's caches (never in a backup), readable only while the phone is unlocked, and deleted once the page is there
// in front: there is one only while the app is away, and as it starts.
import UIKit
import WebKit

@MainActor
final class LastScreen: NSObject, WKScriptMessageHandler {
  /**
   * How long the picture stays at most, in seconds: a start slower than that is shown as it is, the page saying what
   * it waits for.
   */
  private static let longestS: TimeInterval = 6
  private static let handler = "kuraaShown"

  private static var file: URL { FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("last-screen.jpg") }
  /** What the picture was of: a screen of another size, or in the other of light and dark, is not shown over this one. */
  private static let kindKey = "lastScreenOf"
  private static func kind(_ size: CGSize, _ traits: UITraitCollection) -> String {
    "\(Int(size.width))x\(Int(size.height)) \(traits.userInterfaceStyle == .dark ? "dark" : "light")"
  }

  /** Keep the page as it is on the screen now. At once, as the app is about to be frozen. */
  static func keep(_ view: WKWebView) {
    forget()
    guard !view.bounds.isEmpty, view.window != nil else { return }
    let began = ProcessInfo.processInfo.systemUptime
    var drawn = false
    let picture = UIGraphicsImageRenderer(bounds: view.bounds).image { _ in
      drawn = view.drawHierarchy(in: view.bounds, afterScreenUpdates: false)
    }
    guard drawn, let jpeg = picture.jpegData(compressionQuality: 0.9) else {
      return appLog.warning("the last screen could not be kept")
    }
    do {
      try jpeg.write(to: file, options: [.atomic, .completeFileProtection])
      UserDefaults.standard.set(kind(view.bounds.size, view.traitCollection), forKey: kindKey)
      appLog.info("the last screen kept, \(jpeg.count / 1024) KB, in \(Int((ProcessInfo.processInfo.systemUptime - began) * 1000)) ms")
    } catch {
      appLog.warning("the last screen could not be kept: \(String(describing: error), privacy: .public)")
    }
  }

  /** The picture kept, deleted: the app is in front, its page there. */
  static func forget() {
    try? FileManager.default.removeItem(at: file)
  }

  /** The picture kept, over the web view until its page is there; none where none was kept, or it was of another screen. */
  static func show(over view: WKWebView) -> LastScreen? {
    let screen = UIScreen.main
    guard UserDefaults.standard.string(forKey: kindKey) == kind(screen.bounds.size, screen.traitCollection),
      let data = try? Data(contentsOf: file), let image = UIImage(data: data, scale: screen.scale) else { return nil }
    return LastScreen(image, over: view)
  }

  private var cover: UIImageView?
  private weak var view: WKWebView?

  /** Whether the picture is still over the page. */
  var over: Bool { cover != nil }

  private init(_ image: UIImage, over view: WKWebView) {
    super.init()
    self.view = view
    let cover = UIImageView(image: image)
    cover.frame = view.bounds
    cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    // Touches stop at it: what is under it is not there yet.
    cover.isUserInteractionEnabled = true
    cover.isAccessibilityElement = false
    view.addSubview(cover)
    self.cover = cover
    // Told by the page's own mark, heard in a world of the app's own, which the page's scripts do not see.
    let content = view.configuration.userContentController
    content.add(self, contentWorld: .defaultClient, name: Self.handler)
    content.addUserScript(WKUserScript(
      source: """
        new PerformanceObserver((list, watching) => {
          if (!list.getEntriesByName('kuraa:start:shown').length) return
          watching.disconnect()
          window.webkit.messageHandlers.\(Self.handler).postMessage(true)
        }).observe({ type: 'mark', buffered: true })
        """,
      injectionTime: .atDocumentStart, forMainFrameOnly: true, in: .defaultClient))
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.longestS) { [weak self] in self?.goAway(late: true) }
  }

  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    goAway()
  }

  /** The page in its place, one fading into the other: what differs between them changes softly. */
  func goAway(late: Bool = false) {
    guard let cover else { return }
    self.cover = nil
    view?.configuration.userContentController.removeScriptMessageHandler(forName: Self.handler, contentWorld: .defaultClient)
    let said = late ? "the page shown, not ready yet, in place of the last screen" : "the page in place of the last screen"
    appLog.info("\(said, privacy: .public), \(KuraaHost.sinceAppBegan) ms after the app began")
    KuraaHost.shared.tellStart(said)
    // Not where the system started the app in the background to sync (0327): kept for when its person does.
    if UIApplication.shared.applicationState != .background { Self.forget() }
    UIView.animate(withDuration: 0.15, delay: 0, options: .curveEaseOut) { cover.alpha = 0 } completion: { _ in cover.removeFromSuperview() }
  }
}
