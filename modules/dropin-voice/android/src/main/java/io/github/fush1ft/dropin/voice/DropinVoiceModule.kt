package io.github.fush1ft.dropin.voice

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class DropinVoiceModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("DropinVoice")

    Events("onWakeWord")

    OnCreate {
      WakeWordState.listener = { keyword, timestampMs, count ->
        sendEvent(
          "onWakeWord",
          mapOf("keyword" to keyword, "timestamp" to timestampMs.toDouble(), "count" to count),
        )
      }
    }

    OnDestroy {
      WakeWordState.listener = null
    }

    /** Starts listening for "Hey DropIn". Call while the app is on screen. */
    AsyncFunction("startListening") {
      if (context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
        throw CodedException("ERR_NO_MIC_PERMISSION", "Microphone permission not granted", null)
      }
      WakeWordState.paused = false
      val intent = Intent(context, WakeWordService::class.java)
      // Both calls return a ComponentName, which Expo cannot send to JS, so
      // the result is dropped explicitly.
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
      Unit
    }

    AsyncFunction("stopListening") {
      context.stopService(Intent(context, WakeWordService::class.java))
      Unit
    }

    /** Releases (true) or retakes (false) the microphone without stopping the service. */
    Function("setPaused") { paused: Boolean ->
      WakeWordState.paused = paused
    }

    Function("getStatus") {
      mapOf(
        "running" to WakeWordState.running,
        "paused" to WakeWordState.paused,
        "detections" to WakeWordState.detections.get(),
        "error" to WakeWordState.lastError,
      )
    }
  }
}
