// The notes app on an iPhone (0601 §5.9): the Mac app's notes, cache, conflicts and host (apps/notes-mac/Sources, the
// files it shares), shown the phone's way: one search field over the notes, a note opened to edit it, and sync's
// dialogs in a menu. The host runs in a Bare worklet as on the Mac, started once the first frame is up; it is
// suspended as the app goes to the background and resumed as it comes back (Host.swift).
//
// Its folders are its own, hidden as on the Mac (the owner's choice): Application Support/Notes, and /Data for its
// keys and cache. For trying it, from its environment (the Simulator's, SIMCTL_CHILD_…):
//   KURAA_NOTES_DIR, KURAA_NOTES_DATA  the notes, and its own data, elsewhere
//   KURAA_INVITE                       an invite link, joined where the notes' folder is not there yet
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
  @State private var started = false

  init() {
    setvbuf(stdout, nil, _IOLBF, 0)
  }

  var body: some Scene {
    WindowGroup {
      PhoneNotesView(store: store, host: host)
        .onAppear {
          guard !started else { return }
          started = true
          host.store = store
          print("notes: first frame; \(store.notes.count) notes read in \(String(format: "%.1f", store.loadMs)) ms\(store.fromCache ? " (from the cache)" : "")")
          // After the first frame: nothing shown waits for sync.
          DispatchQueue.main.async {
            guard let bundlesFolder else { return print("notes: no notes.bundle in the app: not syncing") }
            host.start(folder: notesFolder, data: dataFolder, bundles: bundlesFolder, invite: invite)
          }
        }
    }
    .onChange(of: phase) { _, now in
      switch now {
      case .background:
        store.writeTyped()
        store.keepCache(now: false, soon: true)
        host.toBackground()
      case .active:
        host.toForeground()
      default:
        break
      }
    }
  }
}

/** The notes: a search field (a title and Return makes one), the notes it finds, a note opened to edit. */
struct PhoneNotesView: View {
  @ObservedObject var store: NoteStore
  @ObservedObject var host: NotesHost
  @State private var path: [String] = []

  var body: some View {
    NavigationStack(path: $path) {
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
      .searchable(text: $store.query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search or create")
      .onSubmit(of: .search) {
        if let file = store.openOrCreate() { path = [file] }
      }
      .navigationTitle("Notes")
      .navigationDestination(for: String.self) { file in
        PhoneNoteEditor(store: store, file: file)
      }
      .toolbar {
        ToolbarItem(placement: .topBarTrailing) {
          Menu {
            Text(host.joining ?? (bundlesFolder == nil ? "Not syncing" : host.said))
            Button("Invite a Device…") { host.sheet = .invite }.disabled(!host.ready)
            Button("Join a Workspace…") { host.sheet = .join }.disabled(bundlesFolder == nil || host.joining != nil)
            Button("Make This One of Your Devices…") { host.sheet = .yours }.disabled(!host.ready || host.whose?.vouched != false)
          } label: {
            Image(systemName: "arrow.triangle.2.circlepath")
          }
        }
      }
      .safeAreaInset(edge: .bottom) {
        Text(host.joining ?? (bundlesFolder == nil ? "Not syncing" : host.said))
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
            }
          }
        }
        .presentationDetents([.medium, .large])
      }
    }
  }
}

/** A note, to edit: its conflicts above it, as on the Mac (ClashView). */
struct PhoneNoteEditor: View {
  @ObservedObject var store: NoteStore
  let file: String

  var body: some View {
    VStack(spacing: 0) {
      if let clash = Conflicts.of(store.body(file)).first {
        ClashView(clash: clash, count: Conflicts.of(store.body(file)).count) { store.edit(file, $0(store.body(file))) }
      }
      TextEditor(text: Binding(get: { store.body(file) }, set: { store.edit(file, $0) }))
        .padding(.horizontal, 8)
    }
    .navigationTitle((file as NSString).deletingPathExtension)
    .navigationBarTitleDisplayMode(.inline)
  }
}
