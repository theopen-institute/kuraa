// Edits two devices made of the same words, kept in the note by the merge (format-pandoc's merge.ts, as every device
// merges): a fenced div holding each version, and what both started from where there was something.
//
//   :::: {.conflict}
//   ::: {.version by="Ada" commit="3f2c1e0"}
//   The tide was far out.
//   :::
//
//   ::: {.version by="Bo" commit="9a41d7b"}
//   The tide was out, and cold.
//   :::
//
//   ::: {.original}
//   The tide was out.
//   :::
//   ::::
//
// Read here so that the window shows them as choices, not as their markup; a choice writes the version chosen (or both)
// in the block's place, and the note is saved as any edit.
import Foundation
import SwiftUI

struct Conflict: Equatable {
  struct Version: Equatable {
    /** Who made it, as the merge named them (a person, or "This device" / "Another device"). */
    var by: String
    var text: String
  }
  /** Where the block is in the note's text. */
  var range: Range<String.Index>
  var versions: [Version]
  /** What both started from, where there was something. */
  var original: String?

  /** The note with this block replaced by `text`. */
  func resolved(in note: String, with text: String) -> String {
    var out = note
    out.replaceSubrange(range, with: text.trimmingCharacters(in: .newlines))
    return out
  }

  /** The note with every version kept, one after the other, in the block's place. */
  func keepingBoth(in note: String) -> String {
    resolved(in: note, with: versions.map { $0.text.trimmingCharacters(in: .newlines) }.joined(separator: "\n\n"))
  }
}

enum Conflicts {
  /** A fence line: its colons, and its attributes, where it has them (an opening one). */
  private static func fence(_ line: Substring) -> (colons: Int, attrs: String?)? {
    let t = line.trimmingCharacters(in: .whitespaces)
    let colons = t.prefix { $0 == ":" }.count
    guard colons >= 3 else { return nil }
    let rest = t.dropFirst(colons).trimmingCharacters(in: .whitespaces)
    return (colons, rest.isEmpty ? nil : rest)
  }

  private static func has(_ attrs: String, _ cls: String) -> Bool {
    attrs.range(of: #"(^|[\s{])\."# + cls + #"(?=[\s}]|$)"#, options: .regularExpression) != nil
  }

  private static func by(_ attrs: String) -> String {
    guard let r = attrs.range(of: #"by="([^"]*)""#, options: .regularExpression) else { return "Another version" }
    return String(attrs[r].dropFirst(4).dropLast())
  }

  /** Every conflict block in a note, in order. */
  static func of(_ text: String) -> [Conflict] {
    guard text.contains(".conflict") else { return [] }
    var found: [Conflict] = []
    var lines: [(Substring, Range<String.Index>)] = []
    var start = text.startIndex
    while start < text.endIndex {
      let end = text[start...].firstIndex(of: "\n") ?? text.endIndex
      lines.append((text[start..<end], start..<end))
      start = end < text.endIndex ? text.index(after: end) : end
    }
    var i = 0
    while i < lines.count {
      guard let open = fence(lines[i].0), let attrs = open.attrs, has(attrs, "conflict") else { i += 1; continue }
      // Its versions, each a div within it, until the fence that closes it (its own colons or more, nothing after).
      var versions: [Conflict.Version] = []
      var original: String?
      var current: (by: String?, lines: [Substring])?
      var j = i + 1
      var closed = false
      while j < lines.count {
        let line = lines[j].0
        if let f = fence(line) {
          if let a = f.attrs, current == nil {
            current = (has(a, "version") ? by(a) : nil, [])
          } else if f.attrs == nil, let c = current {
            let body = c.lines.joined(separator: "\n")
            if let who = c.by { versions.append(.init(by: who, text: body)) } else { original = body }
            current = nil
          } else if f.attrs == nil, f.colons >= open.colons {
            closed = true
            break
          }
        } else if current != nil {
          current!.lines.append(line)
        }
        j += 1
      }
      guard closed, versions.count >= 2 else { i += 1; continue }
      found.append(Conflict(range: lines[i].1.lowerBound..<lines[j].1.upperBound, versions: versions, original: original))
      i = j + 1
    }
    return found
  }
}


/**
 * The first clash in the open note, shown above it: each device's version, to keep one of them, or both. Each choice is
 * an edit of the note (saved and synced as any), the next clash shown after.
 */
struct ClashView: View {
  let clash: Conflict
  let count: Int
  /** The note changed: given what it is now, what it becomes. */
  let resolve: (@escaping (String) -> String) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(count == 1 ? "Two devices changed this differently. Keep one, or both:" : "Two devices changed this differently in \(count) places. This is the first. Keep one, or both:")
        .font(.callout.weight(.semibold))
      HStack(alignment: .top, spacing: 8) {
        ForEach(Array(clash.versions.enumerated()), id: \.offset) { i, version in
          VStack(alignment: .leading, spacing: 6) {
            Text(version.by).font(.caption).foregroundStyle(.secondary)
            ScrollView {
              Text(version.text.trimmingCharacters(in: .newlines))
                .textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .frame(maxHeight: 120)
            Button("Keep this") { resolve { note in Conflicts.of(note).first.map { $0.resolved(in: note, with: $0.versions[min(i, $0.versions.count - 1)].text) } ?? note } }
          }
          .padding(8)
          .frame(maxWidth: .infinity, alignment: .leading)
          .background(RoundedRectangle(cornerRadius: 6).fill(Color.primary.opacity(0.05)))
        }
      }
      Button("Keep both") { resolve { note in Conflicts.of(note).first.map { $0.keepingBoth(in: note) } ?? note } }
    }
    .padding(10)
    .background(Color.yellow.opacity(0.12))
  }
}
