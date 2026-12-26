import ExpoModulesCore
import ImageIO
import Speech
import Vision

/// Sheng's own native helpers: reading text in photos (Vision), checking offline speech support, and backups.
public class ShengOcrModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ShengOcr")

    /// Whether Apple can recognize speech in this language on the phone itself (offline), e.g. "zh-CN".
    Function("speechWorksOffline") { (locale: String) -> Bool in
      return SFSpeechRecognizer(locale: Locale(identifier: locale))?.supportsOnDeviceRecognition ?? false
    }

    /// Keeps a file that can be downloaded again out of the iCloud backup.
    Function("keepOutOfBackup") { (uri: URL) in
      var url = uri
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try url.setResourceValues(values)
    }

    AsyncFunction("recognizeChinese") { (uri: URL, promise: Promise) in
      // Vision can report an error both to the completion handler and by throwing: settle only once.
      let lock = NSLock()
      var settled = false
      func settle(_ block: () -> Void) {
        lock.lock()
        defer { lock.unlock() }
        if settled { return }
        settled = true
        block()
      }

      let request = VNRecognizeTextRequest { request, error in
        if let error = error {
          settle { promise.reject("ERR_OCR", error.localizedDescription) }
          return
        }
        let observations = (request.results as? [VNRecognizedTextObservation]) ?? []
        // Group into rows (similar height on the page), then read each row left to right.
        // Vision's origin is bottom-left, so higher midY = nearer the top.
        let byTop = observations.sorted { $0.boundingBox.midY > $1.boundingBox.midY }
        var rows: [[VNRecognizedTextObservation]] = []
        for o in byTop {
          if let last = rows.last?.first, abs(last.boundingBox.midY - o.boundingBox.midY) < last.boundingBox.height * 0.5 {
            rows[rows.count - 1].append(o)
          } else {
            rows.append([o])
          }
        }
        let lines = rows.flatMap { $0.sorted { $0.boundingBox.minX < $1.boundingBox.minX } }
          .compactMap { $0.topCandidates(1).first?.string }
        settle { promise.resolve(lines) }
      }
      request.recognitionLevel = .accurate
      // Chinese must be listed first; English is the only language that can be paired with it.
      request.recognitionLanguages = ["zh-Hans", "zh-Hant", "en-US"]
      request.usesLanguageCorrection = true

      DispatchQueue.global(qos: .userInitiated).async {
        do {
          // Camera photos are stored sideways with an EXIF orientation tag: pass it on so text reads upright.
          try VNImageRequestHandler(url: uri, orientation: Self.orientation(of: uri), options: [:]).perform([request])
        } catch {
          settle { promise.reject("ERR_OCR", error.localizedDescription) }
        }
      }
    }
  }

  private static func orientation(of url: URL) -> CGImagePropertyOrientation {
    guard
      let source = CGImageSourceCreateWithURL(url as CFURL, nil),
      let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
      let raw = props[kCGImagePropertyOrientation] as? UInt32,
      let value = CGImagePropertyOrientation(rawValue: raw)
    else { return .up }
    return value
  }
}
