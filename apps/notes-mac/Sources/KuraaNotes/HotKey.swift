// The notes brought forward from anywhere (0601 §5, 8): ⌃⌥N, a hot key of Carbon's, which asks no permission (unlike
// watching every key pressed); pressed with the notes in front, it puts them away. The app keeps running with its window
// closed (AppDelegate), so that the key, or the Dock, opens it again.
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
@MainActor var hotKey: HotKey?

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

/** A key pressed in any app, heard by this one. Where another app holds the same keys, it says so and does nothing. */
final class HotKey {
  private var ref: EventHotKeyRef?
  private static var pressed: (@MainActor () -> Void)?

  init(code: UInt32, modifiers: UInt32, pressed: @escaping @MainActor () -> Void) {
    HotKey.pressed = pressed
    var spec = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
    InstallEventHandler(GetApplicationEventTarget(), { _, _, _ in
      DispatchQueue.main.async { MainActor.assumeIsolated { HotKey.pressed?() } }
      return noErr
    }, 1, &spec, nil, nil)
    let id = EventHotKeyID(signature: OSType(0x4B4E_4F54), id: 1)
    let status = RegisterEventHotKey(code, modifiers, id, GetApplicationEventTarget(), 0, &ref)
    if status != noErr { print("notes: its hotkey is another app's (\(status)): not set") }
  }
}
