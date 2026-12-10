// swift-tools-version: 6.1
// The notes app on a Mac (0600's spike): the notes in a folder of their own, shown and searched as soon as the app starts,
// and Kuraa's host for them (packages/host-bare's notes.bundle) in a Bare worklet (bare-kit-swift, pinned as the iOS
// app pins it: the version whose Bare the addons are built for), started once the window is up.
//
// KURAA_NOTES_ENGINE=jsc builds it with BareKit's JavaScriptCore build (the system's engine, 1.7 MB) in place of its V8
// (46 MB for Apple silicon alone): `KURAA_NOTES_ENGINE=jsc swift build -c release --scratch-path .build-jsc`.
import PackageDescription

let jsc = Context.environment["KURAA_NOTES_ENGINE"] == "jsc"

let package = Package(
  name: "KuraaNotes",
  platforms: [.macOS(.v14)],
  dependencies: [
    .package(url: "https://github.com/holepunchto/bare-kit-swift", exact: "2.5.1", traits: jsc ? ["JavaScriptCore"] : [.defaults])
  ],
  targets: [
    .executableTarget(
      name: "KuraaNotes",
      dependencies: [.product(name: "BareKit", package: "bare-kit-swift")],
      path: "Sources/KuraaNotes",
      swiftSettings: [.swiftLanguageMode(.v5)]
    )
  ]
)
