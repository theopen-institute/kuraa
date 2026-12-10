// The notes app (0601's spike): one box to search or make a note, the notes holding what is typed below it, the chosen
// note under them. Everything shown comes from the folder, read at start; sync starts after the first frame.
//
// Its settings, for the spike, from its environment:
//   KURAA_NOTES_DIR      the notes (default: ~/Library/Application Support/Kuraa Notes/Notes)
//   KURAA_NOTES_DATA     its own data: its keys, apart from Kuraa's (default: … /Kuraa Notes/Data)
//   KURAA_NOTES_BUNDLES  packages/host-bare/dist, where notes.bundle is; unset, no sync
//   KURAA_INVITE         an invite link to a workspace, joined where the notes' folder is not there yet
import AppKit
import SwiftUI

/** When this process started, by the system's own account (so the time to the first frame includes everything). */
func processStart() -> Date {
  var info = kinfo_proc()
  var size = MemoryLayout<kinfo_proc>.stride
  var mib: [Int32] = [CTL_KERN, KERN_PROC, KERN_PROC_PID, getpid()]
  guard sysctl(&mib, 4, &info, &size, nil, 0) == 0 else { return Date() }
  let t = info.kp_proc.p_un.__p_starttime
  return Date(timeIntervalSince1970: Double(t.tv_sec) + Double(t.tv_usec) / 1e6)
}

let env = ProcessInfo.processInfo.environment
let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Kuraa Notes")
let notesFolder = env["KURAA_NOTES_DIR"].map { URL(fileURLWithPath: $0) } ?? support.appendingPathComponent("Notes")
let dataFolder = env["KURAA_NOTES_DATA"].map { URL(fileURLWithPath: $0) } ?? support.appendingPathComponent("Data")
let invite = env["KURAA_INVITE"]

final class AppDelegate: NSObject, NSApplicationDelegate {
  var host: NotesHost?
  func applicationDidFinishLaunching(_ notification: Notification) {
    NSApp.setActivationPolicy(.regular)
    NSApp.activate(ignoringOtherApps: true)
  }
  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
  /** The host saves and lets its devices go first (at most a few seconds). */
  func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
    guard let host else { return .terminateNow }
    Task { @MainActor in
      await host.close()
      try? await Task.sleep(for: .seconds(2))
      NSApp.reply(toApplicationShouldTerminate: true)
    }
    return .terminateLater
  }
}

@main
struct KuraaNotesApp: App {
  @NSApplicationDelegateAdaptor(AppDelegate.self) var delegate
  // With an invite and no folder yet, the host makes the folder as it joins: the app waits for it to appear.
  @StateObject private var store = NoteStore(folder: notesFolder, make: invite == nil || FileManager.default.fileExists(atPath: notesFolder.path))
  @StateObject private var host = NotesHost()

  init() {
    // What it says reaches a file or a pipe line by line (the spike's measurements).
    setvbuf(stdout, nil, _IOLBF, 0)
  }

  var body: some Scene {
    WindowGroup("Notes") {
      NotesView(store: store, host: host)
        .onAppear {
          delegate.host = host
          host.store = store
          let ms = Int(Date().timeIntervalSince(processStart()) * 1000)
          print("notes: first frame \(ms) ms after the process started; \(store.notes.count) notes read in \(String(format: "%.1f", store.loadMs)) ms")
          // After the first frame: nothing shown waits for sync.
          DispatchQueue.main.async {
            if let bundles = env["KURAA_NOTES_BUNDLES"] {
              host.start(folder: notesFolder, data: dataFolder, bundles: URL(fileURLWithPath: bundles), invite: invite)
            }
          }
        }
    }
    .defaultSize(width: 760, height: 640)
  }
}

struct NotesView: View {
  @ObservedObject var store: NoteStore
  @ObservedObject var host: NotesHost
  @FocusState private var focus: Field?
  enum Field { case search, editor }

  var body: some View {
    VStack(spacing: 0) {
      TextField("Search or create", text: $store.query)
        .textFieldStyle(.roundedBorder)
        .font(.title3)
        .padding(8)
        .focused($focus, equals: .search)
        .onSubmit {
          if store.openOrCreate() != nil { focus = .editor }
        }
        .onKeyPress(.downArrow) { move(1) }
        .onKeyPress(.upArrow) { move(-1) }
      VSplitView {
        List(store.shown, selection: $store.selected) { note in
          HStack {
            Text(note.title).lineLimit(1)
            Text(note.body.prefix(120).replacingOccurrences(of: "\n", with: " ")).foregroundStyle(.secondary).lineLimit(1)
            Spacer()
            Text(note.modified, format: .dateTime.day().month().hour().minute()).foregroundStyle(.secondary).font(.caption)
          }
          .tag(note.file)
          .contextMenu { Button("Move to Trash") { store.delete(note.file) } }
        }
        .frame(minHeight: 120)
        Group {
          if let file = store.selected {
            TextEditor(text: Binding(get: { store.body(file) }, set: { store.edit(file, $0) }))
              .font(.body)
              .focused($focus, equals: .editor)
              .onKeyPress(.escape) {
                focus = .search
                return .handled
              }
          } else {
            Text(store.query.isEmpty ? "Type to search, or a title and Return to make a note" : "Return makes “\(store.query)”")
              .foregroundStyle(.secondary)
              .frame(maxWidth: .infinity, maxHeight: .infinity)
          }
        }
        .frame(minHeight: 160)
      }
      HStack {
        Text("\(store.shown.count) of \(store.notes.count) notes").foregroundStyle(.secondary)
        Spacer()
        Text(host.said).foregroundStyle(.secondary)
      }
      .font(.caption)
      .padding(.horizontal, 8)
      .padding(.vertical, 4)
    }
    .onAppear { focus = .search }
    .background(
      Button("") { focus = .search }.keyboardShortcut("l", modifiers: .command).hidden()
    )
  }

  private func move(_ by: Int) -> KeyPress.Result {
    guard !store.shown.isEmpty else { return .ignored }
    let i = store.shown.firstIndex { $0.file == store.selected } ?? (by > 0 ? -1 : store.shown.count)
    store.selected = store.shown[max(0, min(store.shown.count - 1, i + by))].file
    return .handled
  }
}
