// Kuraa on iOS (0221's step 8, 0275): the host in a Bare worklet (bare-kit), as the desktop app runs it in Node; its
// page in a web view, as a computer's browser shows it. The host says where its page is, and its access code, on Bare's
// channel to it (packages/host-bare/src/phone.ts); until then, that it is starting.
import BareKit
import SwiftUI
import WebKit

@main
struct KuraaApp: App {
  @StateObject private var host = KuraaHost()

  var body: some Scene {
    WindowGroup {
      Group {
        if let page = host.page {
          Page(url: page).ignoresSafeArea(.container, edges: .bottom)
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
      .task { await host.start() }
    }
  }
}

/** The host: started once, in a worklet of its own, with its folders and what it carries; its page, once it says it. */
@MainActor
final class KuraaHost: ObservableObject {
  @Published var page: URL?
  @Published var failed: String?
  private var worklet: Worklet?
  private var ipc: IPC?

  func start() async {
    guard worklet == nil else { return }
    do {
      let files = FileManager.default
      // Your identity, keys and settings: the app's own, never shown in the Files app.
      let app = files.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Kuraa")
      // Workspaces: in Documents, which the Files app shows.
      let documents = files.urls(for: .documentDirectory, in: .userDomainMask)[0]
      try files.createDirectory(at: app, withIntermediateDirectories: true)
      guard let resources = Bundle.main.resourceURL else { throw KuraaError("the app's resources are not there") }
      let worklet = try Worklet()
      let ipc = try IPC(worklet: worklet)
      try worklet.start(resources.appendingPathComponent("host.bundle"), arguments: [
        "KURAA_GIT=libgit2-alone",
        "KURAA_GIT_WORKER=\(resources.appendingPathComponent("git-worker.bundle").path)",
        "KURAA_APP_DIR=\(app.path)",
        "KURAA_WORKSPACES_DIR=\(documents.path)",
        "KURAA_WEB_DIR=\(resources.appendingPathComponent("web").path)",
      ] + CommandLine.arguments.dropFirst().filter { $0.hasPrefix("KURAA_") && $0.contains("=") })
      // (And any NAME=value it was launched with: trying it from a computer, KURAA_BOOTSTRAP or KURAA_HOST_TOKEN, say.)
      self.worklet = worklet
      self.ipc = ipc
      // What the host says, a JSON object a line: where its page is and its access code, or why it could not start.
      var said = Data()
      for await data in ipc {
        said.append(data)
        while let end = said.firstIndex(of: 10) {
          let line = said[said.startIndex..<end]
          said = Data(said[said.index(after: end)...])
          heard(line)
        }
      }
    } catch {
      failed = "\(error)"
    }
  }

  private func heard(_ line: Data) {
    guard let told = try? JSONSerialization.jsonObject(with: line) as? [String: Any] else { return }
    if let why = told["failed"] as? String {
      failed = why
    } else if let url = told["url"] as? String, let token = told["token"] as? String {
      page = URL(string: "\(url)/?token=\(token)")
    }
  }
}

struct KuraaError: Error, CustomStringConvertible {
  let description: String
  init(_ description: String) { self.description = description }
}

/** The page, as a browser shows it. */
struct Page: UIViewRepresentable {
  let url: URL

  func makeUIView(context: Context) -> WKWebView {
    let view = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
    view.allowsBackForwardNavigationGestures = false
    view.load(URLRequest(url: url))
    return view
  }

  func updateUIView(_ view: WKWebView, context: Context) {}
}
