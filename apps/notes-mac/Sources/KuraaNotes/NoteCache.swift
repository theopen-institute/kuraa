// The notes as last known, in one file of the app's data (0601 §5.4): read at start in place of the folder, as one
// file read is far less than thousands (most of all on a cold disk, after a restart), then each note checked against
// its file's date and size, apart from the window (NoteStore.checkAgainstDisk). Never the notes' only copy: the folder
// is; a cache unreadable, of another folder or of another make is not used, and the folder is read as before.
//
// Its form: "KNC1", the folder's path, then each note: its file's name, its date (seconds since 2001, as Date keeps
// them), its text. A string is its length in bytes (4, little-endian) and its UTF-8.
import Foundation

enum NoteCache {
  private static let magic = Data("KNC1".utf8)

  /** The notes kept in `file` for `folder`, newest first; nil where there is none, or it is not for this folder. */
  static func read(_ file: URL, folder: URL) -> [Note]? {
    guard let data = try? Data(contentsOf: file, options: .mappedIfSafe), data.starts(with: magic) else { return nil }
    return data.withUnsafeBytes { (b: UnsafeRawBufferPointer) -> [Note]? in
      var at = magic.count
      func bytes(_ n: Int) -> Range<Int>? {
        guard n >= 0, at + n <= b.count else { return nil }
        defer { at += n }
        return at..<at + n
      }
      func number<T>(_: T.Type) -> T? {
        guard let r = bytes(MemoryLayout<T>.size) else { return nil }
        return b.loadUnaligned(fromByteOffset: r.lowerBound, as: T.self)
      }
      func string() -> Range<Int>? {
        guard let n = number(UInt32.self) else { return nil }
        return bytes(Int(UInt32(littleEndian: n)))
      }
      func text(_ r: Range<Int>) -> String { String(decoding: UnsafeRawBufferPointer(rebasing: b[r]), as: UTF8.self) }
      guard let path = string(), text(path) == folder.path else { return nil }
      // Where each note is, first; then made (decoded, folded) on every core.
      var entries: [(name: Range<Int>, modified: Double, body: Range<Int>)] = []
      while at < b.count {
        guard let name = string(), let modified = number(Double.self), let body = string() else { return nil }
        entries.append((name, modified, body))
      }
      let slots = UnsafeMutableBufferPointer<Note?>.allocate(capacity: entries.count)
      slots.initialize(repeating: nil)
      defer { slots.deallocate() }
      DispatchQueue.concurrentPerform(iterations: entries.count) { i in
        let e = entries[i]
        slots[i] = Note(file: text(e.name), body: text(e.body), modified: Date(timeIntervalSinceReferenceDate: e.modified))
      }
      return slots.compactMap { $0 }.sorted { $0.modified > $1.modified }
    }
  }

  /** The notes kept in `file`, for `folder`: written whole, then put in place of the one before (never half a cache). */
  static func write(_ notes: [Note], to file: URL, folder: URL) {
    var out = Data()
    out.reserveCapacity(notes.reduce(64) { $0 + $1.body.utf8.count + $1.file.utf8.count + 16 })
    out.append(magic)
    func put(_ s: String) {
      withUnsafeBytes(of: UInt32(s.utf8.count).littleEndian) { out.append(contentsOf: $0) }
      out.append(contentsOf: s.utf8)
    }
    put(folder.path)
    for n in notes {
      put(n.file)
      withUnsafeBytes(of: n.modified.timeIntervalSinceReferenceDate) { out.append(contentsOf: $0) }
      put(n.body)
    }
    do {
      try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
      try out.write(to: file, options: .atomic)
    } catch {
      print("notes: could not keep the cache: \(error)")
    }
  }
}
