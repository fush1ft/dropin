package io.github.fush1ft.dropin.voice

import java.util.concurrent.atomic.AtomicInteger

/**
 * Shared state between [WakeWordService] (which owns the microphone) and the
 * JS-facing [DropinVoiceModule]. The service outlives the React context when
 * the screen is off, so it reports through here instead of holding the module.
 */
object WakeWordState {
  @Volatile var listener: ((keyword: String, timestampMs: Long, count: Int) -> Unit)? = null
  @Volatile var running = false
  /** While paused the service releases the microphone so the app can record a command. */
  @Volatile var paused = false
  @Volatile var lastError: String? = null
  val detections = AtomicInteger(0)
}
