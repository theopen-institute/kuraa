// Opens a URL in a plain WKWebView (as Tauri does on macOS) and prints what the page posts to
// window.webkit.messageHandlers.log until it posts {"done":true}.
//   swiftc -o /tmp/wkrun wkrun.swift && /tmp/wkrun 'http://127.0.0.1:8765/index.html?configs=webgpu:fp32'
import AppKit
import WebKit

class Runner: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
  let web: WKWebView
  let window: NSWindow
  init(url: URL) {
    window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 300, height: 200), styleMask: [.titled], backing: .buffered, defer: false)
    let config = WKWebViewConfiguration()
    web = WKWebView(frame: window.contentView!.bounds, configuration: config)
    super.init()
    config.userContentController.add(self, name: "log")
    window.contentView!.addSubview(web)
    web.navigationDelegate = self
    // A never-shown WKWebView is a hidden page: WebKit throttles it, and WebGPU inference stalled
    // there at 0% CPU. Show the window, nearly transparent, so the page counts as visible.
    if ProcessInfo.processInfo.environment["WKRUN_SHOW"] != nil {
      window.alphaValue = 0.05
      window.setFrameOrigin(NSPoint(x: 0, y: 0))
      window.orderFrontRegardless()
    }
    web.load(URLRequest(url: url))
  }
  func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
    let s = "\(m.body)"
    print(s)
    fflush(stdout)
    if s.contains("\"done\":true") { exit(0) }
  }
  func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { print("fail:", e); exit(1) }
  func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { print("fail:", e); exit(1) }
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let runner = Runner(url: URL(string: CommandLine.arguments[1])!)
DispatchQueue.main.asyncAfter(deadline: .now() + 900) { print("timeout"); exit(1) }
app.run()
