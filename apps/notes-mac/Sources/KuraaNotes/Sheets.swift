// Sync's dialogs (0601 §5.8), the Mac's and the phone's alike: an invite link made, another workspace joined, this app
// made one of its person's devices (0454). Shown by the window's sheet (App.swift on a Mac, NotesApp.swift on a phone).
import SwiftUI
#if os(macOS)
import AppKit
#else
import UIKit
#endif

/** Which of sync's dialogs is up. */
enum SyncSheet: String, Identifiable {
  case invite, join, yours, notKept
  var id: String { rawValue }
}

/**
 * This app made one of its person's devices (0454): four words shown, typed in Kuraa where their identity is held
 * (Settings › You › Add a device…). Kuraa must be in these notes first (Invite a Device…), so that the notes this app's
 * own identity owned can be handed to theirs.
 */
struct YoursSheet: View {
  @ObservedObject var host: NotesHost
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text("Make this one of your devices").font(.headline)
      Text("Your notes become yours in Kuraa, to share and manage. Kuraa must have joined them first, with Invite a Device….")
        .fixedSize(horizontal: false, vertical: true)
      switch host.asking {
      case .words(let words):
        Text("In Kuraa, under Settings › You › Add a device…, type these words:")
          .fixedSize(horizontal: false, vertical: true)
        Text(words)
          .font(.system(size: 26, weight: .medium, design: .rounded))
          .textSelection(.enabled)
          .frame(maxWidth: .infinity)
          .padding(.vertical, 8)
      case .done(let name):
        Text("This is one of \(name)’s devices now.").foregroundStyle(.secondary)
      case .failed(let why):
        Text(why).foregroundStyle(.red).fixedSize(horizontal: false, vertical: true)
      case .starting, nil:
        ProgressView().controlSize(.small)
      }
      HStack {
        if case .failed = host.asking {
          Button("Try Again") { host.askToBeYours() }
        }
        Spacer()
        Button(isDone ? "Done" : "Close") { dismiss() }
          .keyboardShortcut(.defaultAction)
      }
    }
    .padding(20)
    .dialogWidth()
    .onAppear { host.askToBeYours() }
    .onDisappear { host.doneAsking() }
  }

  private var isDone: Bool {
    if case .done = host.asking { return true }
    return false
  }
}

/** An invite link to these notes: for Kuraa (or another notes app) to join them by. */
struct InviteSheet: View {
  @ObservedObject var host: NotesHost
  @Environment(\.dismiss) private var dismiss
  @State private var link: String?
  @State private var error: String?
  @State private var copied = false

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text("Invite a device").font(.headline)
      Text("In Kuraa on the other device, paste this link under Add a workspace…. It lets one device in, within 24 hours.")
        .fixedSize(horizontal: false, vertical: true)
      if let link {
        HStack {
          TextField("", text: .constant(link)).textFieldStyle(.roundedBorder).font(.system(.body, design: .monospaced))
          Button(copied ? "Copied" : "Copy") {
            copyText(link)
            copied = true
          }
        }
      } else if let error {
        Text(error).foregroundStyle(.red)
      } else {
        ProgressView().controlSize(.small)
      }
      HStack {
        Spacer()
        Button("Done") { dismiss() }.keyboardShortcut(.defaultAction)
      }
    }
    .padding(20)
    .dialogWidth()
    .task {
      do { link = try await host.invite() } catch { self.error = error.localizedDescription }
    }
  }
}

/** Another notes workspace joined by an invite link, the notes here carried into it. */
struct JoinSheet: View {
  @ObservedObject var host: NotesHost
  @Environment(\.dismiss) private var dismiss
  @State private var link = ""
  @State private var error: String?

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text("Join a workspace").font(.headline)
      Text("Your notes here are added to it. A copy of them as they are now is kept in “Notes before joining …”.")
        .fixedSize(horizontal: false, vertical: true)
      TextField("Invite link", text: $link).textFieldStyle(.roundedBorder).disabled(host.joining != nil)
      if let error { Text(error).foregroundStyle(.red).fixedSize(horizontal: false, vertical: true) }
      HStack {
        if let joining = host.joining {
          ProgressView().controlSize(.small)
          Text(joining).foregroundStyle(.secondary)
        }
        Spacer()
        Button("Cancel") { dismiss() }.keyboardShortcut(.cancelAction).disabled(host.joining != nil)
        Button("Join") {
          error = nil
          Task {
            do {
              try await host.join(link)
              dismiss()
            } catch {
              self.error = error.localizedDescription
            }
          }
        }
        .keyboardShortcut(.defaultAction)
        .disabled(link.trimmingCharacters(in: .whitespaces).isEmpty || host.joining != nil)
      }
    }
    .padding(20)
    .dialogWidth()
  }
}

/** Changes of its person's that the other devices did not keep (1154), each note as they wrote it, to copy. */
struct NotKeptSheet: View {
  @ObservedObject var host: NotesHost
  @Environment(\.dismiss) private var dismiss
  /** As it opened: closed, they are no longer said. */
  @State private var shown: [NotesHost.NotKept] = []
  @State private var copied: String?

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text("Changes not kept").font(.headline)
      Text("You could not change these notes when your changes reached the other devices. This is what you wrote.")
        .fixedSize(horizontal: false, vertical: true)
      ScrollView {
        VStack(alignment: .leading, spacing: 12) {
          ForEach(shown) { n in
            VStack(alignment: .leading, spacing: 4) {
              HStack {
                Text(n.title).font(.headline).lineLimit(1)
                Text(n.at.formatted(date: .abbreviated, time: .shortened)).font(.caption).foregroundStyle(.secondary)
                Spacer()
                Button(copied == n.id ? "Copied" : "Copy") {
                  copyText(n.text)
                  copied = n.id
                }
              }
              Text(n.text).lineLimit(6).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading)
            }
          }
        }
      }
      .frame(maxHeight: 320)
      HStack {
        Spacer()
        Button("Done") {
          host.notKeptSeen()
          dismiss()
        }
        .keyboardShortcut(.defaultAction)
      }
    }
    .padding(20)
    .dialogWidth()
    .onAppear { shown = host.notKept }
  }
}

/** The list of licences the app carries (0965, 1154): its own, and those of what it is built with. None as built for trying. */
let licences = Bundle.main.url(forResource: "LICENSES", withExtension: "txt")

/** Text put on the pasteboard, as Copy does. */
func copyText(_ text: String) {
  #if os(macOS)
  NSPasteboard.general.clearContents()
  NSPasteboard.general.setString(text, forType: .string)
  #else
  UIPasteboard.general.string = text
  #endif
}

extension View {
  /** A dialog's width: set on a Mac, the screen's on a phone. */
  func dialogWidth() -> some View {
    #if os(macOS)
    frame(width: 480)
    #else
    frame(maxWidth: .infinity, alignment: .leading)
    #endif
  }
}
