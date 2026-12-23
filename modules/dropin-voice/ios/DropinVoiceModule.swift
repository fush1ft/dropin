import ExpoModulesCore

// The iOS wake word (sherpa-onnx + an audio background session) comes with the
// iOS version. Until then the calls fail clearly instead of doing nothing.
public class DropinVoiceModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DropinVoice")

    Events("onWakeWord")

    AsyncFunction("startListening") {
      throw Exception(name: "ERR_UNSUPPORTED", description: "Wake word is not available on iOS yet")
    }

    AsyncFunction("stopListening") {}

    Function("setAskAfterWake") { (_: Bool) in }

    Function("getStatus") { () -> [String: Any?] in
      ["running": false, "askAfterWake": false, "detections": 0, "error": nil]
    }
  }
}
