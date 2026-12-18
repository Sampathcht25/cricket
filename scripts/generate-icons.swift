import AppKit
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let sourceURL = root.appendingPathComponent("public/icons/app_logo.jpg")
let publicIconURL = root.appendingPathComponent("public/icons/app_logo.png")
let buildIconsURL = root.appendingPathComponent("build/icons")
let iconsetURL = root.appendingPathComponent("build/icons/cricket.iconset")

guard
    let source = NSImage(contentsOf: sourceURL),
    let sourceCGImage = source.cgImage(forProposedRect: nil, context: nil, hints: nil)
else {
    fatalError("Unable to load public/icons/app_logo.jpg")
}

func renderIcon(size: Int, withRoundedCorners: Bool) -> CGImage {
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    guard let context = CGContext(
        data: nil,
        width: size,
        height: size,
        bitsPerComponent: 8,
        bytesPerRow: size * 4,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else {
        fatalError("Unable to allocate \(size)x\(size) icon")
    }

    let bounds = CGRect(x: 0, y: 0, width: size, height: size)
    if withRoundedCorners {
        let radius = CGFloat(size) * 0.2237
        let path = CGPath(
            roundedRect: bounds,
            cornerWidth: radius,
            cornerHeight: radius,
            transform: nil
        )
        context.addPath(path)
        context.clip()
    }
    context.interpolationQuality = .high
    context.draw(sourceCGImage, in: bounds)

    guard let image = context.makeImage() else {
        fatalError("Unable to render \(size)x\(size) icon")
    }
    return image
}

func writePNG(_ image: CGImage, to url: URL) {
    guard
        let destination = CGImageDestinationCreateWithURL(
            url as CFURL,
            UTType.png.identifier as CFString,
            1,
            nil
        )
    else {
        fatalError("Unable to create \(url.path)")
    }
    CGImageDestinationAddImage(destination, image, nil)
    guard CGImageDestinationFinalize(destination) else {
        fatalError("Unable to write \(url.path)")
    }
}

try FileManager.default.createDirectory(at: buildIconsURL, withIntermediateDirectories: true)
writePNG(renderIcon(size: 512, withRoundedCorners: true), to: publicIconURL)
writePNG(renderIcon(size: 512, withRoundedCorners: true), to: buildIconsURL.appendingPathComponent("cricket.png"))

try? FileManager.default.removeItem(at: iconsetURL)
try FileManager.default.createDirectory(at: iconsetURL, withIntermediateDirectories: true)

let iconSizes: [(Int, String)] = [
    (16, "16x16"),
    (32, "16x16@2x"),
    (32, "32x32"),
    (64, "32x32@2x"),
    (128, "128x128"),
    (256, "128x128@2x"),
    (256, "256x256"),
    (512, "256x256@2x"),
    (512, "512x512"),
    (1024, "512x512@2x")
]

for (size, name) in iconSizes {
    writePNG(renderIcon(size: size, withRoundedCorners: false), to: iconsetURL.appendingPathComponent("icon_\(name).png"))
}

let iconutil = Process()
iconutil.executableURL = URL(fileURLWithPath: "/usr/bin/iconutil")
iconutil.arguments = [
    "-c",
    "icns",
    iconsetURL.path,
    "-o",
    buildIconsURL.appendingPathComponent("cricket.icns").path
]
do {
    try iconutil.run()
} catch {
    fatalError("Unable to run iconutil: \(error)")
}
iconutil.waitUntilExit()
guard iconutil.terminationStatus == 0 else {
    fatalError("iconutil exited with status \(iconutil.terminationStatus)")
}

let iconSizesForWindows = [16, 32, 48, 64, 128, 256]
var icoData = Data()
var pngImages: [Data] = []
for size in iconSizesForWindows {
    let url = buildIconsURL.appendingPathComponent("cricket-\(size).png")
    writePNG(renderIcon(size: size, withRoundedCorners: true), to: url)
    pngImages.append(try Data(contentsOf: url))
    try FileManager.default.removeItem(at: url)
}

func appendUInt16(_ value: UInt16, to data: inout Data) {
    var littleEndian = value.littleEndian
    withUnsafeBytes(of: &littleEndian) { data.append(contentsOf: $0) }
}

func appendUInt32(_ value: UInt32, to data: inout Data) {
    var littleEndian = value.littleEndian
    withUnsafeBytes(of: &littleEndian) { data.append(contentsOf: $0) }
}

appendUInt16(0, to: &icoData)
appendUInt16(1, to: &icoData)
appendUInt16(UInt16(iconSizesForWindows.count), to: &icoData)
var imageOffset = UInt32(6 + iconSizesForWindows.count * 16)

for (size, image) in zip(iconSizesForWindows, pngImages) {
    icoData.append(size == 256 ? 0 : UInt8(size))
    icoData.append(size == 256 ? 0 : UInt8(size))
    icoData.append(0)
    icoData.append(0)
    appendUInt16(1, to: &icoData)
    appendUInt16(32, to: &icoData)
    appendUInt32(UInt32(image.count), to: &icoData)
    appendUInt32(imageOffset, to: &icoData)
    imageOffset += UInt32(image.count)
}

for image in pngImages {
    icoData.append(image)
}
try icoData.write(to: buildIconsURL.appendingPathComponent("cricket.ico"))
