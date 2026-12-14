// swift-tools-version:5.9
// The iOS app's Swift (0399), built by swift-rs as the kuraa crate is built for a phone (the plugin's build.rs), with
// Tauri's Swift API (copied into ../.tauri by that build) and BareKit's Swift side. BareKit's framework itself is
// linked and embedded by the app (apps/ios/build.mjs, which pins the same version).
import PackageDescription

let package = Package(
  name: "tauri-plugin-kuraa-ios",
  platforms: [.macOS(.v13), .iOS(.v17)],
  products: [
    .library(name: "tauri-plugin-kuraa-ios", type: .static, targets: ["tauri-plugin-kuraa-ios"])
  ],
  dependencies: [
    .package(name: "Tauri", path: "../.tauri/tauri-api"),
    .package(url: "https://github.com/holepunchto/bare-kit-swift", exact: "2.5.1"),
  ],
  targets: [
    .target(
      name: "tauri-plugin-kuraa-ios",
      dependencies: [
        .byName(name: "Tauri"),
        .product(name: "BareKit", package: "bare-kit-swift"),
        "KuraaSignerC",
      ],
      path: "Sources"),
    // The app's signer (0743, step 4), as the Swift asks it: the kuraa crate's C functions (src/signer_ios.rs), declared.
    .target(name: "KuraaSignerC", path: "KuraaSignerC"),
  ]
)
