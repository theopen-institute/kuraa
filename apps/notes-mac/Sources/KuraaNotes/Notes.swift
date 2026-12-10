// The notes (0600): a folder of text files, one note each, its title the file's name. Read whole into memory at start,
// searched there as each key is typed, written back a moment after typing stops, and read again where the folder changes
// under it (the host writing what other devices made).
import CoreServices
import Foundation

struct Note: Identifiable, Equatable {
  /** The file's name, which is also its title with its extension. */
  var file: String
  var body: String
  var modified: Date
  var id: String { file }
  var title: String { (file as NSString).deletingPathExtension }
  /** Title and text folded (case and accents), for searching. */
  var folded: String

  init(file: String, body: String, modified: Date) {
    self.file = file
    self.body = body
    self.modified = modified
    self.folded = Note.fold("\((file as NSString).deletingPathExtension)\n\(body)")
  }

  static func fold(_ s: String) -> String { s.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil) }
}

@MainActor
final class NoteStore: ObservableObject {
  let folder: URL
  @Published private(set) var notes: [Note] = []
  @Published var query = "" { didSet { refilter() } }
  @Published private(set) var shown: [Note] = []
  @Published var selected: String?
  /** How long reading the folder took, and how many notes it held (said once the window is up). */
  private(set) var loadMs = 0.0

  /** What this app last read from or wrote to each file: a change on disk that differs is another device's. */
  private var known: [String: String] = [:]
  private var pending: [String: DispatchWorkItem] = [:]
  private var stream: FSEventStreamRef?
  nonisolated static let kinds: Set<String> = ["md", "txt", "markdown"]

  /** `make`: the folder made where it is not there (not while the host is to join a workspace into it). */
  init(folder: URL, make: Bool) {
    self.folder = folder.standardizedFileURL
    let start = Date()
    if make { try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true) }
    try? FileManager.default.createDirectory(at: folder.deletingLastPathComponent(), withIntermediateDirectories: true)
    notes = Self.read(folder)
    for n in notes { known[n.file] = n.body }
    loadMs = Date().timeIntervalSince(start) * 1000
    refilter()
    watch()
  }

  /** Every note in the folder (not in its folders, nor hidden files), newest first. */
  nonisolated static func read(_ folder: URL) -> [Note] {
    let files = ((try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.contentModificationDateKey], options: [.skipsHiddenFiles, .skipsSubdirectoryDescendants])) ?? [])
      .filter { kinds.contains($0.pathExtension.lowercased()) }
    // Read and folded on every core: each slot written by one iteration alone.
    let slots = UnsafeMutableBufferPointer<Note?>.allocate(capacity: files.count)
    slots.initialize(repeating: nil)
    defer { slots.deallocate() }
    DispatchQueue.concurrentPerform(iterations: files.count) { i in
      let url = files[i]
      guard let body = try? String(contentsOf: url, encoding: .utf8) else { return }
      let modified = (try? url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
      slots[i] = Note(file: url.lastPathComponent, body: body, modified: modified)
    }
    return slots.compactMap { $0 }.sorted { $0.modified > $1.modified }
  }

  /** Notes holding every word typed, in title or text. */
  private func refilter() {
    let words = Note.fold(query).split(whereSeparator: \.isWhitespace).map(String.init)
    shown = words.isEmpty ? notes : notes.filter { n in words.allSatisfy { n.folded.contains($0) } }
    if let s = selected, !shown.contains(where: { $0.file == s }) { selected = nil }
    if selected == nil, !query.isEmpty { selected = shown.first(where: { $0.title.compare(query, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame })?.file }
  }

  /** The search box's Return: the note of that title, made where there is none. */
  func openOrCreate() -> String? {
    let title = query.trimmingCharacters(in: .whitespacesAndNewlines)
    if let s = selected { return s }
    guard !title.isEmpty else { return nil }
    if let hit = notes.first(where: { $0.title.compare(title, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame }) {
      selected = hit.file
      return hit.file
    }
    let file = "\(title.replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-")).md"
    let note = Note(file: file, body: "", modified: Date())
    notes.insert(note, at: 0)
    write(file, "")
    refilter()
    selected = file
    return file
  }

  func body(_ file: String) -> String { notes.first { $0.file == file }?.body ?? "" }

  /** A note typed in: kept at once, written a moment after typing stops. */
  func edit(_ file: String, _ body: String) {
    guard let i = notes.firstIndex(where: { $0.file == file }), notes[i].body != body else { return }
    notes[i] = Note(file: file, body: body, modified: Date())
    if i != 0 { notes.insert(notes.remove(at: i), at: 0) }
    refilter()
    pending[file]?.cancel()
    let work = DispatchWorkItem { [weak self] in self?.write(file, body) }
    pending[file] = work
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.4, execute: work)
  }

  func delete(_ file: String) {
    pending[file]?.cancel()
    notes.removeAll { $0.file == file }
    known[file] = nil
    try? FileManager.default.trashItem(at: folder.appendingPathComponent(file), resultingItemURL: nil)
    refilter()
  }

  /** Written whole, by a file renamed over it. */
  private func write(_ file: String, _ body: String) {
    pending[file] = nil
    let url = folder.appendingPathComponent(file)
    // Another device's change come in since this app last read or wrote it: the spike says so and writes over it (0600:
    // a merge of the two is a step to come; the host's history keeps theirs).
    if let disk = try? String(contentsOf: url, encoding: .utf8), let was = known[file], disk != was {
      print("notes: \(file) changed on disk while typed in here: written over (theirs is in the history)")
    }
    do {
      try body.write(to: url, atomically: true, encoding: .utf8)
      known[file] = body
    } catch {
      print("notes: could not write \(file): \(error)")
    }
  }

  // MARK: the folder watched (FSEvents)

  /**
   * The folder above the notes watched, so that the notes' folder is seen when the host makes it (joining); only the
   * files the system names as changed are read again, and only notes (a file of the notes' folder itself).
   */
  private func watch() {
    var context = FSEventStreamContext(version: 0, info: Unmanaged.passUnretained(self).toOpaque(), retain: nil, release: nil, copyDescription: nil)
    let callback: FSEventStreamCallback = { _, info, count, paths, _, _ in
      guard let info else { return }
      let store = Unmanaged<NoteStore>.fromOpaque(info).takeUnretainedValue()
      let list = Unmanaged<CFArray>.fromOpaque(paths).takeUnretainedValue() as? [String] ?? []
      MainActor.assumeIsolated { store.changedOnDisk(Array(list.prefix(count))) }
    }
    let flags = kFSEventStreamCreateFlagFileEvents | kFSEventStreamCreateFlagNoDefer | kFSEventStreamCreateFlagUseCFTypes
    guard let s = FSEventStreamCreate(nil, callback, &context, [folder.deletingLastPathComponent().path] as CFArray, FSEventStreamEventId(kFSEventStreamEventIdSinceNow), 0.1, UInt32(flags)) else { return }
    FSEventStreamSetDispatchQueue(s, DispatchQueue.main)
    FSEventStreamStart(s)
    stream = s
  }

  /** Files changed: each note among them read again where it differs from what this app knows (new, changed, gone). */
  private func changedOnDisk(_ paths: [String]) {
    let top = folder.resolvingSymlinksInPath().path
    var files = Set<String>()
    for p in paths {
      let url = URL(fileURLWithPath: p).resolvingSymlinksInPath()
      // The notes' folder itself (made by the host as it joins): everything in it.
      if url.path == top { files.formUnion(Self.read(folder).map(\.file)); files.formUnion(notes.map(\.file)); continue }
      guard url.deletingLastPathComponent().path == top, Self.kinds.contains(url.pathExtension.lowercased()), !url.lastPathComponent.hasPrefix(".") else { continue }
      files.insert(url.lastPathComponent)
    }
    var changed = false
    for file in files where pending[file] == nil {
      let url = folder.appendingPathComponent(file)
      if let body = try? String(contentsOf: url, encoding: .utf8) {
        guard known[file] != body else { continue }
        let modified = (try? url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? Date()
        notes.removeAll { $0.file == file }
        notes.append(Note(file: file, body: body, modified: modified))
        known[file] = body
        changed = true
      } else if !FileManager.default.fileExists(atPath: url.path), known[file] != nil || notes.contains(where: { $0.file == file }) {
        notes.removeAll { $0.file == file }
        known[file] = nil
        changed = true
      }
    }
    guard changed else { return }
    notes.sort { $0.modified > $1.modified }
    refilter()
  }
}
