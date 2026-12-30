package io.github.fush1ft.dropin.voice

import java.io.File
import java.util.concurrent.atomic.AtomicInteger

/**
 * Shared state between [WakeWordService] (which owns the microphone) and the
 * JS-facing [DropinVoiceModule]. The service outlives the React context when
 * the screen is off, so it reports through here instead of holding the module.
 */
object WakeWordState {
  @Volatile var listener: ((keyword: String, timestampMs: Long, count: Int) -> Unit)? = null
  @Volatile var running = false
  /** Record a question after each wake word and pass its file to [onQuestion]. */
  @Volatile var askAfterWake = false
  /** Must call `done` once the question is dealt with; the music stays quiet until then. */
  @Volatile var onQuestion: ((file: File, done: () -> Unit) -> Unit)? = null
  @Volatile var lastError: String? = null
  val detections = AtomicInteger(0)
}
