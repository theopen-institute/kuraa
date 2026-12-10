// swift-tools-version: 6.1
// A probe of BareKit's engines (0601 §5 step 3): a worklet started with a script or a bundle, and what it says on its
// channel. ENGINE=v8 builds it on V8; else on JavaScriptCore (the system's engine).
import PackageDescription

let jsc = Context.environment["ENGINE"] != "v8"

let package = Package(
  name: "Probe",
  platforms: [.macOS(.v14)],
  dependencies: [
    .package(url: "https://github.com/holepunchto/bare-kit-swift", exact: "2.5.1", traits: jsc ? ["JavaScriptCore"] : [.defaults])
  ],
  targets: [
    .executableTarget(
      name: "Probe",
      dependencies: [.product(name: "BareKit", package: "bare-kit-swift")],
      path: "Sources/Probe",
      swiftSettings: [.swiftLanguageMode(.v5)]
    )
  ]
)
