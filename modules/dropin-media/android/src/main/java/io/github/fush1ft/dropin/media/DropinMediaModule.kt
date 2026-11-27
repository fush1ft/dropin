package io.github.fush1ft.dropin.media

import android.content.Context
import android.media.AudioManager
import android.os.SystemClock
import android.view.KeyEvent
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Controls whatever app is playing music (Spotify on the reference setup) by
 * sending system media key events. This needs no permission, no Spotify SDK
 * and no network, which is what the offline "next song" fallback relies on.
 */
class DropinMediaModule : Module() {
  private val audioManager: AudioManager
    get() = appContext.reactContext?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
      ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("DropinMedia")

    AsyncFunction("sendMediaKey") { action: String ->
      val keyCode = when (action) {
        "next" -> KeyEvent.KEYCODE_MEDIA_NEXT
        "previous" -> KeyEvent.KEYCODE_MEDIA_PREVIOUS
        "playPause" -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
        "play" -> KeyEvent.KEYCODE_MEDIA_PLAY
        "pause" -> KeyEvent.KEYCODE_MEDIA_PAUSE
        else -> throw IllegalArgumentException("Unknown media action: $action")
      }
      val now = SystemClock.uptimeMillis()
      audioManager.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, keyCode, 0))
      audioManager.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, keyCode, 0))
    }

    Function("isMusicActive") {
      audioManager.isMusicActive
    }
  }
}
