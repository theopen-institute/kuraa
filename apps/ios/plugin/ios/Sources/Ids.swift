// What Kuraa's things are known by in Apple's services (0391, 0479): its links, whose a thing is, and the ids of its
// notifications and of its documents in the system's search. The desktop app says the same in Rust (people.rs,
// notifications.rs, spotlight.rs): each is tested against one fixture, dev/tests/fixtures/platform/apple-ids.json (0613 2G; this
// file by apps/ios/test/apple-ids.test.ts, which builds it with apple-ids.swift there). Foundation alone, so it builds on
// its own.
import Foundation

/** What a link's words may have as they are: the rest is percent-encoded, `+` too, which a page reads as a space. */
private let unreserved = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")

/**
 * Whose a document or notification is, as the host says it (0479): a word of letters and digits naming a person on the
 * phone; nil where it says none (or anything else).
 */
func personOf(_ said: Any?) -> String? {
  guard let p = said as? String, !p.isEmpty, p.unicodeScalars.allSatisfy({ $0.isASCII && CharacterSet.alphanumerics.contains($0) }) else { return nil }
  return p
}

/** A `kuraa:` link of an action and its words (0391), each given only where it says something. */
func kuraaLink(_ action: String, _ items: [(String, String?)]) -> URL? {
  var c = URLComponents()
  c.scheme = "kuraa"
  c.host = action
  let given = items.compactMap { k, v in
    v.flatMap { $0.isEmpty ? nil : $0.addingPercentEncoding(withAllowedCharacters: unreserved).map { URLQueryItem(name: k, value: $0) } }
  }
  if !given.isEmpty { c.percentEncodedQueryItems = given }
  return c.url
}

enum AppleIds {
  /**
   * What a notification is known by in the centre: a tag's takes the last one's place, any other is its own (`unique`);
   * each its person's where it is someone's (0479), so that a tag is theirs alone and theirs are taken away alone.
   */
  static func notification(_ tag: String?, _ person: String?, unique: String) -> String {
    let whose = person.map { "\($0):" } ?? ""
    return tag.map { "kuraa-tag:\(whose)\($0)" } ?? "kuraa:\(whose)\(unique)"
  }

  /** Whether a notification, by what it is known by, is this person's (`notification`). */
  static func notificationIsTheirs(_ id: String, _ person: String) -> Bool {
    for start in ["kuraa-tag:", "kuraa:"] where id.hasPrefix(start) {
      return id.dropFirst(start.count).hasPrefix("\(person):")
    }
    return false
  }

  /**
   * Whose the notifications a page shows, or asks to be taken away, are: its own person's (`page`), said or not, as the
   * host gives each its hub's person's; refused (false) where it says someone else's. What it says, on a device that
   * keeps one person alone (no `page`).
   */
  static func ofPage(_ page: String?, _ said: String?) -> (allowed: Bool, person: String?) {
    if let page, let said, page != said { return (false, nil) }
    return (true, page ?? said)
  }

  /** What a document is known by in the system's search: the link that opens it, and whose it is where it is someone's. */
  static func document(_ workspace: String, _ path: String, _ person: String?) -> String? {
    kuraaLink("open", [("workspace", workspace), ("path", path), ("person", person)])?.absoluteString
  }

  /** The domain a workspace's documents are kept in: their person's within it, where they are someone's (0479). */
  static func domain(_ workspace: String, _ person: String?) -> String {
    person.map { "\($0).\(workspace)" } ?? workspace
  }
}
