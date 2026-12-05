// Kuraa's actions in Shortcuts and Siri (0391, step 2: App Intents), a fixed few, as Apple reads them from the app as
// it is built: open a document, make one, add text to one, run a command. Each is a `kuraa:` link given to the app as
// another app's would be (Links), so there is one way in and one set of rules: the page does what it says, asking
// first where it changes something until the person says not to on this device. Each opens the app, where the page is.
//
// In the app's own sources, not the plugin's (apps/ios/plugin), as Xcode reads the actions from the app's: so posted
// to the plugin (its Arrivals, NotificationCenter's name below), which makes the link and keeps it for the page (0399).
import AppIntents
import Foundation

/** An action and its words, as a `kuraa:` link has them, given to the app as the system gives another app's link. */
@MainActor
private func link(_ action: String, _ words: [(String, String?)]) -> some IntentResult {
  let given = words.compactMap { name, value in value.map { [name, $0] } }
  NotificationCenter.default.post(name: Notification.Name("org.kuraa.ios.link"), object: nil, userInfo: ["action": action, "words": given])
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
  func perform() async -> some IntentResult {
    link("open", [("workspace", workspace), ("path", path)])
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
  func perform() async -> some IntentResult {
    link("new", [("workspace", workspace), ("folder", folder), ("title", title), ("text", text)])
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
  func perform() async -> some IntentResult {
    link("add", [("workspace", workspace), ("path", path), ("text", text)])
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
  func perform() async -> some IntentResult {
    link("command", [("workspace", workspace), ("path", path), ("id", command)])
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
