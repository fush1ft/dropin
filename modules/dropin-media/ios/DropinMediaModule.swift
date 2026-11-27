import ExpoModulesCore

// iOS cannot send media keys to other apps; Spotify will be controlled through
// the Spotify iOS SDK when the iOS version is built. Until then these calls
// fail clearly instead of silently doing nothing.
public class DropinMediaModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DropinMedia")

    AsyncFunction("sendMediaKey") { (_: String) in
      throw Exception(name: "ERR_UNSUPPORTED", description: "Media control is not available on iOS yet")
    }

    Function("isMusicActive") { () -> Bool in
      false
    }
  }
}
