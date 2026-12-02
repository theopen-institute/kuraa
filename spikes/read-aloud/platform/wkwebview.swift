// Web Speech API in a real WKWebView (the system WebKit that Tauri's desktop app uses),
// hosted offscreen by a tiny AppKit process. Runs webspeech-page.js and prints its report.
// Run: swift wkwebview.swift > out.json
import AppKit
import Foundation
import WebKit

let here = URL(fileURLWithPath: CommandLine.arguments[0]).deletingLastPathComponent()
let probe = try! String(contentsOf: here.appendingPathComponent("webspeech-page.js"), encoding: .utf8)
let texts: [[String: String]] = [
  ["voiceURI": "com.apple.voice.premium.en-US.Ava", "lang": "en-US", "text": "Dr. Smith walked 3.5 km in 1999 — and then, quite suddenly, he stopped. See https://example.com/a/b?q=1 for details!"],
  ["voiceURI": "com.apple.voice.compact.en-US.Samantha", "lang": "en-US", "text": "The quick brown fox jumps over the lazy dog. Then it slept."],
  ["voiceURI": "com.apple.voice.super-compact.de-DE.Anna", "lang": "de-DE", "text": "Der Bär läuft über die Straße. Es kostet 3,50 €, nicht wahr?"],
]

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)

final class Loader: NSObject, WKNavigationDelegate {
  var loaded = false
  func webView(_ w: WKWebView, didFinish n: WKNavigation!) { loaded = true }
}
let config = WKWebViewConfiguration()
let web = WKWebView(frame: NSRect(x: 0, y: 0, width: 400, height: 300), configuration: config)
let window = NSWindow(contentRect: NSRect(x: -2000, y: -2000, width: 400, height: 300), styleMask: [.borderless], backing: .buffered, defer: false)
window.contentView = web
window.orderBack(nil)  // offscreen; WebKit throttles views that are never in a window
let loader = Loader()
web.navigationDelegate = loader
web.loadHTMLString("<!doctype html><title>speech</title><p>speech probe</p><script>\(probe)</script>", baseURL: URL(string: "https://localhost/"))

var finished = false
func run() {
  web.callAsyncJavaScript("return await webSpeechProbe({ texts, volume: 0 })", arguments: ["texts": texts], in: nil, in: .page) { result in
    switch result {
    case .success(let value):
      let data = try! JSONSerialization.data(withJSONObject: value, options: [.prettyPrinted, .sortedKeys])
      print(String(data: data, encoding: .utf8)!)
    case .failure(let error):
      print("{\"error\": \"\(error)\"}")
    }
    finished = true
  }
}
let deadline = Date().addingTimeInterval(120)
var started = false
while !finished && Date() < deadline {
  RunLoop.main.run(until: Date().addingTimeInterval(0.02))
  if loader.loaded && !started { started = true; run() }
}
if !finished { print("{\"error\": \"timeout\"}") }
