// The notes app (0601's spike): one box to search or make a note, the notes holding what is typed below it, the chosen
// note under them. Everything shown comes from the folder, read at start; sync starts after the first frame.
//
// Sync from the menu-bar icon's menu, and the window's foot: an invite link for Kuraa or another notes app to join these
// notes by, or another notes workspace joined by one (Host.swift). Its settings, for development, from its environment:
//   KURAA_NOTES_DIR      the notes (default: ~/Library/Application Support/Kuraa Notes/Notes)
//   KURAA_NOTES_DATA     its own data: its keys, apart from Kuraa's (default: … /Kuraa Notes/Data)
//   KURAA_NOTES_BUNDLES  where notes.bundle is (packages/host-bare/dist); unset, the app's own (Resources/host, put
//                        there by scripts/make-app.mjs), else no sync
//   KURAA_INVITE         an invite link to a workspace, joined where the notes' folder is not there yet
//   KURAA_NOTES_JOIN     an invite link joined as Sync › Join a Workspace… joins one, once sync is up (to try it)
//   KURAA_NOTES_BACKGROUND=1  started without coming forward or taking the keys (a script's run), no hotkey either
import AppKit
import Carbon.HIToolbox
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
/** Where the host's bundle is: as said, else the app's own; none, and the app keeps notes without sync. */
let bundlesFolder: URL? = env["KURAA_NOTES_BUNDLES"].map { URL(fileURLWithPath: $0) }
  ?? Bundle.main.resourceURL.map { $0.appendingPathComponent("host") }.flatMap { FileManager.default.fileExists(atPath: $0.appendingPathComponent("notes.bundle").path) ? $0 : nil }

final class AppDelegate: NSObject, NSApplicationDelegate {
  var host: NotesHost?
  func applicationDidFinishLaunching(_ notification: Notification) {
    // In the menu bar, not the Dock (0601 §5.8; the made app says so in its Info.plist, LSUIElement, so that no Dock
    // icon shows even as it starts). Not brought forward where asked (scripted runs: never taking the keys from the app
    // the person is typing in).
    NSApp.setActivationPolicy(.accessory)
    if env["KURAA_NOTES_BACKGROUND"] != "1" { NSApp.activate(ignoringOtherApps: true) }
  }
  /** Kept running with its window closed: syncing still, and brought back by its hotkey or its menu-bar icon. */
  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }
  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
    if !hasVisibleWindows { showNotes() }
    return true
  }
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
  @StateObject private var store = NoteStore(folder: notesFolder, make: invite == nil || FileManager.default.fileExists(atPath: notesFolder.path), cache: dataFolder.appendingPathComponent("notes.cache"))
  @StateObject private var host = NotesHost()

  init() {
    // What it says reaches a file or a pipe line by line (the spike's measurements).
    setvbuf(stdout, nil, _IOLBF, 0)
  }

  var body: some Scene {
    Window("Notes", id: "notes") {
      NotesView(store: store, host: host)
        .onAppear {
          // Once: not again as the window is opened again.
          guard !launched else { return }
          launched = true
          delegate.host = host
          if env["KURAA_NOTES_BACKGROUND"] != "1" {
            HotkeyChoice.shared.start()
          }
          host.store = store
          let ms = Int(Date().timeIntervalSince(processStart()) * 1000)
          print("notes: first frame \(ms) ms after the process started; \(store.notes.count) notes read in \(String(format: "%.1f", store.loadMs)) ms\(store.fromCache ? " (from the cache)" : "")")
          // After the first frame: nothing shown waits for sync.
          DispatchQueue.main.async {
            if let bundlesFolder {
              host.start(folder: notesFolder, data: dataFolder, bundles: bundlesFolder, invite: invite)
              if let link = env["KURAA_NOTES_JOIN"] {
                Task {
                  do {
                    try await host.untilReady()
                    try await host.join(link)
                    print("notes: joined")
                  } catch {
                    print("notes: \(error.localizedDescription)")
                  }
                }
              }
            } else {
              print("notes: no notes.bundle (KURAA_NOTES_BUNDLES, or the app's Resources/host): not syncing")
            }
          }
        }
    }
    .defaultSize(width: 760, height: 640)
    .commands {
      CommandMenu("Sync") {
        Button("Invite a Device…") { host.sheet = .invite }.disabled(!host.ready)
        Button("Join a Workspace…") { host.sheet = .join }.disabled(bundlesFolder == nil || host.joining != nil)
        Divider()
        Button("Make This One of Your Devices…") { host.sheet = .yours }.disabled(!host.ready || host.whose?.vouched != false)
      }
    }
    // Settings… (⌘, in the window; and in the menu-bar icon's menu).
    Settings { SettingsView() }
    // Where it lives, in place of the Dock: the notes brought forward, sync, settings, quitting. Not in a scripted run.
    MenuBarExtra(isInserted: .constant(env["KURAA_NOTES_BACKGROUND"] != "1")) {
      MenuBarMenu(host: host)
    } label: {
      Image(systemName: "note.text")
    }
  }
}

/** The menu-bar icon's menu: what the Dock and the app's menu gave before. */
struct MenuBarMenu: View {
  @ObservedObject var host: NotesHost
  @ObservedObject private var hotkey = HotkeyChoice.shared

  var body: some View {
    Button("Show Notes" + (hotkey.shortcut.map { "  \($0.label)" } ?? "")) { showNotes() }
    Divider()
    Text(host.joining ?? (bundlesFolder == nil ? "Not syncing" : host.said))
    Button("Invite a Device…") { show(.invite) }.disabled(!host.ready)
    Button("Join a Workspace…") { show(.join) }.disabled(bundlesFolder == nil || host.joining != nil)
    Button("Make This One of Your Devices…") { show(.yours) }.disabled(!host.ready || host.whose?.vouched != false)
    Divider()
    SettingsLink { Text("Settings…") }
      .keyboardShortcut(",")
    Divider()
    Button("Quit Kuraa Notes") { NSApp.terminate(nil) }
      .keyboardShortcut("q")
  }

  /** One of sync's dialogs, over the notes brought forward. */
  private func show(_ sheet: SyncSheet) {
    showNotes()
    host.sheet = sheet
  }
}

/** The notes app's settings: the keys that bring the notes forward from anywhere. */
struct SettingsView: View {
  @ObservedObject private var choice = HotkeyChoice.shared
  @State private var error: String?

  var body: some View {
    Form {
      LabeledContent("Bring your notes forward:") {
        ShortcutRecorder(shortcut: choice.shortcut) { error = choice.use($0) }
      }
      if let error {
        Text(error).foregroundStyle(.red).fixedSize(horizontal: false, vertical: true)
      }
      Text("From any app. Pressed again with your notes in front, it puts them away.")
        .foregroundStyle(.secondary)
        .fixedSize(horizontal: false, vertical: true)
    }
    .padding(20)
    .frame(width: 440)
    // Opened from the menu-bar icon, an app with no Dock icon is not in front by itself.
    .onAppear { NSApp.activate(ignoringOtherApps: true) }
  }
}

/**
 * Keys chosen by typing them: the button pressed, then the keys (with ⌘, ⌃ or ⌥); Esc leaves them as they were. While
 * keys are typed, the hotkey chosen now does not act.
 */
struct ShortcutRecorder: View {
  let shortcut: Shortcut?
  let chosen: (Shortcut?) -> Void
  @State private var monitor: Any?
  @State private var refused = false

  var body: some View {
    HStack {
      Button(monitor != nil ? (refused ? "Hold ⌘, ⌃ or ⌥ too" : "Type the keys…") : shortcut?.label ?? "None") {
        monitor == nil ? record() : stop()
      }
      .frame(minWidth: 130)
      if monitor == nil {
        if shortcut != nil { Button("Clear") { chosen(nil) } }
        if shortcut != .standard { Button("Default") { chosen(.standard) } }
      }
    }
    .onDisappear { stop() }
  }

  private func record() {
    refused = false
    HotkeyChoice.shared.pause()
    monitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { e in
      if e.keyCode == UInt16(kVK_Escape) {
        stop()
        return nil
      }
      guard let s = Shortcut(e) else {
        refused = true
        NSSound.beep()
        return nil
      }
      stop(resume: false)
      chosen(s)
      return nil
    }
  }

  private func stop(resume: Bool = true) {
    if let monitor { NSEvent.removeMonitor(monitor) }
    monitor = nil
    if resume { HotkeyChoice.shared.resume() }
  }
}

struct NotesView: View {
  @ObservedObject var store: NoteStore
  @ObservedObject var host: NotesHost
  @ObservedObject private var hotkey = HotkeyChoice.shared
  @FocusState private var focus: Field?
  @Environment(\.openWindow) private var openWindow
  /** The note being given a new title, and the title typed. */
  @State private var renaming: String?
  @State private var newTitle = ""
  @State private var renameError: String?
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
            if note.clashes { Text("⚠︎").help("Two devices changed this note in ways that clash: open it to choose") }
            Text(note.title).lineLimit(1)
            Text(note.body.prefix(120).replacingOccurrences(of: "\n", with: " ")).foregroundStyle(.secondary).lineLimit(1)
            Spacer()
            Text(note.modified, format: .dateTime.day().month().hour().minute()).foregroundStyle(.secondary).font(.caption)
          }
          .tag(note.file)
          .contextMenu {
            Button("Rename…") {
              renaming = note.file
              newTitle = note.title
            }
            Button("Move to Trash") { store.delete(note.file) }
          }
        }
        .frame(minHeight: 120)
        Group {
          if let file = store.selected {
            VStack(spacing: 0) {
              if let clash = Conflicts.of(store.body(file)).first {
                ClashView(clash: clash, count: Conflicts.of(store.body(file)).count) { store.edit(file, $0(store.body(file))) }
              }
              TextEditor(text: Binding(get: { store.body(file) }, set: { store.edit(file, $0) }))
                .font(.body)
                .focused($focus, equals: .editor)
                .onKeyPress(.escape) {
                  focus = .search
                  return .handled
                }
            }
          } else {
            Text(store.query.isEmpty ? "Type to search, or a title and Return to make a note" + (hotkey.shortcut.map { "\n\n\($0.label) brings your notes forward from anywhere" } ?? "") : "Return makes “\(store.query)”")
              .multilineTextAlignment(.center)
              .foregroundStyle(.secondary)
              .frame(maxWidth: .infinity, maxHeight: .infinity)
          }
        }
        .frame(minHeight: 160)
      }
      HStack {
        Text("\(store.shown.count) of \(store.notes.count) notes").foregroundStyle(.secondary)
        Spacer()
        Menu {
          Button("Invite a Device…") { host.sheet = .invite }.disabled(!host.ready)
          Button("Join a Workspace…") { host.sheet = .join }.disabled(bundlesFolder == nil || host.joining != nil)
          Divider()
          Button("Make This One of Your Devices…") { host.sheet = .yours }.disabled(!host.ready || host.whose?.vouched != false)
        } label: {
          Text(host.joining ?? (bundlesFolder == nil ? "Not syncing" : host.said)).foregroundStyle(.secondary)
        }
        .menuStyle(.borderlessButton)
        .fixedSize()
      }
      .font(.caption)
      .padding(.horizontal, 8)
      .padding(.vertical, 4)
    }
    .onAppear {
      focus = .search
      reopenNotes = { openWindow(id: "notes") }
    }
    .onReceive(NotificationCenter.default.publisher(for: .searchNotes)) { _ in focus = .search }
    .alert("Rename note", isPresented: Binding(get: { renaming != nil }, set: { if !$0 { renaming = nil } })) {
      TextField("Title", text: $newTitle)
      Button("Rename") {
        if let file = renaming { renameError = store.rename(file, to: newTitle) }
        renaming = nil
      }
      Button("Cancel", role: .cancel) { renaming = nil }
    } message: {
      Text("Its new title is its file’s name, on every device.")
    }
    .alert("Not renamed", isPresented: Binding(get: { renameError != nil }, set: { if !$0 { renameError = nil } })) {
      Button("OK") { renameError = nil }
    } message: {
      Text(renameError ?? "")
    }
    .sheet(item: $host.sheet) { sheet in
      switch sheet {
      case .invite: InviteSheet(host: host)
      case .join: JoinSheet(host: host)
      case .yours: YoursSheet(host: host)
      }
    }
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

/** Which of sync's dialogs is up. */
enum SyncSheet: String, Identifiable {
  case invite, join, yours
  var id: String { rawValue }
}

/**
 * This app made one of its person's devices (0454): three words shown, typed in Kuraa where their identity is held
 * (Settings › You › Add a device…). Kuraa must be in these notes first (Invite a Device…), so that the notes this app's
 * own identity owned can be handed to theirs.
 */
struct YoursSheet: View {
  @ObservedObject var host: NotesHost
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text("Make this one of your devices").font(.headline)
      Text("So far these notes have an identity of their own. Made one of your devices, they are yours, as on your other devices: in Kuraa, the notes this app made are yours to share and manage. Kuraa must have joined these notes first (Sync › Invite a Device…).")
        .fixedSize(horizontal: false, vertical: true)
      switch host.asking {
      case .words(let words):
        Text("In Kuraa, on the device that holds your identity: Settings › You › Add a device…, and type these words:")
          .fixedSize(horizontal: false, vertical: true)
        Text(words)
          .font(.system(size: 26, weight: .medium, design: .rounded))
          .textSelection(.enabled)
          .frame(maxWidth: .infinity)
          .padding(.vertical, 8)
      case .done(let name):
        Text("This is one of \(name)’s devices now. Sync starts again with its new key.").foregroundStyle(.secondary)
      case .failed(let why):
        Text(why).foregroundStyle(.red).fixedSize(horizontal: false, vertical: true)
      case .starting, nil:
        ProgressView().controlSize(.small)
      }
      HStack {
        if case .failed = host.asking {
          Button("Try Again") { host.askToBeYours() }
        }
        Spacer()
        Button(isDone ? "Done" : "Close") { dismiss() }
          .keyboardShortcut(.defaultAction)
      }
    }
    .padding(20)
    .frame(width: 480)
    .onAppear { host.askToBeYours() }
    .onDisappear { host.doneAsking() }
  }

  private var isDone: Bool {
    if case .done = host.asking { return true }
    return false
  }
}

/** An invite link to these notes: for Kuraa (or another notes app) to join them by. */
struct InviteSheet: View {
  @ObservedObject var host: NotesHost
  @Environment(\.dismiss) private var dismiss
  @State private var link: String?
  @State private var error: String?
  @State private var copied = false

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text("Invite a device").font(.headline)
      Text("Give this link to the device that is to have these notes. In Kuraa: File › Add a workspace… › Join from an invite link. It lets one device in, within 24 hours.")
        .fixedSize(horizontal: false, vertical: true)
      if let link {
        HStack {
          TextField("", text: .constant(link)).textFieldStyle(.roundedBorder).font(.system(.body, design: .monospaced))
          Button(copied ? "Copied" : "Copy") {
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(link, forType: .string)
            copied = true
          }
        }
      } else if let error {
        Text(error).foregroundStyle(.red)
      } else {
        ProgressView().controlSize(.small)
      }
      HStack {
        Spacer()
        Button("Done") { dismiss() }.keyboardShortcut(.defaultAction)
      }
    }
    .padding(20)
    .frame(width: 480)
    .task {
      do { link = try await host.invite() } catch { self.error = error.localizedDescription }
    }
  }
}

/** Another notes workspace joined by an invite link, the notes here carried into it. */
struct JoinSheet: View {
  @ObservedObject var host: NotesHost
  @Environment(\.dismiss) private var dismiss
  @State private var link = ""
  @State private var error: String?

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text("Join a workspace").font(.headline)
      Text("Paste an invite link to a notes workspace, such as one this app made on another Mac. Your notes here are added to it and synced with it from then on; a copy of them as they are now is kept beside, in a folder “Notes before joining …”.")
        .fixedSize(horizontal: false, vertical: true)
      TextField("Invite link", text: $link).textFieldStyle(.roundedBorder).disabled(host.joining != nil)
      if let error { Text(error).foregroundStyle(.red).fixedSize(horizontal: false, vertical: true) }
      HStack {
        if let joining = host.joining {
          ProgressView().controlSize(.small)
          Text(joining).foregroundStyle(.secondary)
        }
        Spacer()
        Button("Cancel") { dismiss() }.keyboardShortcut(.cancelAction).disabled(host.joining != nil)
        Button("Join") {
          error = nil
          Task {
            do {
              try await host.join(link)
              dismiss()
            } catch {
              self.error = error.localizedDescription
            }
          }
        }
        .keyboardShortcut(.defaultAction)
        .disabled(link.trimmingCharacters(in: .whitespaces).isEmpty || host.joining != nil)
      }
    }
    .padding(20)
    .frame(width: 480)
  }
}
