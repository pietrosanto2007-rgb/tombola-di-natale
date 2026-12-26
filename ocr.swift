// Legge i testi di una foto con Vision (tutto sul Mac, niente va in rete). Uso: ocr foto
import Foundation
import Vision
import ImageIO
import CoreImage

// "ocr --qr testo" scrive invece il QR del telecomando (PNG)
if CommandLine.arguments.count > 2 && CommandLine.arguments[1] == "--qr" {
    let f = CIFilter(name: "CIQRCodeGenerator")!
    f.setValue(Data(CommandLine.arguments[2].utf8), forKey: "inputMessage")
    let q = f.outputImage!.transformed(by: CGAffineTransform(scaleX: 12, y: 12))
    let fondo = q.extent.insetBy(dx: -36, dy: -36)
    let png = CIContext().pngRepresentation(of: q.composited(over: CIImage(color: .white).cropped(to: fondo)),
                                            format: .RGBA8, colorSpace: CGColorSpaceCreateDeviceRGB())!
    FileHandle.standardOutput.write(png)
    exit(0)
}
guard CommandLine.arguments.count > 1,
      let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: CommandLine.arguments[1]) as CFURL, nil),
      let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else { exit(1) }
let props = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any]
let o = CGImagePropertyOrientation(rawValue: (props?[kCGImagePropertyOrientation] as? UInt32) ?? 1) ?? .up
let ctx = CIContext()

func leggi(_ im: CIImage) throws -> [VNRecognizedTextObservation] {
    guard let cg = ctx.createCGImage(im, from: im.extent) else { return [] }
    let req = VNRecognizeTextRequest()
    req.recognitionLevel = .accurate
    req.usesLanguageCorrection = false
    req.minimumTextHeight = 0.008
    try VNImageRequestHandler(cgImage: cg).perform([req])
    return req.results ?? []
}
// porta l'immagine all'origine, su fondo bianco
func posata(_ im: CIImage) -> CIImage {
    let spostata = im.transformed(by: CGAffineTransform(translationX: -im.extent.origin.x, y: -im.extent.origin.y))
    return spostata.composited(over: CIImage(color: .white).cropped(to: spostata.extent))
}

var foto = posata(CIImage(cgImage: img).oriented(o))
var letti = try leggi(foto)
// se la cartella è storta, la raddrizza e rilegge: le cifre singole si leggono molto meglio
let angoli = letti.map { r -> Double in
    atan2(Double(r.topRight.y - r.topLeft.y) * foto.extent.height, Double(r.topRight.x - r.topLeft.x) * foto.extent.width)
}.sorted()
if let ang = angoli.isEmpty ? nil : angoli[angoli.count / 2], abs(ang) > 0.05 {
    foto = posata(foto.transformed(by: CGAffineTransform(rotationAngle: -ang)))
    letti = try leggi(foto)
}
let W = Double(foto.extent.width), H = Double(foto.extent.height)

var out: [[String: Any]] = []
for obs in letti {
    guard let c = obs.topCandidates(1).first else { continue }
    let s = c.string
    // ogni parola separata, con la sua posizione
    for parte in s.split(separator: " ") {
        let r = (try? c.boundingBox(for: parte.startIndex..<parte.endIndex)) ?? obs
        let tl = r.topLeft, tr = r.topRight, bl = r.bottomLeft, br = r.bottomRight
        out.append([
            "t": String(parte), "riga": s,
            "x": Double(tl.x + tr.x + bl.x + br.x) / 4 * W,
            "y": (1 - Double(tl.y + tr.y + bl.y + br.y) / 4) * H,
            "h": hypot(Double(tl.x - bl.x) * W, Double(tl.y - bl.y) * H),
            "a": atan2(Double(tl.y - tr.y) * H, Double(tr.x - tl.x) * W)
        ])
    }
}
print(String(data: try JSONSerialization.data(withJSONObject: out), encoding: .utf8)!)
