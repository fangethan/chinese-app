import ExpoModulesCore
import Vision

/// Reads Chinese (Simplified + Traditional) and English text lines from an image file, on the device.
public class ShengOcrModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ShengOcr")

    AsyncFunction("recognizeChinese") { (uri: URL, promise: Promise) in
      let request = VNRecognizeTextRequest { request, error in
        if let error = error {
          promise.reject("ERR_OCR", error.localizedDescription)
          return
        }
        let observations = (request.results as? [VNRecognizedTextObservation]) ?? []
        // Top to bottom, then left to right (Vision's origin is bottom-left).
        let sorted = observations.sorted {
          abs($0.boundingBox.midY - $1.boundingBox.midY) > 0.01
            ? $0.boundingBox.midY > $1.boundingBox.midY
            : $0.boundingBox.minX < $1.boundingBox.minX
        }
        promise.resolve(sorted.compactMap { $0.topCandidates(1).first?.string })
      }
      request.recognitionLevel = .accurate
      // Chinese must be listed first; English is the only language that can be paired with it.
      request.recognitionLanguages = ["zh-Hans", "zh-Hant", "en-US"]
      request.usesLanguageCorrection = true

      DispatchQueue.global(qos: .userInitiated).async {
        do {
          try VNImageRequestHandler(url: uri, options: [:]).perform([request])
        } catch {
          promise.reject("ERR_OCR", error.localizedDescription)
        }
      }
    }
  }
}
