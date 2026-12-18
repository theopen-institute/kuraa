// Does a plain WKWebView (what Tauri uses on macOS) expose WebGPU, and does it give an adapter?
//   swiftc -o /tmp/wkgpu wkwebview-webgpu.swift && /tmp/wkgpu
import AppKit
import WebKit

class Probe: NSObject, WKNavigationDelegate {
  let web: WKWebView
  let window: NSWindow
  override init() {
    window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 200, height: 200), styleMask: [.titled], backing: .buffered, defer: false)
    web = WKWebView(frame: window.contentView!.bounds, configuration: WKWebViewConfiguration())
    super.init()
    window.contentView!.addSubview(web)
    web.navigationDelegate = self
    web.loadHTMLString("<html><body>probe</body></html>", baseURL: URL(string: "https://localhost/"))
  }
  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    let js = """
      const out = { ua: navigator.userAgent, gpu: !!navigator.gpu, wasmSimd: WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11])), threads: typeof SharedArrayBuffer !== 'undefined', crossOriginIsolated: self.crossOriginIsolated, cores: navigator.hardwareConcurrency };
      if (navigator.gpu) {
        const a = await navigator.gpu.requestAdapter();
        out.adapter = !!a;
        if (a) { out.features = [...a.features].slice(0, 20); out.shaderF16 = a.features.has('shader-f16'); out.maxBuffer = a.limits.maxBufferSize; const d = await a.requestDevice(); out.device = !!d; }
      }
      return JSON.stringify(out);
      """
    webView.callAsyncJavaScript(js, arguments: [:], in: nil, in: .page) { result in
      switch result {
      case .success(let v): print(v)
      case .failure(let e): print("error:", e)
      }
      exit(0)
    }
  }
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let probe = Probe()
DispatchQueue.main.asyncAfter(deadline: .now() + 20) { print("timeout"); exit(1) }
app.run()
