// The iPhone app's ids in Apple's services (Ids.swift) against the fixture the desktop app's are tested against too
// (dev/tests/fixtures/platform/apple-ids.json, 0613 2G): built with Ids.swift by apple-ids.test.ts, given the fixture's path. Says
// each case that differs, and ends with 1 where any did.
import Foundation

@main
struct AppleIdsTest {
  static func main() throws {
    let data = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
    let fixture = try JSONSerialization.jsonObject(with: data) as! [String: Any]
    var wrong: [String] = []
    func cases(_ name: String) -> [[String: Any]] { fixture[name] as! [[String: Any]] }
    func text(_ v: Any?) -> String? { v as? String }
    func check(_ what: String, _ got: Any?, _ want: Any?) {
      if "\(got ?? "nil")" != "\(want ?? "nil")" { wrong.append("\(what): \(got ?? "nil"), not \(want ?? "nil")") }
    }

    for c in cases("personOf") {
      check("personOf \(c)", personOf(c["said"] is NSNull ? nil : c["said"]), text(c["person"]))
    }
    for c in cases("notificationId") {
      check("notification \(c)", AppleIds.notification(text(c["tag"]), text(c["person"]), unique: text(c["unique"])!), text(c["id"]))
    }
    for c in cases("notificationIsTheirs") {
      check("theirs \(c)", AppleIds.notificationIsTheirs(text(c["id"])!, text(c["person"])!), c["theirs"] as! Bool)
    }
    for c in cases("pagesPerson") {
      let whose = AppleIds.ofPage(text(c["page"]), text(c["said"]))
      check("allowed \(c)", whose.allowed, c["refused"] as? Bool != true)
      check("ofPage \(c)", whose.person, text(c["person"]))
    }
    for c in cases("searchId") {
      check("document \(c)", AppleIds.document(text(c["workspace"])!, text(c["path"])!, text(c["person"])), text(c["id"]))
    }
    for c in cases("searchDomain") {
      check("domain \(c)", AppleIds.domain(text(c["workspace"])!, text(c["person"])), text(c["domain"]))
    }

    for w in wrong { print(w) }
    exit(wrong.isEmpty ? 0 : 1)
  }
}
