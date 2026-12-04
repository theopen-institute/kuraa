// Kuraa's actions in Shortcuts and Siri (0391, step 2: App Intents), a fixed few, as Apple reads them from the app as
// it is built: open a document, make one, add text to one, run a command. Each is a `kuraa:` link given to the app as
// another app's would be (Links), so there is one way in and one set of rules: the page does what it says, asking
// first where it changes something until the person says not to on this device. Each opens the app, where the page is.
import AppIntents
import Foundation

/** A `kuraa:` link of an action and its words, each given only where it says something. */
private func link(_ action: String, _ items: [(String, String?)]) -> URL? {
  var c = URLComponents()
  c.scheme = "kuraa"
  c.host = action
  let given = items.compactMap { k, v in v.flatMap { $0.isEmpty ? nil : URLQueryItem(name: k, value: $0) } }
  if !given.isEmpty { c.queryItems = given }
  return c.url
}

/** The link given to the app, as the system gives another app's. */
@MainActor
private func follow(_ url: URL?) throws -> some IntentResult {
  guard let url else { throw KuraaError("That is not something Kuraa can do.") }
  Links.shared.arrived(url)
  return .result()
}

struct OpenDocumentIntent: AppIntent {
  static let title: LocalizedStringResource = "Open in Kuraa"
  static let description = IntentDescription("Opens a workspace, and a document in it.")
  static let openAppWhenRun = true

  @Parameter(title: "Workspace", description: "Its name; none: the one open.")
  var workspace: String?
  @Parameter(title: "Document", description: "Its path in the workspace: Book/Chapter 1.md.")
  var path: String?

  @MainActor
  func perform() async throws -> some IntentResult {
    try follow(link("open", [("workspace", workspace), ("path", path)]))
  }
}

struct NewDocumentIntent: AppIntent {
  static let title: LocalizedStringResource = "New Kuraa Document"
  static let description = IntentDescription("Makes a new document, with a title and text, and opens it.")
  static let openAppWhenRun = true

  @Parameter(title: "Title")
  var title: String?
  @Parameter(title: "Text")
  var text: String?
  @Parameter(title: "Folder", description: "Its path in the workspace; none: at the top.")
  var folder: String?
  @Parameter(title: "Workspace", description: "Its name; none: the one open.")
  var workspace: String?

  @MainActor
  func perform() async throws -> some IntentResult {
    try follow(link("new", [("workspace", workspace), ("folder", folder), ("title", title), ("text", text)]))
  }
}

struct AddToDocumentIntent: AppIntent {
  static let title: LocalizedStringResource = "Add to Kuraa Document"
  static let description = IntentDescription("Adds text at a document's end, a paragraph of its own; makes the document where it is not there.")
  static let openAppWhenRun = true

  @Parameter(title: "Text")
  var text: String
  @Parameter(title: "Document", description: "Its path in the workspace: Inbox.md.")
  var path: String
  @Parameter(title: "Workspace", description: "Its name; none: the one open.")
  var workspace: String?

  static var parameterSummary: some ParameterSummary {
    Summary("Add \(\.$text) to \(\.$path)") { \.$workspace }
  }

  @MainActor
  func perform() async throws -> some IntentResult {
    try follow(link("add", [("workspace", workspace), ("path", path), ("text", text)]))
  }
}

struct RunCommandIntent: AppIntent {
  static let title: LocalizedStringResource = "Run a Kuraa Command"
  static let description = IntentDescription("Runs one of Kuraa's commands, by its name, with a document open first if one is given.")
  static let openAppWhenRun = true

  @Parameter(title: "Command", description: "Its name, as the commands list shows it, or its id.")
  var command: String
  @Parameter(title: "Document", description: "Its path in the workspace, to open first.")
  var path: String?
  @Parameter(title: "Workspace", description: "Its name; none: the one open.")
  var workspace: String?

  @MainActor
  func perform() async throws -> some IntentResult {
    try follow(link("command", [("workspace", workspace), ("path", path), ("id", command)]))
  }
}

/** What Siri and Spotlight offer of them, without a shortcut made first. */
struct KuraaShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(intent: AddToDocumentIntent(), phrases: ["Add to \(.applicationName)", "Add a note to \(.applicationName)"], shortTitle: "Add to a Document", systemImageName: "text.append")
    AppShortcut(intent: NewDocumentIntent(), phrases: ["New \(.applicationName) document"], shortTitle: "New Document", systemImageName: "doc.badge.plus")
    AppShortcut(intent: OpenDocumentIntent(), phrases: ["Open \(.applicationName)"], shortTitle: "Open", systemImageName: "doc.text")
  }
}
