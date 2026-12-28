// A note's text, edited as the plain Markdown it is and shown styled as it is typed (0875): headings large and bold,
// bold and italic as they say, code in a monospaced face, list markers, quotes and links set off, the marks themselves
// dimmed, never hidden. The file stays plain text, and nothing is added to the app for it: the system's text view
// (NSTextView on a Mac, UITextView on an iPhone) and Foundation's regular expressions over the note, styled again
// whole after each edit (a note is short). Shared by the Mac app and the phone's (apps/notes-ios/build.mjs).
import SwiftUI
#if os(macOS)
import AppKit
typealias PlatformFont = NSFont
typealias PlatformColor = NSColor
#else
import UIKit
typealias PlatformFont = UIFont
typealias PlatformColor = UIColor
#endif

/** The styles of basic Markdown, put on a text storage: the note's text as it is, with fonts and colours over it. */
@MainActor enum MarkdownStyle {
  /** A run's style, gathered from every mark that holds it, before its font is chosen: bold, italic, mono, and a heading's level. */
  private static let key = NSAttributedString.Key("kuraa.markdown")
  private static let bold = 1, italic = 2, mono = 4
  private static func level(_ n: Int) -> Int { n << 4 }

  static let base = PlatformFont.preferredFont(forTextStyle: .body)
  private static var fonts: [Int: PlatformFont] = [:]
  private static let marks: PlatformColor = {
    #if os(macOS)
    .tertiaryLabelColor
    #else
    .tertiaryLabel
    #endif
  }()
  private static let quiet: PlatformColor = {
    #if os(macOS)
    .secondaryLabelColor
    #else
    .secondaryLabel
    #endif
  }()
  static let text: PlatformColor = {
    #if os(macOS)
    .textColor
    #else
    .label
    #endif
  }()
  private static let link: PlatformColor = {
    #if os(macOS)
    .linkColor
    #else
    .link
    #endif
  }()

  private static func regex(_ pattern: String) -> NSRegularExpression {
    try! NSRegularExpression(pattern: pattern, options: [.anchorsMatchLines])
  }
  private static let heading = regex(#"^(#{1,6})[ \t]+\S.*$"#)
  private static let listItem = regex(#"^[ \t]*([-*+]|\d{1,3}[.)])[ \t]+"#)
  private static let quote = regex(#"^[ \t]*((?:>[ \t]?)+)"#)
  private static let rule = regex(#"^[ \t]*([-*_])[ \t]*(?:\1[ \t]*){2,}$"#)
  private static let fence = regex(#"^[ \t]{0,3}(```|~~~)"#)
  private static let codeSpan = regex(#"(`+)(.+?)\1"#)
  private static let strong = regex(#"(\*\*|__)(?=\S)(.+?)(?<=\S)\1"#)
  private static let emphasisStar = regex(#"(?<![\*\w])(\*)(?!\*)(?=\S)(.+?)(?<=\S)(\*)(?![\*\w])"#)
  private static let emphasisUnder = regex(#"(?<![_\w])(_)(?!_)(?=\S)(.+?)(?<=\S)(_)(?![_\w])"#)
  private static let strike = regex(#"(~~)(?=\S)(.+?)(?<=\S)(~~)"#)
  private static let linkMark = regex(#"(\[)([^\]\n]+)(\])(\([^)\s]*\))"#)

  /** The whole storage styled again from its text alone. */
  static func apply(to storage: NSMutableAttributedString) {
    let string = storage.string as NSString
    let whole = NSRange(location: 0, length: string.length)
    storage.beginEditing()
    storage.setAttributes([key: 0, .foregroundColor: text], range: whole)
    var inCode = false
    var at = 0
    while at < string.length {
      var start = 0, end = 0, contentsEnd = 0
      string.getLineStart(&start, end: &end, contentsEnd: &contentsEnd, for: NSRange(location: at, length: 0))
      let line = NSRange(location: start, length: contentsEnd - start)
      at = end
      if fence.firstMatch(in: storage.string, range: line) != nil {
        inCode.toggle()
        storage.addAttributes([key: mono, .foregroundColor: marks], range: line)
        continue
      }
      if inCode {
        add(mono, storage, line)
        continue
      }
      if let m = heading.firstMatch(in: storage.string, range: line) {
        add(bold | level(m.range(at: 1).length), storage, line)
        storage.addAttribute(.foregroundColor, value: marks, range: m.range(at: 1))
      } else if let m = rule.firstMatch(in: storage.string, range: line) {
        storage.addAttribute(.foregroundColor, value: marks, range: m.range)
        continue
      } else if let m = listItem.firstMatch(in: storage.string, range: line) {
        storage.addAttribute(.foregroundColor, value: quiet, range: m.range(at: 1))
      }
      if let m = quote.firstMatch(in: storage.string, range: line) {
        storage.addAttribute(.foregroundColor, value: quiet, range: line)
        storage.addAttribute(.foregroundColor, value: marks, range: m.range(at: 1))
      }
      inline(storage, line)
    }
    var runs: [(NSRange, Int)] = []
    storage.enumerateAttribute(key, in: whole) { value, range, _ in runs.append((range, value as? Int ?? 0)) }
    for (range, style) in runs { storage.addAttribute(.font, value: font(style), range: range) }
    storage.removeAttribute(key, range: whole)
    storage.endEditing()
  }

  /** The marks within a line: code spans first, and no emphasis read inside one. */
  private static func inline(_ storage: NSMutableAttributedString, _ line: NSRange) {
    var code: [NSRange] = []
    for m in codeSpan.matches(in: storage.string, range: line) {
      add(mono, storage, m.range)
      storage.addAttribute(.foregroundColor, value: marks, range: m.range(at: 1))
      storage.addAttribute(.foregroundColor, value: marks, range: NSRange(location: m.range.upperBound - m.range(at: 1).length, length: m.range(at: 1).length))
      code.append(m.range)
    }
    let outsideCode = { (r: NSRange) in !code.contains { NSIntersectionRange($0, r).length > 0 } }
    for m in strong.matches(in: storage.string, range: line) where outsideCode(m.range) {
      add(bold, storage, m.range)
      dim(m, 1, storage, closing: true)
    }
    for re in [emphasisStar, emphasisUnder] {
      for m in re.matches(in: storage.string, range: line) where outsideCode(m.range) {
        add(italic, storage, m.range)
        storage.addAttribute(.foregroundColor, value: marks, range: m.range(at: 1))
        storage.addAttribute(.foregroundColor, value: marks, range: m.range(at: 3))
      }
    }
    for m in strike.matches(in: storage.string, range: line) where outsideCode(m.range) {
      storage.addAttribute(.strikethroughStyle, value: NSUnderlineStyle.single.rawValue, range: m.range(at: 2))
      storage.addAttribute(.foregroundColor, value: marks, range: m.range(at: 1))
      storage.addAttribute(.foregroundColor, value: marks, range: m.range(at: 3))
    }
    for m in linkMark.matches(in: storage.string, range: line) where outsideCode(m.range) {
      storage.addAttribute(.foregroundColor, value: marks, range: m.range(at: 1))
      storage.addAttribute(.foregroundColor, value: link, range: m.range(at: 2))
      storage.addAttribute(.foregroundColor, value: marks, range: m.range(at: 3))
      storage.addAttribute(.foregroundColor, value: marks, range: m.range(at: 4))
    }
  }

  /** A mark's opening and closing characters (group `n`, and the same length at the match's end) dimmed. */
  private static func dim(_ m: NSTextCheckingResult, _ n: Int, _ storage: NSMutableAttributedString, closing: Bool) {
    let open = m.range(at: n)
    storage.addAttribute(.foregroundColor, value: marks, range: open)
    if closing { storage.addAttribute(.foregroundColor, value: marks, range: NSRange(location: m.range.upperBound - open.length, length: open.length)) }
  }

  /** A style's bits added to a range's, run by run (bold within a heading stays a heading). */
  private static func add(_ bits: Int, _ storage: NSMutableAttributedString, _ range: NSRange) {
    var runs: [(NSRange, Int)] = []
    storage.enumerateAttribute(key, in: range) { value, r, _ in runs.append((r, value as? Int ?? 0)) }
    for (r, have) in runs {
      let level = max(have >> 4, bits >> 4)
      storage.addAttribute(key, value: ((have | bits) & 0xF) | (level << 4), range: r)
    }
  }

  private static func font(_ style: Int) -> PlatformFont {
    if let f = fonts[style] { return f }
    let level = style >> 4
    let scale: [CGFloat] = [1, 1.6, 1.35, 1.15, 1.05, 1, 1]
    let size = base.pointSize * scale[min(level, 6)]
    let bold = style & self.bold != 0, italic = style & self.italic != 0, mono = style & self.mono != 0
    var f: PlatformFont = mono
      ? .monospacedSystemFont(ofSize: size * 0.92, weight: bold ? .semibold : .regular)
      : .systemFont(ofSize: size, weight: bold ? .bold : .regular)
    if italic {
      #if os(macOS)
      f = NSFontManager.shared.convert(f, toHaveTrait: .italicFontMask)
      #else
      if let d = f.fontDescriptor.withSymbolicTraits(f.fontDescriptor.symbolicTraits.union(.traitItalic)) { f = UIFont(descriptor: d, size: f.pointSize) }
      #endif
    }
    fonts[style] = f
    return f
  }
}

#if os(macOS)
/**
 * NSTextView, with Esc given to the app (the search field takes the keys) and the app told when it takes the keys and
 * when it lets them go. `wantsFocus`: it takes them as it comes into its window, as a note just made is asked to
 * before it is in one (1078).
 */
final class NoteTextView: NSTextView {
  var onEscape: () -> Void = {}
  var onFocus: () -> Void = {}
  var onBlur: () -> Void = {}
  var wantsFocus = false

  override func viewDidMoveToWindow() {
    super.viewDidMoveToWindow()
    if wantsFocus, let window, window.firstResponder !== self { window.makeFirstResponder(self) }
  }

  override func resignFirstResponder() -> Bool {
    let did = super.resignFirstResponder()
    if did { onBlur() }
    return did
  }

  override func doCommand(by selector: Selector) {
    if selector == #selector(cancelOperation(_:)) || selector == #selector(complete(_:)) { return onEscape() }
    super.doCommand(by: selector)
  }

  override func becomeFirstResponder() -> Bool {
    let did = super.becomeFirstResponder()
    if did { onFocus() }
    return did
  }
}

/**
 * The note's text to edit, styled as Markdown as it is typed. `focused` set puts the caret in it; it follows the caret,
 * set when the person clicks into it and unset as the caret leaves; Esc calls `onEscape`.
 */
struct MarkdownEditor: NSViewRepresentable {
  @Binding var text: String
  @Binding var focused: Bool
  var onEscape: () -> Void = {}

  func makeCoordinator() -> Coordinator { Coordinator(self) }

  func makeNSView(context: Context) -> NSScrollView {
    let scroll = NSScrollView()
    scroll.hasVerticalScroller = true
    scroll.drawsBackground = true
    let view = NoteTextView(frame: scroll.bounds)
    view.autoresizingMask = [.width]
    view.isVerticallyResizable = true
    view.isHorizontallyResizable = false
    view.minSize = NSSize(width: 0, height: 0)
    view.maxSize = NSSize(width: CGFloat.greatestFiniteMagnitude, height: CGFloat.greatestFiniteMagnitude)
    view.textContainer?.widthTracksTextView = true
    view.textContainer?.containerSize = NSSize(width: scroll.bounds.width, height: CGFloat.greatestFiniteMagnitude)
    view.textContainerInset = NSSize(width: 16, height: 14)
    view.font = MarkdownStyle.base
    view.textColor = MarkdownStyle.text
    view.isRichText = false
    view.allowsUndo = true
    view.usesFindBar = true
    view.isIncrementalSearchingEnabled = true
    view.delegate = context.coordinator
    view.onEscape = { onEscape() }
    view.onFocus = { [weak coordinator = context.coordinator] in coordinator?.tookFocus() }
    view.onBlur = { [weak coordinator = context.coordinator] in coordinator?.lostFocus() }
    view.wantsFocus = focused
    scroll.documentView = view
    context.coordinator.view = view
    context.coordinator.set(text)
    return scroll
  }

  func updateNSView(_ scroll: NSScrollView, context: Context) {
    let c = context.coordinator
    c.parent = self
    guard let view = c.view else { return }
    if view.string != text { c.set(text) }
    view.wantsFocus = focused
    if focused, let window = view.window, window.firstResponder !== view {
      DispatchQueue.main.async { window.makeFirstResponder(view) }
    }
  }

  @MainActor final class Coordinator: NSObject, NSTextViewDelegate {
    var parent: MarkdownEditor
    weak var view: NoteTextView?
    private var setting = false
    init(_ parent: MarkdownEditor) { self.parent = parent }

    /** The text put in from outside (another device's change, say), the caret kept where it was. */
    func set(_ text: String) {
      guard let view, let storage = view.textStorage else { return }
      setting = true
      let selected = view.selectedRange()
      storage.replaceCharacters(in: NSRange(location: 0, length: storage.length), with: text)
      MarkdownStyle.apply(to: storage)
      let length = (text as NSString).length
      view.setSelectedRange(NSRange(location: min(selected.location, length), length: 0))
      setting = false
    }

    func textDidChange(_ notification: Notification) {
      guard !setting, let view, let storage = view.textStorage else { return }
      MarkdownStyle.apply(to: storage)
      parent.text = view.string
    }

    func tookFocus() {
      guard !parent.focused else { return }
      DispatchQueue.main.async { self.parent.focused = true }
    }

    func lostFocus() {
      guard parent.focused else { return }
      DispatchQueue.main.async { self.parent.focused = false }
    }
  }
}
#else
/** UITextView that takes the keyboard as it comes into its window, where it was asked to before it was in one (`wantsFocus`; 1078). */
final class NoteTextView: UITextView {
  var wantsFocus = false

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if wantsFocus, window != nil, !isFirstResponder { becomeFirstResponder() }
  }
}

/** The note's text to edit, styled as Markdown as it is typed. `focused` set brings the keyboard up; it follows the keyboard. */
struct MarkdownEditor: UIViewRepresentable {
  @Binding var text: String
  @Binding var focused: Bool

  func makeCoordinator() -> Coordinator { Coordinator(self) }

  func makeUIView(context: Context) -> UITextView {
    let view = NoteTextView()
    view.wantsFocus = focused
    view.font = MarkdownStyle.base
    view.textColor = MarkdownStyle.text
    view.textContainerInset = UIEdgeInsets(top: 12, left: 12, bottom: 12, right: 12)
    view.alwaysBounceVertical = true
    view.keyboardDismissMode = .interactive
    view.allowsEditingTextAttributes = false
    view.delegate = context.coordinator
    context.coordinator.view = view
    context.coordinator.set(text)
    return view
  }

  func updateUIView(_ view: UITextView, context: Context) {
    let c = context.coordinator
    c.parent = self
    if view.text != text { c.set(text) }
    (view as? NoteTextView)?.wantsFocus = focused
    if focused, view.window != nil, !view.isFirstResponder {
      DispatchQueue.main.async { view.becomeFirstResponder() }
    }
  }

  @MainActor final class Coordinator: NSObject, UITextViewDelegate {
    var parent: MarkdownEditor
    weak var view: UITextView?
    private var setting = false
    init(_ parent: MarkdownEditor) { self.parent = parent }

    func set(_ text: String) {
      guard let view else { return }
      setting = true
      let selected = view.selectedRange
      view.textStorage.replaceCharacters(in: NSRange(location: 0, length: view.textStorage.length), with: text)
      MarkdownStyle.apply(to: view.textStorage)
      let length = (text as NSString).length
      view.selectedRange = NSRange(location: min(selected.location, length), length: 0)
      setting = false
    }

    func textViewDidChange(_ view: UITextView) {
      guard !setting else { return }
      MarkdownStyle.apply(to: view.textStorage)
      parent.text = view.text
    }

    func textViewDidBeginEditing(_ view: UITextView) {
      if !parent.focused { DispatchQueue.main.async { self.parent.focused = true } }
    }

    func textViewDidEndEditing(_ view: UITextView) {
      if parent.focused { DispatchQueue.main.async { self.parent.focused = false } }
    }
  }
}
#endif
