// The page's menus as iOS's own (1017: the platform's `popupMenus`, 1.4), at the point of the page they are asked at. UIKit
// opens a menu for a press on a control, never for being asked; so a button with nothing drawn is put at the point and
// its action done for it (iOS 17.4, `performPrimaryAction`). Before that there is no such way, and the page draws its own.
//
// A menu takes the finger that is down: the page is told its touch was cancelled. So the page asks for one only once a
// long press is no drag (longPress.ts).
import UIKit
import WebKit

/** The button a menu opens from: told as the menu is gone, however it went. */
private final class MenuAnchor: UIButton {
  var gone: (() -> Void)?

  override func contextMenuInteraction(_ interaction: UIContextMenuInteraction, willEndFor configuration: UIContextMenuConfiguration, animator: (any UIContextMenuInteractionAnimating)?) {
    super.contextMenuInteraction(interaction, willEndFor: configuration, animator: animator)
    guard let animator else { gone?(); return }
    animator.addCompletion { [weak self] in self?.gone?() }
  }
}

@MainActor
enum Menus {
  /** Whether iOS opens a menu for being asked. */
  nonisolated static var offered: Bool {
    if #available(iOS 17.4, *) { return true }
    return false
  }

  private static var anchor: MenuAnchor?

  /** Shown at its point: the id of the item chosen, NSNull where it was closed with none. One at a time: another takes its place. */
  static func show(_ menu: [String: Any], over view: WKWebView?, reply: @escaping (Any?, String?) -> Void) {
    guard #available(iOS 17.4, *), let view, view.window != nil else { return reply(nil, "The app has no menus to show here.") }
    let groups = self.groups(menu["items"] as? [Any] ?? [])
    guard !groups.isEmpty else { return reply(NSNull(), nil) }
    anchor?.contextMenuInteraction?.dismissMenu()

    var answered = false
    let answer: (Any) -> Void = { value in
      guard !answered else { return }
      answered = true
      reply(value, nil)
    }
    let at = menu["at"] as? [String: Any] ?? [:]
    let point = place(CGPoint(x: number(at["x"]), y: number(at["y"])), in: view)
    let button = MenuAnchor(frame: CGRect(origin: point, size: CGSize(width: 1, height: 1)))
    button.isAccessibilityElement = false
    button.menu = UIMenu(children: groups.map { group in
      UIMenu(title: group.heading, options: .displayInline, children: group.items.map { item in action(item) { answer($0) } })
    })
    // As the page lists them, whichever way it opens (iOS would turn a menu opening upward over).
    button.preferredMenuElementOrder = .fixed
    button.showsMenuAsPrimaryAction = true
    button.gone = { [weak button] in
      answer(NSNull())
      button?.removeFromSuperview()
      if anchor === button { anchor = nil }
    }
    anchor = button
    view.addSubview(button)
    button.performPrimaryAction()
  }

  /** A point of the page (its CSS pixels, from the top left of what is seen) in the view: the page as it is zoomed, within it. */
  private static func place(_ p: CGPoint, in view: WKWebView) -> CGPoint {
    let zoom = view.scrollView.zoomScale / max(view.scrollView.minimumZoomScale, 0.01)
    let b = view.bounds
    return CGPoint(x: min(max(p.x * zoom, 0), b.width - 1), y: min(max(p.y * zoom, 0), b.height - 1))
  }

  private struct Group {
    var heading = ""
    var items: [[String: Any]] = []
  }

  /** The items between lines, each lot a group; a heading begins one of its own, and is its title. */
  private static func groups(_ items: [Any]) -> [Group] {
    var all = [Group()]
    for item in items {
      guard let item = item as? [String: Any] else {
        all.append(Group())
        continue
      }
      if item["line"] as? String == "heading" {
        all.append(Group(heading: item["label"] as? String ?? ""))
      } else {
        all[all.count - 1].items.append(item)
      }
    }
    return all.filter { !$0.items.isEmpty }
  }

  private static func action(_ item: [String: Any], chosen: @escaping (Any) -> Void) -> UIAction {
    var attributes: UIMenuElement.Attributes = []
    if item["disabled"] as? Bool == true || item["line"] != nil { attributes.insert(.disabled) }
    if item["danger"] as? Bool == true { attributes.insert(.destructive) }
    let id = item["id"] as? String ?? ""
    return UIAction(title: item["label"] as? String ?? "", subtitle: item["detail"] as? String, attributes: attributes, state: item["checked"] as? Bool == true ? .on : .off) { _ in chosen(id) }
  }

  private static func number(_ value: Any?) -> Double {
    (value as? NSNumber)?.doubleValue ?? 0
  }
}
