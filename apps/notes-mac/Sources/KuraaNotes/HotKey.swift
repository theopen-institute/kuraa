// The notes brought forward from anywhere (0601 §5, 8): ⌃⌥N, or the keys chosen in Settings…, a hot key of Carbon's,
// which asks no permission (unlike watching every key pressed); pressed with the notes in front, it puts them away. The
// app keeps running with its window closed (AppDelegate), so that the key, or its menu-bar icon, opens it again.
import AppKit
import Carbon.HIToolbox

extension Notification.Name {
  /** The search box focused: the notes brought forward by their hotkey. */
  static let searchNotes = Notification.Name("KuraaNotes.searchNotes")
}

/** Whether the app's start was made (the window's first appearance; not again as it is opened again). */
@MainActor var launched = false
/** The window opened again where it was closed (its view's openWindow, kept as it appears). */
@MainActor var reopenNotes: (() -> Void)?

/** The notes in front, the search box ready to type in: the window opened again where it was closed. */
@MainActor func showNotes() {
  NSApp.activate(ignoringOtherApps: true)
  if let window = NSApp.windows.first(where: { $0.identifier?.rawValue.hasPrefix("notes") == true && $0.isVisible }) {
    window.makeKeyAndOrderFront(nil)
  } else {
    reopenNotes?()
  }
  NotificationCenter.default.post(name: .searchNotes, object: nil)
}

/** The hotkey: the notes brought forward, or put away where they are in front already. */
@MainActor func toggleNotes() {
  if NSApp.isActive, NSApp.keyWindow?.identifier?.rawValue.hasPrefix("notes") == true {
    NSApp.hide(nil)
  } else {
    showNotes()
  }
}

/** Keys pressed together: a key's code, Carbon's modifiers, and how they are written (⌃⌥N). */
struct Shortcut: Codable, Equatable {
  var code: UInt32
  var modifiers: UInt32
  var label: String

  static let standard = Shortcut(code: UInt32(kVK_ANSI_N), modifiers: UInt32(controlKey | optionKey), label: "⌃⌥N")

  /** The keys of a key pressed, where they can be a hotkey (⌘, ⌃ or ⌥ among them); nil where not. */
  init?(_ e: NSEvent) {
    let flags = e.modifierFlags.intersection([.command, .control, .option, .shift])
    guard !flags.isDisjoint(with: [.command, .control, .option]) else { return nil }
    var carbon = 0, label = ""
    if flags.contains(.control) { carbon |= controlKey; label += "⌃" }
    if flags.contains(.option) { carbon |= optionKey; label += "⌥" }
    if flags.contains(.shift) { carbon |= shiftKey; label += "⇧" }
    if flags.contains(.command) { carbon |= cmdKey; label += "⌘" }
    let named: [Int: String] = [
      kVK_Space: "Space", kVK_Return: "↩", kVK_Tab: "⇥", kVK_Delete: "⌫", kVK_ForwardDelete: "⌦", kVK_LeftArrow: "←",
      kVK_RightArrow: "→", kVK_UpArrow: "↑", kVK_DownArrow: "↓", kVK_Home: "↖", kVK_End: "↘", kVK_PageUp: "⇞",
      kVK_PageDown: "⇟", kVK_F1: "F1", kVK_F2: "F2", kVK_F3: "F3", kVK_F4: "F4", kVK_F5: "F5", kVK_F6: "F6", kVK_F7: "F7",
      kVK_F8: "F8", kVK_F9: "F9", kVK_F10: "F10", kVK_F11: "F11", kVK_F12: "F12",
    ]
    guard let key = named[Int(e.keyCode)] ?? e.charactersIgnoringModifiers?.uppercased(), !key.isEmpty else { return nil }
    self.init(code: UInt32(e.keyCode), modifiers: UInt32(carbon), label: label + key)
  }

  init(code: UInt32, modifiers: UInt32, label: String) {
    self.code = code
    self.modifiers = modifiers
    self.label = label
  }
}

/**
 * Which keys bring the notes forward: ⌃⌥N until the person chooses others (Settings…), or none. Kept in the app's
 * defaults; keys another app holds are refused, and the keys before kept.
 */
@MainActor
final class HotkeyChoice: ObservableObject {
  static let shared = HotkeyChoice()
  private static let key = "hotkey"
  /** The keys chosen; nil: none. */
  @Published private(set) var shortcut: Shortcut?
  private var held: HotKey?
  /** Whether it listens at all (not in a scripted run, KURAA_NOTES_BACKGROUND). */
  private var listening = false

  private init() {
    let saved = UserDefaults.standard.data(forKey: Self.key)
    if saved == Data("none".utf8) {
      shortcut = nil
    } else {
      shortcut = saved.flatMap { try? JSONDecoder().decode(Shortcut.self, from: $0) } ?? .standard
    }
  }

  /** Listened for, from now on (the app started, not in the background). */
  func start() {
    listening = true
    guard held == nil, let shortcut else { return }
    held = HotKey(shortcut)
    if held == nil { print("notes: \(shortcut.label) is another app’s: no hotkey") }
  }

  /** Not listened for while new keys are typed to be chosen, so that typing the keys chosen now does not act. */
  func pause() { held = nil }
  func resume() { if listening { start() } }

  /** Other keys chosen (nil: none): why not, in words, where another app holds them; the keys before kept then. */
  func use(_ new: Shortcut?) -> String? {
    guard new != shortcut else { resume(); return nil }
    held = nil
    if let new, listening {
      guard let got = HotKey(new) else {
        start()
        return "Another app uses \(new.label): choose other keys."
      }
      held = got
    }
    shortcut = new
    UserDefaults.standard.set(new.flatMap { try? JSONEncoder().encode($0) } ?? Data("none".utf8), forKey: Self.key)
    return nil
  }
}

/** Keys pressed in any app, heard by this one, until it is let go; nil where another app holds the same keys. */
final class HotKey {
  private var ref: EventHotKeyRef?
  private static var installed = false

  init?(_ s: Shortcut) {
    if !Self.installed {
      Self.installed = true
      var spec = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
      InstallEventHandler(GetApplicationEventTarget(), { _, _, _ in
        DispatchQueue.main.async { MainActor.assumeIsolated { toggleNotes() } }
        return noErr
      }, 1, &spec, nil, nil)
    }
    let id = EventHotKeyID(signature: OSType(0x4B4E_4F54), id: 1)
    guard RegisterEventHotKey(s.code, s.modifiers, id, GetApplicationEventTarget(), 0, &ref) == noErr, ref != nil else { return nil }
  }

  deinit {
    if let ref { UnregisterEventHotKey(ref) }
  }
}
