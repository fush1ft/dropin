package io.github.fush1ft.dropin.voice

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import com.facebook.react.jstasks.HeadlessJsTaskEventListener
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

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
      WakeWordState.onQuestion = ::startQuestionTask
    }

    OnDestroy {
      WakeWordState.listener = null
      WakeWordState.onQuestion = null
    }

    /** Starts listening for "Hey DropIn". Call while the app is on screen. */
    AsyncFunction("startListening") {
      if (context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
        throw CodedException("ERR_NO_MIC_PERMISSION", "Microphone permission not granted", null)
      }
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

    Function("setAskAfterWake") { enabled: Boolean ->
      WakeWordState.askAfterWake = enabled
    }

    Function("getStatus") {
      mapOf(
        "running" to WakeWordState.running,
        "askAfterWake" to WakeWordState.askAfterWake,
        "detections" to WakeWordState.detections.get(),
        "error" to WakeWordState.lastError,
      )
    }
  }

  /**
   * A headless task rather than an event: React Native stops JS timers while
   * the app is off screen unless a headless task is running.
   */
  private fun startQuestionTask(file: File, done: () -> Unit) {
    val reactContext = appContext.reactContext as? ReactContext ?: return done()
    val data = Arguments.createMap().apply { putString("uri", Uri.fromFile(file).toString()) }
    UiThreadUtil.runOnUiThread {
      val tasks = HeadlessJsTaskContext.getInstance(reactContext)
      val questionId = tasks.startTask(HeadlessJsTaskConfig(QUESTION_TASK, data, QUESTION_TIMEOUT_MS, true))
      tasks.addTaskEventListener(object : HeadlessJsTaskEventListener {
        override fun onHeadlessJsTaskStart(taskId: Int) = Unit

        // Also called when the task times out.
        override fun onHeadlessJsTaskFinish(taskId: Int) {
          if (taskId != questionId) return
          tasks.removeTaskEventListener(this)
          done()
        }
      })
    }
  }

  private companion object {
    /** Must match the name registered in src/voice/question-task.ts. */
    const val QUESTION_TASK = "DropInQuestion"
    const val QUESTION_TIMEOUT_MS = 90_000L
  }
}
