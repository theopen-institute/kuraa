// The notes (0601): a folder of text files, one note each, its title the file's name. Read whole into memory at start
// (from a cache of them where there is one, NoteCache.swift), searched there as each key is typed, written back a
// moment after typing stops, and read again where the folder changes under it (the host writing what other devices
// made).
#if os(macOS)
import AppKit
import CoreServices
#else
import UIKit
#endif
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
  /** Whether it keeps edits of two devices that clash (Conflicts.swift): marked in the list. */
  var clashes: Bool { body.contains(".conflict") && !Conflicts.of(body).isEmpty }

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
  @Published private(set) var notes: [Note] = [] { didSet { cacheChanged() } }
  /** The notes as last known, kept in one file (NoteCache, 0601 §5.4); nil: none kept. */
  private let cacheFile: URL?
  /** Whether the notes changed since the cache was last written, and the write that will follow. */
  private var cacheStale = false
  private var cacheWrite: DispatchWorkItem?
  /** Counted up as the folder is read again whole (reload): a check begun before it is not applied after. */
  private var generation = 0
  /** Whether the notes shown came from the cache, not yet checked against the folder. */
  private(set) var fromCache = false
  @Published var query = "" { didSet { refilter() } }
  @Published private(set) var shown: [Note] = []
  @Published var selected: String?
  /** How long reading the folder took, and how many notes it held (said once the window is up). */
  private(set) var loadMs = 0.0

  /**
   * What the text typed here is based on, for each file: what this app last read of it or had written. A change on
   * disk that differs is another device's; a save sends it as its base, so the host merges where the file has moved on.
   */
  private var known: [String: String] = [:]
  private var pending: [String: DispatchWorkItem] = [:]
  /** Saves the host is writing, by file: the text sent. One at a time for a file; a later one waits for it. */
  private var saving: [String: String] = [:]
  private var waiting: Set<String> = []
  /**
   * Saving through the host (once it is up): the file, its base, its text. The host writes it, never over what came
   * meanwhile (NotesHost.save: merged with it), and answers with what it wrote (`saved`). Unset, the app writes itself.
   */
  var saver: ((_ file: String, _ base: String?, _ text: String) -> Void)?
  #if os(macOS)
  private var stream: FSEventStreamRef?
  #endif
  nonisolated static let kinds: Set<String> = ["md", "txt", "markdown"]

  /**
   * `make`: the folder made where it is not there (not while the host is to join a workspace into it). `cache`: where
   * the notes are kept as last known, read in place of the folder where it is there and of this folder, then checked
   * against the folder apart from the window.
   */
  init(folder: URL, make: Bool, cache: URL? = nil) {
    self.folder = folder.standardizedFileURL
    cacheFile = cache
    let start = Date()
    if make { try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true) }
    try? FileManager.default.createDirectory(at: folder.deletingLastPathComponent(), withIntermediateDirectories: true)
    let exists = FileManager.default.fileExists(atPath: self.folder.path)
    if exists, let cache, let kept = NoteCache.read(cache, folder: self.folder) {
      notes = kept
      fromCache = true
    } else {
      notes = Self.read(self.folder)
    }
    for n in notes { known[n.file] = n.body }
    loadMs = Date().timeIntervalSince(start) * 1000
    refilter()
    watch()
    // From the cache: checked against the folder, apart from the window. Read from the folder: kept soon, for the next
    // start (didSet is not called in init).
    if fromCache {
      checkAgainstDisk()
    } else {
      cacheChanged()
    }
    // Kept as the app goes behind others (put away by its hotkey; a phone's, to the background), and as it quits.
    let center = NotificationCenter.default
    #if os(macOS)
    let away = NSApplication.didResignActiveNotification, quitting = NSApplication.willTerminateNotification
    #else
    let away = UIApplication.didEnterBackgroundNotification, quitting = UIApplication.willTerminateNotification
    #endif
    center.addObserver(forName: away, object: nil, queue: .main) { [weak self] _ in
      MainActor.assumeIsolated { self?.keepCache(now: false, soon: true) }
    }
    center.addObserver(forName: quitting, object: nil, queue: .main) { [weak self] _ in
      MainActor.assumeIsolated { self?.keepCache(now: true) }
    }
  }

  // MARK: the cache (0601 §5.4)

  /** Where the cache is written, one write at a time, in order. */
  private static let cacheQueue = DispatchQueue(label: "notes.cache", qos: .utility)

  private func cacheChanged() {
    guard cacheFile != nil else { return }
    cacheStale = true
    keepCache(now: false)
  }

  /**
   * The cache written where the notes changed since it was: `now` (quitting) before this returns; `soon`, at once apart
   * from the window; else within 30 s of the first change, so that typing writes it now and then, not at each key.
   */
  func keepCache(now: Bool, soon: Bool = false) {
    guard let cacheFile, cacheStale else { return }
    let write = { [folder] (notes: [Note]) in Self.cacheQueue.async { NoteCache.write(notes, to: cacheFile, folder: folder) } }
    if now || soon {
      cacheWrite?.cancel()
      cacheWrite = nil
      cacheStale = false
      if now {
        let notes = notes, folder = folder
        Self.cacheQueue.sync { NoteCache.write(notes, to: cacheFile, folder: folder) }
      } else {
        write(notes)
      }
      return
    }
    guard cacheWrite == nil else { return }
    let work = DispatchWorkItem { [weak self] in
      guard let self else { return }
      self.cacheWrite = nil
      guard self.cacheStale else { return }
      self.cacheStale = false
      write(self.notes)
    }
    cacheWrite = work
    DispatchQueue.main.asyncAfter(deadline: .now() + 30, execute: work)
  }

  /**
   * The notes shown from the cache checked against the folder, apart from the window: each note whose file's date or
   * size differs read again (where nothing is typed in it, as changedOnDisk does), a note whose file is gone let go, a
   * note new to the folder added. Where the folder cannot be listed, nothing is let go.
   */
  private func checkAgainstDisk() {
    let folder = folder
    let began = generation
    let kept = Dictionary(notes.map { ($0.file, (modified: $0.modified, size: $0.body.utf8.count)) }, uniquingKeysWith: { a, _ in a })
    DispatchQueue.global(qos: .userInitiated).async {
      let keys: [URLResourceKey] = [.contentModificationDateKey, .fileSizeKey]
      guard let urls = try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: keys, options: [.skipsHiddenFiles, .skipsSubdirectoryDescendants]) else { return }
      var differ: [URL] = []
      var there = Set<String>()
      for url in urls where Self.kinds.contains(url.pathExtension.lowercased()) {
        there.insert(url.lastPathComponent)
        let v = try? url.resourceValues(forKeys: Set(keys))
        if let k = kept[url.lastPathComponent], v?.contentModificationDate == k.modified, v?.fileSize == k.size { continue }
        differ.append(url)
      }
      let read = Self.read(files: differ)
      let gone = kept.keys.filter { !there.contains($0) }
      DispatchQueue.main.async {
        MainActor.assumeIsolated { if self.generation == began { self.checked(read, gone: gone) } }
      }
    }
  }

  private func checked(_ read: [Note], gone: [String]) {
    fromCache = false
    defer { print("notes: checked against the folder: \(read.count) read again, \(gone.count) gone") }
    let typed = { (file: String) in self.pending[file] != nil || self.saving[file] != nil || self.waiting.contains(file) }
    var changed = false
    for n in read where !typed(n.file) {
      guard let i = notes.firstIndex(where: { $0.file == n.file }) else {
        notes.append(n)
        known[n.file] = n.body
        changed = true
        continue
      }
      // Its text as known, its date not (written here since): the file's date kept, so the next start finds it alike.
      if notes[i].body == n.body, known[n.file] == n.body {
        if notes[i].modified != n.modified { notes[i].modified = n.modified; changed = true }
        continue
      }
      guard known[n.file] != n.body else { continue }
      notes[i] = n
      known[n.file] = n.body
      changed = true
    }
    for file in gone where !typed(file) && !FileManager.default.fileExists(atPath: folder.appendingPathComponent(file).path) {
      notes.removeAll { $0.file == file }
      known[file] = nil
      changed = true
    }
    guard changed else { return }
    notes.sort { $0.modified > $1.modified }
    refilter()
  }

  /** Every note in the folder (not in its folders, nor hidden files), newest first. */
  nonisolated static func read(_ folder: URL) -> [Note] {
    let files = ((try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.contentModificationDateKey], options: [.skipsHiddenFiles, .skipsSubdirectoryDescendants])) ?? [])
      .filter { kinds.contains($0.pathExtension.lowercased()) }
    return read(files: files)
  }

  /** These notes' files read, newest first. */
  nonisolated static func read(files: [URL]) -> [Note] {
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

  /** The search box's Return: the note of that title, made where there is none (`made`). */
  func openOrCreate() -> (file: String, made: Bool)? {
    let title = query.trimmingCharacters(in: .whitespacesAndNewlines)
    if let s = selected { return (s, false) }
    guard !title.isEmpty else { return nil }
    if let hit = notes.first(where: { $0.title.compare(title, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame }) {
      selected = hit.file
      return (hit.file, false)
    }
    let file = Self.fileName(title)
    let note = Note(file: file, body: "", modified: Date())
    notes.insert(note, at: 0)
    write(file, "")
    refilter()
    selected = file
    return (file, true)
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

  /** A note's file name for a title: as typed, less what a file name cannot hold. */
  nonisolated static func fileName(_ title: String, ext: String = "md") -> String {
    "\(title.replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-")).\(ext)"
  }

  /**
   * A note given another title: its file renamed (committed by the host as a rename, and so on every device), what is
   * typed in it saved under its new name. Why not, in words, where it cannot be: no title, one another note has, or a
   * save of it still being written.
   */
  func rename(_ file: String, to title: String) -> String? {
    let title = title.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !title.isEmpty, !title.hasPrefix(".") else { return "A title is needed." }
    let to = Self.fileName(title, ext: (file as NSString).pathExtension.isEmpty ? "md" : (file as NSString).pathExtension)
    guard to != file else { return nil }
    let caseOnly = to.compare(file, options: [.caseInsensitive]) == .orderedSame
    if !caseOnly, notes.contains(where: { $0.title.compare(title, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame }) {
      return "A note “\(title)” is there already."
    }
    guard saving[file] == nil, !waiting.contains(file) else { return "It is being saved: try again in a moment." }
    let typed = pending[file] != nil
    pending[file]?.cancel()
    pending[file] = nil
    let fm = FileManager.default
    let from = folder.appendingPathComponent(file), dest = folder.appendingPathComponent(to)
    do {
      if fm.fileExists(atPath: from.path) {
        // A change of case alone, on a disk that ignores case: by way of another name.
        if caseOnly {
          let between = folder.appendingPathComponent(".\(UUID().uuidString).renaming")
          try fm.moveItem(at: from, to: between)
          try fm.moveItem(at: between, to: dest)
        } else {
          try fm.moveItem(at: from, to: dest)
        }
      }
    } catch {
      return "It could not be renamed: \(error.localizedDescription)"
    }
    let body = body(file)
    known[to] = known.removeValue(forKey: file)
    notes.removeAll { $0.file == file }
    notes.insert(Note(file: to, body: body, modified: Date()), at: 0)
    if typed || known[to] != body { write(to, body) }
    refilter()
    selected = to
    return nil
  }

  /**
   * Written: through the host where it is up, which merges with what came since `known` (never written over, 0037);
   * else whole, by a file renamed over it (no host, so no other device writes here).
   */
  private func write(_ file: String, _ body: String) {
    pending[file] = nil
    if let saver {
      // One save of a file at a time: the next, of what is typed then, once this one is answered.
      guard saving[file] == nil else { waiting.insert(file); return }
      saving[file] = body
      saver(file, known[file], body)
      return
    }
    do {
      try body.write(to: folder.appendingPathComponent(file), atomically: true, encoding: .utf8)
      known[file] = body
    } catch {
      print("notes: could not write \(file): \(error)")
    }
  }

  /**
   * The host wrote a save: `written`, merged with what came meanwhile where the file had changed. Shown where nothing was
   * typed since; else what is typed now stays, based on what was sent, so that the next save merges it with `written`.
   */
  func saved(_ file: String, _ written: String) {
    guard let sent = saving.removeValue(forKey: file) else { return }
    if pending[file] == nil, !waiting.contains(file), let i = notes.firstIndex(where: { $0.file == file }), notes[i].body == sent {
      known[file] = written
      if written != sent {
        notes[i] = Note(file: file, body: written, modified: Date())
        refilter()
      }
    } else {
      known[file] = sent
    }
    if waiting.remove(file) != nil { write(file, body(file)) }
    // What another device made, come while this was being saved (its change on disk passed over meanwhile): read now.
    changedOnDisk([folder.appendingPathComponent(file).path])
  }

  /**
   * The host could not write a save: kept here as typed, and tried again in a moment (or with the next edit); pending
   * meanwhile, so that nothing read from the disk takes its place.
   */
  func saveFailed(_ file: String, _ error: String) {
    saving[file] = nil
    waiting.remove(file)
    print("notes: could not save \(file): \(error)")
    guard pending[file] == nil else { return }
    let work = DispatchWorkItem { [weak self] in
      guard let self else { return }
      self.write(file, self.body(file))
    }
    pending[file] = work
    DispatchQueue.main.asyncAfter(deadline: .now() + 2, execute: work)
  }

  /** What is typed and waiting written now, as it would be in a moment (a phone's app going to the background). */
  func writeTyped() {
    for (file, work) in pending {
      work.cancel()
      write(file, body(file))
    }
  }

  /** Everything typed written now, by the app itself, not through the host (it is about to stop: joining). */
  func writeEverything() {
    saver = nil
    let typed = Array(pending.keys)
    for file in typed {
      pending[file]?.cancel()
      write(file, body(file))
    }
  }

  /** The folder read again from the start (its notes swapped under the app: joining another workspace). */
  func reload() {
    generation += 1
    fromCache = false
    for work in pending.values { work.cancel() }
    pending = [:]
    saving = [:]
    waiting = []
    notes = Self.read(folder)
    known = Dictionary(notes.map { ($0.file, $0.body) }, uniquingKeysWith: { a, _ in a })
    refilter()
  }

  /** The host gone: the app writes itself again, and what it was writing is written now. */
  func hostGone() {
    saver = nil
    let unanswered = saving.keys
    saving = [:]
    waiting = []
    for file in unanswered { write(file, body(file)) }
  }

  // MARK: the folder watched (FSEvents)

  /**
   * The folder above the notes watched, so that the notes' folder is seen when the host makes it (joining); only the
   * files the system names as changed are read again, and only notes (a file of the notes' folder itself). On a phone
   * there is no FSEvents: what the host writes it says (`changed`, Host.swift), and nothing else writes the folder.
   */
  private func watch() {
    #if os(macOS)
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
    #endif
  }

  /** Files changed: each note among them read again where it differs from what this app knows (new, changed, gone). */
  func changedOnDisk(_ paths: [String]) {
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
    // Not a note typed in (written soon, merged with this by the host), nor one being saved (its answer says what it is).
    for file in files where pending[file] == nil && saving[file] == nil && !waiting.contains(file) {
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
