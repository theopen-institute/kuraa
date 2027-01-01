// The notes app (0601's spike): one box to search or make a note, the notes holding what is typed below it, the chosen
// note under them. Everything shown comes from the folder, read at start; sync starts after the first frame.
//
// Sync from its Sync menu, and the window's foot: an invite link for Kuraa or another notes app to join these
// notes by, or another notes workspace joined by one (Host.swift). Its settings, for development, from its environment:
//   KURAA_NOTES_DIR      the notes (default: ~/Library/Application Support/Kuraa Notes/Notes)
//   KURAA_NOTES_DATA     its own data: its keys, apart from Kuraa's (default: … /Kuraa Notes/Data)
//   KURAA_NOTES_BUNDLES  where notes.bundle is (core/host-bare/dist); unset, the app's own (Resources/host, put
//                        there by scripts/make-app.mjs), else no sync
//   KURAA_INVITE         an invite link to a workspace, joined where the notes' folder is not there yet
//   KURAA_NOTES_JOIN     an invite link joined as Sync › Join a Workspace… joins one, once sync is up (to try it)
//   KURAA_NOTES_BACKGROUND=1  started without coming forward or taking the keys (a script's run), no hotkey either
//
// It updates itself (0872): Sparkle looks for a newer release once a day, and from Check for Updates… in the app's
// menu, where the app's Info.plist says (SUFeedURL: the appcast the release puts up, scripts/make-app.mjs), downloads
// it in the background and puts it in place when the app quits, or at once when asked. A build without a feed, run
// from the repository say, has no updater: the menu item stays dim.
import AppKit
import Carbon.HIToolbox
import Combine
import Sparkle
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
    // An app as others are, its icon in the Dock (0601 §5.8, the owner's, 2026-12-11). A scripted run neither comes
    // forward nor shows in the Dock: it never takes the keys from the app the person is typing in, nor leaves a trace.
    if env["KURAA_NOTES_BACKGROUND"] == "1" {
      NSApp.setActivationPolicy(.accessory)
    } else {
      NSApp.setActivationPolicy(.regular)
      NSApp.activate(ignoringOtherApps: true)
    }
  }
  /** Kept running with its window closed: syncing still, and brought back by its hotkey or its Dock icon. */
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

/** Whether the updater can look now (not while it looks, nor without a feed), for the menu item. */
final class UpdaterState: ObservableObject {
  @Published var canCheck = false
  init(_ updater: SPUUpdater) { updater.publisher(for: \.canCheckForUpdates).assign(to: &$canCheck) }
}

@main
struct KuraaNotesApp: App {
  @NSApplicationDelegateAdaptor(AppDelegate.self) var delegate
  // With an invite and no folder yet, the host makes the folder as it joins: the app waits for it to appear.
  @StateObject private var store = NoteStore(folder: notesFolder, make: invite == nil || FileManager.default.fileExists(atPath: notesFolder.path), cache: dataFolder.appendingPathComponent("notes.cache"))
  @StateObject private var host = NotesHost()
  // Started where the app has a feed, and not for a script's run, which no dialog of its may interrupt.
  private let updater = SPUStandardUpdaterController(startingUpdater: Bundle.main.object(forInfoDictionaryKey: "SUFeedURL") != nil && env["KURAA_NOTES_BACKGROUND"] != "1", updaterDelegate: nil, userDriverDelegate: nil)
  @StateObject private var updates: UpdaterState

  init() {
    // What it says reaches a file or a pipe line by line (the spike's measurements).
    setvbuf(stdout, nil, _IOLBF, 0)
    let updater = self.updater.updater
    _updates = StateObject(wrappedValue: UpdaterState(updater))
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
      // Below About, where Kuraa's own is (0051).
      CommandGroup(after: .appInfo) {
        Button("Check for Updates…") { updater.checkForUpdates(nil) }.disabled(!updates.canCheck)
        if let licences { Button("Licences") { NSWorkspace.shared.open(licences) } }
      }
      CommandMenu("Sync") {
        Text(host.joining ?? (bundlesFolder == nil ? "Not syncing" : host.said))
        if let when = host.syncedSaid() { Text(when) }
        if !host.notKept.isEmpty { Button(host.notKeptSaid) { host.sheet = .notKept } }
        Divider()
        Button("Invite a Device…") { host.sheet = .invite }.disabled(!host.ready)
        Button("Join a Workspace…") { host.sheet = .join }.disabled(bundlesFolder == nil || host.joining != nil)
        Divider()
        Button("Make This One of Your Devices…") { host.sheet = .yours }.disabled(!host.ready || host.whose?.vouched != false)
      }
    }
    // Settings… (⌘,, in the app's menu).
    Settings { SettingsView() }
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
      Text("From any app. Press again to put them away.")
        .foregroundStyle(.secondary)
        .fixedSize(horizontal: false, vertical: true)
    }
    .padding(20)
    .frame(width: 440)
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

/**
 * The notes over the open note, parted where the person puts the divider: a third of the height for the notes at
 * first, and the same share of it however the window is sized afterwards, kept across starts (SwiftUI's own split
 * view moved its divider with the window and its contents). Each part keeps a least height.
 */
struct ListAndNote<Notes: View, Note: View>: View {
  @AppStorage("notesShare") private var share = 1.0 / 3
  @ViewBuilder let notes: () -> Notes
  @ViewBuilder let note: () -> Note
  private let least = (notes: 120.0, note: 160.0)

  var body: some View {
    GeometryReader { geo in
      let total = geo.size.height
      let height = min(max(share * total, least.notes), max(least.notes, total - least.note))
      VStack(spacing: 0) {
        notes().frame(height: height)
        Color.clear
          .frame(height: 9)
          .overlay(Divider())
          .contentShape(Rectangle())
          .onHover { inside in inside ? NSCursor.resizeUpDown.push() : NSCursor.pop() }
          .gesture(DragGesture(minimumDistance: 1, coordinateSpace: .named("split")).onChanged { drag in
            guard total > least.notes + least.note else { return }
            share = min(max(drag.location.y, least.notes), total - least.note) / total
          })
          .padding(.vertical, -4)
        note().frame(maxWidth: .infinity, maxHeight: .infinity)
      }
      .coordinateSpace(name: "split")
    }
  }
}

struct NotesView: View {
  @ObservedObject var store: NoteStore
  @ObservedObject var host: NotesHost
  @ObservedObject private var hotkey = HotkeyChoice.shared
  @FocusState private var focus: Field?
  /** The caret asked into the note's text, and there: a state of its own, as no SwiftUI view holds the editor's focus (1078). */
  @State private var typing = false
  @Environment(\.openWindow) private var openWindow
  /** The note being given a new title, and the title typed. */
  @State private var renaming: String?
  @State private var newTitle = ""
  @State private var renameError: String?
  enum Field { case search }

  var body: some View {
    VStack(spacing: 0) {
      TextField("Search or create", text: $store.query)
        .textFieldStyle(.roundedBorder)
        .font(.title3)
        .padding(8)
        .focused($focus, equals: .search)
        .onSubmit {
          if store.openOrCreate() != nil { typing = true }
        }
        .onKeyPress(.downArrow) { move(1) }
        .onKeyPress(.upArrow) { move(-1) }
      ListAndNote {
        List(store.shown, selection: $store.selected) { note in
          HStack {
            if note.clashes { Text("⚠︎").help("Two devices changed this note differently. Open it to choose.") }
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
      } note: {
        if let file = store.selected {
          VStack(spacing: 0) {
            if let clash = Conflicts.of(store.body(file)).first {
              ClashView(clash: clash, count: Conflicts.of(store.body(file)).count) { store.edit(file, $0(store.body(file))) }
            }
            MarkdownEditor(
              text: Binding(get: { store.body(file) }, set: { store.edit(file, $0) }),
              focused: $typing,
              onEscape: { focus = .search }
            )
            .id(file)
          }
        } else {
          Text(store.query.isEmpty ? "Type to search, or a title and Return to make a note" + (hotkey.shortcut.map { "\n\n\($0.label) brings your notes forward from anywhere" } ?? "") : "Return makes “\(store.query)”")
            .multilineTextAlignment(.center)
            .foregroundStyle(.secondary)
            .padding(24)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
      }
      HStack {
        Text("\(store.shown.count) of \(store.notes.count) notes").foregroundStyle(.secondary)
        Spacer()
        Menu {
          if let when = host.syncedSaid() {
            Text(when)
            Divider()
          }
          if !host.notKept.isEmpty {
            Button(host.notKeptSaid) { host.sheet = .notKept }
            Divider()
          }
          Button("Invite a Device…") { host.sheet = .invite }.disabled(!host.ready)
          Button("Join a Workspace…") { host.sheet = .join }.disabled(bundlesFolder == nil || host.joining != nil)
          Divider()
          Button("Make This One of Your Devices…") { host.sheet = .yours }.disabled(!host.ready || host.whose?.vouched != false)
        } label: {
          // When the notes last synced, while no other device is there to sync with now (looked at again each minute).
          TimelineView(.periodic(from: .now, by: 60)) { t in
            Text(host.footSaid(now: t.date)).foregroundStyle(.secondary)
          }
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
      Text("The file is renamed too, on every device.")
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
      case .notKept: NotKeptSheet(host: host)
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
