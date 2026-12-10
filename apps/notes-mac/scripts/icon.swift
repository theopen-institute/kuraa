// swift apps/notes-mac/scripts/icon.swift <out.icns> | --ios <out.png>: the notes app's icon, drawn: Kuraa's off-white tile and its pen
// (several strokes, black and grey, laid over each other), here as three lines of handwriting, the last one short.
// Run by make-app.mjs; drawn the same each time (its wobble from a fixed seed).
import AppKit

/** A wobble the same each run (a linear congruential generator). */
struct Wobble {
  var state: UInt64 = 0x5EED
  mutating func next() -> CGFloat {
    state = state &* 6364136223846793005 &+ 1442695040888963407
    return CGFloat(state >> 33) / CGFloat(1 << 31) - 0.5
  }
}

/**
 * The icon at `size` pixels: on a Mac, its tile inset with a shadow, as macOS draws an app's; for iOS (`bleed`), the
 * tile the whole square, opaque (iOS rounds its corners, and the App Store refuses an icon that is not opaque), the
 * writing as large on it.
 */
func draw(size: Int, bleed: Bool = false) -> Data {
  let s = CGFloat(size)
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  let cg = NSGraphicsContext.current!.cgContext
  let k = s / 1024
  // The tile, as macOS draws an app's: 824 of 1024, its corners rounded, a soft shadow under it.
  let tile = CGRect(x: 100 * k, y: 100 * k, width: 824 * k, height: 824 * k)
  if bleed {
    cg.setFillColor(NSColor(srgbRed: 0.965, green: 0.957, blue: 0.937, alpha: 1).cgColor)
    cg.fill(CGRect(x: 0, y: 0, width: s, height: s))
    // The tile's 824 made the whole 1024: the writing drawn on it as on the tile.
    cg.scaleBy(x: 1024 / 824, y: 1024 / 824)
    cg.translateBy(x: -100 * k, y: -100 * k)
  } else {
  cg.saveGState()
  cg.setShadow(offset: CGSize(width: 0, height: -10 * k), blur: 28 * k, color: NSColor.black.withAlphaComponent(0.28).cgColor)
  cg.addPath(CGPath(roundedRect: tile, cornerWidth: 185 * k, cornerHeight: 185 * k, transform: nil))
  cg.setFillColor(NSColor(srgbRed: 0.965, green: 0.957, blue: 0.937, alpha: 1).cgColor)
  cg.fillPath()
  cg.restoreGState()
  }
  // Three lines of writing: each a wave drawn several times, a little apart, as a pen goes over it.
  var w = Wobble()
  let lines: [(y: CGFloat, from: CGFloat, to: CGFloat)] = [(650, 250, 774), (512, 250, 774), (374, 250, 560)]
  cg.setLineCap(.round)
  cg.setLineJoin(.round)
  for line in lines {
    for pass in 0..<6 {
      let grey = pass % 3 == 2 ? 0.45 : 0.08
      cg.setStrokeColor(NSColor(white: grey, alpha: 0.92).cgColor)
      cg.setLineWidth((pass % 3 == 2 ? 7 : 11) * k)
      let dy = w.next() * 18, phase = w.next() * 0.8, amp = 22 + w.next() * 10
      cg.beginPath()
      var x = line.from + w.next() * 14
      let end = line.to + w.next() * 14
      cg.move(to: CGPoint(x: x * k, y: (line.y + dy + sin(phase) * amp) * k))
      while x < end {
        x = min(end, x + 6)
        let t = (x - line.from) / 46
        let y = line.y + dy + sin(t + phase) * amp + sin(t * 2.7) * 6
        cg.addLine(to: CGPoint(x: x * k, y: y * k))
      }
      cg.strokePath()
    }
  }
  NSGraphicsContext.restoreGraphicsState()
  if !bleed { return rep.representation(using: .png, properties: [:])! }
  // Opaque: the picture copied into a bitmap with no alpha channel, written so.
  let flat = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
  flat.draw(rep.cgImage!, in: CGRect(x: 0, y: 0, width: s, height: s))
  let png = NSMutableData()
  let dest = CGImageDestinationCreateWithData(png, "public.png" as CFString, 1, nil)!
  CGImageDestinationAddImage(dest, flat.makeImage()!, nil)
  CGImageDestinationFinalize(dest)
  return png as Data
}

// For iOS: one 1024-pixel PNG, as an asset catalog takes it now.
if CommandLine.arguments.count > 2, CommandLine.arguments[1] == "--ios" {
  try draw(size: 1024, bleed: true).write(to: URL(fileURLWithPath: CommandLine.arguments[2]))
  exit(0)
}
let out = URL(fileURLWithPath: CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "AppIcon.icns")
let set = FileManager.default.temporaryDirectory.appendingPathComponent("KuraaNotes-\(getpid()).iconset")
try? FileManager.default.removeItem(at: set)
try FileManager.default.createDirectory(at: set, withIntermediateDirectories: true)
for base in [16, 32, 128, 256, 512] {
  try draw(size: base).write(to: set.appendingPathComponent("icon_\(base)x\(base).png"))
  try draw(size: base * 2).write(to: set.appendingPathComponent("icon_\(base)x\(base)@2x.png"))
}
let iconutil = Process()
iconutil.executableURL = URL(fileURLWithPath: "/usr/bin/iconutil")
iconutil.arguments = ["-c", "icns", set.path, "-o", out.path]
try iconutil.run()
iconutil.waitUntilExit()
try? FileManager.default.removeItem(at: set)
exit(iconutil.terminationStatus)
