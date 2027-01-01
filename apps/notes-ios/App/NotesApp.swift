// The notes app on an iPhone (0601 §5.9): the Mac app's notes, cache, conflicts and host (apps/notes-mac/Sources, the
// files it shares), shown the phone's way: one search field over the notes, a note opened to edit it, and sync's
// dialogs in a menu. The host runs in a Bare worklet as on the Mac, started once the first frame is up; it is
// suspended as the app goes to the background and resumed as it comes back (Host.swift).
//
// Its folders are its own, hidden as on the Mac (the owner's choice): Application Support/Notes, and /Data for its
// keys and cache. For trying it, from its environment (the Simulator's, SIMCTL_CHILD_…):
//   KURAA_NOTES_DIR, KURAA_NOTES_DATA  the notes, and its own data, elsewhere
//   KURAA_INVITE                       an invite link, joined where the notes' folder is not there yet
import QuickLook
import SwiftUI
import UIKit

let env = ProcessInfo.processInfo.environment
let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
let notesFolder = env["KURAA_NOTES_DIR"].map { URL(fileURLWithPath: $0) } ?? support.appendingPathComponent("Notes")
let dataFolder = env["KURAA_NOTES_DATA"].map { URL(fileURLWithPath: $0) } ?? support.appendingPathComponent("Data")
let invite = env["KURAA_INVITE"]
/** The host's bundle, the app's own (apps/notes-ios/build.mjs puts it there). */
let bundlesFolder: URL? = Bundle.main.resourceURL.flatMap {
  FileManager.default.fileExists(atPath: $0.appendingPathComponent("notes.bundle").path) ? $0 : nil
}

@main
struct NotesPhoneApp: App {
  @StateObject private var store = NoteStore(folder: notesFolder, make: invite == nil || FileManager.default.fileExists(atPath: notesFolder.path), cache: dataFolder.appendingPathComponent("notes.cache"))
  @StateObject private var host = NotesHost()
  @Environment(\.scenePhase) private var phase

  init() {
    setvbuf(stdout, nil, _IOLBF, 0)
  }

  var body: some Scene {
    WindowGroup {
      PhoneNotesView(store: store, host: host)
        .onAppear {
          guard !syncStarted else { return }
          print("notes: first frame; \(store.notes.count) notes read in \(String(format: "%.1f", store.loadMs)) ms\(store.fromCache ? " (from the cache)" : "")")
          // After the first frame: nothing shown waits for sync.
          DispatchQueue.main.async { startSync() }
        }
    }
    .onChange(of: phase) { _, now in
      switch now {
      case .background:
        store.writeTyped()
        store.keepCache(now: false, soon: true)
        host.toBackground()
        NotesHost.scheduleSync()
        roundForTrying()
      case .active:
        host.toForeground()
      default:
        break
      }
    }
    // Woken by the system now and then, while in the background, to sync (0327): the host started where the system
    // started the app for it, no window shown.
    .backgroundTask(.appRefresh(NotesHost.syncTask)) {
      await round()
    }
  }

  /** Sync started, once: after the first frame, or for a round where the system started the app with no window. */
  @MainActor private func startSync() {
    guard !syncStarted else { return }
    syncStarted = true
    host.store = store
    guard let bundlesFolder else { return print("notes: no notes.bundle in the app: not syncing") }
    host.start(folder: notesFolder, data: dataFolder, bundles: bundlesFolder, invite: invite)
  }

  @MainActor private func round() async {
    startSync()
    await host.syncRound()
  }

  /**
   * For trying a round where iOS starts none (the Simulator has no BGTaskScheduler): with KURAA_NOTES_ROUND_AFTER=<s>,
   * the same round `s` seconds after the app went to the background, in time it asks the system for itself.
   */
  @MainActor private func roundForTrying() {
    guard let after = ProcessInfo.processInfo.environment["KURAA_NOTES_ROUND_AFTER"].flatMap(Double.init) else { return }
    let held = UIApplication.shared.beginBackgroundTask(withName: "Notes round (trying)")
    Task {
      try? await Task.sleep(for: .seconds(after))
      startSync()
      await host.syncRound(ms: 12_000)
      UIApplication.shared.endBackgroundTask(held)
    }
  }
}

/** Whether sync was started (by the window's first frame, or a round). */
@MainActor var syncStarted = false

/**
 * The notes: a search field at the top (a title and Return makes one), the sync menu beside it, the notes it finds, a
 * note opened to edit. Coming back to the notes (by the back button or by swiping from the left edge), the search field
 * takes the keyboard; a note made by it opens with the cursor at its top and the keyboard up, a note opened from the
 * list with neither, to be read.
 */
struct PhoneNotesView: View {
  @ObservedObject var store: NoteStore
  @ObservedObject var host: NotesHost
  @State private var path: [String] = []
  /** The note just made by the search field: opened to type in at once. */
  @State private var made: String?
  @FocusState private var searching: Bool
  /** The list of licences, while it is shown. */
  @State private var reading: URL?

  var body: some View {
    NavigationStack(path: $path) {
      VStack(spacing: 0) {
        HStack(spacing: 12) {
          searchField
          syncMenu
        }
        .padding(.horizontal, 16)
        .padding(.top, 8)
        .padding(.bottom, 8)
        List(store.shown) { note in
          NavigationLink(value: note.file) {
            VStack(alignment: .leading, spacing: 2) {
              HStack {
                if note.clashes { Text("⚠︎") }
                Text(note.title).font(.headline).lineLimit(1)
              }
              Text(note.body.prefix(120).replacingOccurrences(of: "\n", with: " ")).foregroundStyle(.secondary).lineLimit(2)
            }
          }
          .swipeActions {
            Button("Delete", role: .destructive) { store.delete(note.file) }
          }
        }
        .listStyle(.plain)
      }
      .toolbar(.hidden, for: .navigationBar)
      .navigationDestination(for: String.self) { file in
        PhoneNoteEditor(store: store, file: file, typeAtOnce: file == made)
      }
      .safeAreaInset(edge: .bottom) {
        // When the notes last synced, while no other device is there to sync with now (looked at again each minute).
        TimelineView(.periodic(from: .now, by: 60)) { t in
          Text(host.footSaid(now: t.date))
        }
          .font(.caption)
          .foregroundStyle(.secondary)
          .padding(.bottom, 4)
      }
      .sheet(item: $host.sheet) { sheet in
        NavigationStack {
          Group {
            switch sheet {
            case .invite: InviteSheet(host: host)
            case .join: JoinSheet(host: host)
            case .yours: YoursSheet(host: host)
            case .notKept: NotKeptSheet(host: host)
            }
          }
        }
        .presentationDetents([.medium, .large])
      }
    }
    .quickLookPreview($reading)
    .onChange(of: path) { _, now in
      guard now.isEmpty else {
        // A note opened: the search field lets the keyboard go (the note's editor takes it where the note is new).
        searching = false
        return
      }
      made = nil
      // Back at the notes: the search field takes the keyboard, once the note's editor has let it go.
      DispatchQueue.main.async { searching = true }
    }
  }

  private var searchField: some View {
    HStack(spacing: 6) {
      Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
      TextField("Search or create", text: $store.query)
        .focused($searching)
        .submitLabel(.search)
        .onSubmit {
          guard let opened = store.openOrCreate() else { return }
          made = opened.made ? opened.file : nil
          path = [opened.file]
        }
      if !store.query.isEmpty {
        Button {
          store.query = ""
        } label: {
          Image(systemName: "xmark.circle.fill").foregroundStyle(.secondary)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Clear")
      }
    }
    .padding(.horizontal, 8)
    .frame(minHeight: 36)
    .background(Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 10))
  }

  private var syncMenu: some View {
    Menu {
      Text(host.joining ?? (bundlesFolder == nil ? "Not syncing" : host.said))
      if let when = host.syncedSaid() { Text(when) }
      if !host.notKept.isEmpty { Button(host.notKeptSaid) { host.sheet = .notKept } }
      Button("Invite a Device…") { host.sheet = .invite }.disabled(!host.ready)
      Button("Join a Workspace…") { host.sheet = .join }.disabled(bundlesFolder == nil || host.joining != nil)
      Button("Make This One of Your Devices…") { host.sheet = .yours }.disabled(!host.ready || host.whose?.vouched != false)
      if let licences { Button("Licences") { reading = licences } }
    } label: {
      Image(systemName: "line.3.horizontal")
        .font(.title3)
        .frame(width: 36, height: 36)
        .contentShape(Rectangle())
    }
    .accessibilityLabel("Sync")
  }
}

/**
 * A note, to edit: its conflicts above it, as on the Mac (ClashView). `typeAtOnce` (a note just made): the cursor at
 * its top and the keyboard up; else neither, until the note is tapped.
 */
struct PhoneNoteEditor: View {
  @ObservedObject var store: NoteStore
  let file: String
  let typeAtOnce: Bool
  @State private var typing = false

  var body: some View {
    VStack(spacing: 0) {
      if let clash = Conflicts.of(store.body(file)).first {
        ClashView(clash: clash, count: Conflicts.of(store.body(file)).count) { store.edit(file, $0(store.body(file))) }
      }
      MarkdownEditor(text: Binding(get: { store.body(file) }, set: { store.edit(file, $0) }), focused: $typing)
    }
    .onAppear {
      guard typeAtOnce else { return }
      DispatchQueue.main.async { typing = true }
    }
    .navigationTitle((file as NSString).deletingPathExtension)
    .navigationBarTitleDisplayMode(.inline)
  }
}
