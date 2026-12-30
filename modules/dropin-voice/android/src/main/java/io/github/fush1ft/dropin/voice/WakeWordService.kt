package io.github.fush1ft.dropin.voice

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.ToneGenerator
import android.os.Build
import android.os.IBinder
import android.util.Log
import com.k2fsa.sherpa.onnx.FeatureConfig
import com.k2fsa.sherpa.onnx.KeywordSpotter
import com.k2fsa.sherpa.onnx.KeywordSpotterConfig
import com.k2fsa.sherpa.onnx.OnlineModelConfig
import com.k2fsa.sherpa.onnx.OnlineTransducerModelConfig
import com.k2fsa.sherpa.onnx.SileroVadModelConfig
import com.k2fsa.sherpa.onnx.Vad
import com.k2fsa.sherpa.onnx.VadModelConfig
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Foreground service that listens for "Hey DropIn" with sherpa-onnx keyword
 * spotting, entirely on the phone. A microphone foreground service is what
 * lets Android keep the mic open with the screen off; it must be started while
 * the app is in the foreground.
 */
class WakeWordService : Service() {
  @Volatile private var active = false
  private var worker: Thread? = null
  /** Counts questions, so that a finished one does not turn the music up during the next. */
  @Volatile private var turn = 0

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      stopSelf()
      return START_NOT_STICKY
    }
    startInForeground()
    if (worker == null) {
      active = true
      WakeWordState.running = true
      WakeWordState.lastError = null
      worker = Thread(::listen, "DropInWakeWord").also { it.start() }
    }
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    active = false
    worker?.join(2000)
    worker = null
    restoreMusic()
    WakeWordState.running = false
    super.onDestroy()
  }

  private fun listen() {
    var spotter: KeywordSpotter? = null
    var vad: Vad? = null
    var record: AudioRecord? = null
    try {
      if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
        throw IllegalStateException("Microphone permission not granted")
      }
      spotter = KeywordSpotter(assets, spotterConfig())
      val stream = spotter.createStream()
      vad = Vad(assets, vadConfig())
      val minBuffer = AudioRecord.getMinBufferSize(SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
      record = AudioRecord(
        MediaRecorder.AudioSource.VOICE_RECOGNITION,
        SAMPLE_RATE,
        AudioFormat.CHANNEL_IN_MONO,
        AudioFormat.ENCODING_PCM_16BIT,
        maxOf(minBuffer, CHUNK_SAMPLES * 2) * 2,
      )
      check(record.state == AudioRecord.STATE_INITIALIZED) { "Microphone could not be opened" }

      val buffer = ShortArray(CHUNK_SAMPLES)
      val recent = ShortArray(PRE_ROLL_SAMPLES)
      record.startRecording()
      while (active) {
        val read = record.read(buffer, 0, buffer.size)
        if (read <= 0) continue
        recent.copyInto(recent, 0, read)
        buffer.copyInto(recent, recent.size - read, 0, read)
        stream.acceptWaveform(FloatArray(read) { buffer[it] / 32768f }, SAMPLE_RATE)
        while (spotter.isReady(stream)) {
          spotter.decode(stream)
          val keyword = spotter.getResult(stream).keyword
          if (keyword.isNotBlank()) {
            // The stream must be reset right after a hit, or it fires again.
            spotter.reset(stream)
            onDetected(keyword)
            if (WakeWordState.askAfterWake) {
              recordQuestion(record, vad, recent)
              recent.fill(0)
            }
          }
        }
      }
      record.stop()
      stream.release()
    } catch (error: Throwable) {
      Log.e(TAG, "Wake word listening failed", error)
      WakeWordState.lastError = error.message ?: error.javaClass.simpleName
      stopSelf()
    } finally {
      record?.release()
      vad?.release()
      spotter?.release()
    }
  }

  /**
   * Records the question until the speaker stops, from the microphone this
   * service already holds, so it works with the screen off. The music is
   * quieter from here until the question has been answered.
   *
   * The wake word is recognised up to half a second after it was said, so the
   * question starts with the [recent] audio. Otherwise "Hey DropIn, next song"
   * in one breath loses its beginning.
   */
  private fun recordQuestion(record: AudioRecord, vad: Vad, recent: ShortArray) {
    val thisTurn = ++turn
    lowerMusic()
    vad.reset()
    vad.clear()
    val pcm = ShortArray(SAMPLE_RATE * MAX_QUESTION_SECONDS)
    recent.copyInto(pcm)
    vad.acceptWaveform(FloatArray(recent.size) { recent[it] / 32768f })
    var filled = recent.size
    var heardSpeech = false
    while (active && filled < pcm.size) {
      // The detector queues a segment once speech is followed by enough silence.
      if (!vad.empty()) {
        val speech = vad.front()
        if (speech.start + speech.samples.size > recent.size + CHUNK_SAMPLES) break
        // Only the end of the wake word itself: keep waiting for the question.
        vad.pop()
        heardSpeech = false
        continue
      }
      if (!heardSpeech && filled >= recent.size + SAMPLE_RATE * MAX_SILENCE_SECONDS) break
      val start = filled
      val read = record.read(pcm, start, minOf(CHUNK_SAMPLES, pcm.size - start))
      if (read < 0) throw IllegalStateException("Recording the question failed ($read)")
      filled += read
      vad.acceptWaveform(FloatArray(read) { pcm[start + it] / 32768f })
      heardSpeech = heardSpeech || vad.isSpeechDetected()
    }
    val onQuestion = WakeWordState.onQuestion
    if (!active || !heardSpeech || onQuestion == null) {
      Log.i(TAG, "No question after the wake word")
      restoreMusic()
      return
    }
    val file = File(cacheDir, "question.wav")
    file.writeBytes(wav(pcm.copyOf(filled)))
    Log.i(TAG, "Recorded a question (${filled * 1000L / SAMPLE_RATE} ms)")
    onQuestion(file) { if (thisTurn == turn) restoreMusic() }
  }

  private val musicFocus by lazy {
    AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
      .setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_ASSISTANT)
          .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
          .build(),
      )
      .build()
  }

  /** Android turns other players down while this app holds "may duck" audio focus. */
  private fun lowerMusic() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val result = getSystemService(AudioManager::class.java).requestAudioFocus(musicFocus)
    Log.i(TAG, "Lowering the music: ${result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED}")
  }

  private fun restoreMusic() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    getSystemService(AudioManager::class.java).abandonAudioFocusRequest(musicFocus)
  }

  /** 16-bit mono PCM with a standard 44-byte WAV header. */
  private fun wav(pcm: ShortArray): ByteArray {
    val dataSize = pcm.size * 2
    return ByteBuffer.allocate(44 + dataSize).order(ByteOrder.LITTLE_ENDIAN).apply {
      put("RIFF".toByteArray()).putInt(36 + dataSize).put("WAVEfmt ".toByteArray())
      putInt(16).putShort(1).putShort(1).putInt(SAMPLE_RATE).putInt(SAMPLE_RATE * 2).putShort(2).putShort(16)
      put("data".toByteArray()).putInt(dataSize)
      asShortBuffer().put(pcm)
    }.array()
  }

  private fun onDetected(keyword: String) {
    val count = WakeWordState.detections.incrementAndGet()
    Log.i(TAG, "Detected $keyword (#$count)")
    // Audible confirmation from native code, so it works even when JS is paused.
    try {
      ToneGenerator(AudioManager.STREAM_MUSIC, 80).apply {
        startTone(ToneGenerator.TONE_PROP_BEEP2, 200)
      }
    } catch (_: RuntimeException) {
    }
    WakeWordState.listener?.invoke(keyword, System.currentTimeMillis(), count)
  }

  private fun spotterConfig() = KeywordSpotterConfig(
    featConfig = FeatureConfig(sampleRate = SAMPLE_RATE, featureDim = 80),
    modelConfig = OnlineModelConfig(
      transducer = OnlineTransducerModelConfig(
        encoder = "$MODEL_DIR/encoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
        decoder = "$MODEL_DIR/decoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
        joiner = "$MODEL_DIR/joiner-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
      ),
      tokens = "$MODEL_DIR/tokens.txt",
      modelType = "zipformer2",
      numThreads = 1,
    ),
    keywordsFile = "$MODEL_DIR/keywords.txt",
  )

  private fun vadConfig() = VadModelConfig(
    sileroVadModelConfig = SileroVadModelConfig(
      model = "$MODEL_DIR/silero_vad.onnx",
      // Long enough for a breath in the middle of a sentence.
      minSilenceDuration = 0.8f,
      // Short enough for a quick "pause".
      minSpeechDuration = 0.1f,
      maxSpeechDuration = MAX_QUESTION_SECONDS * 2f,
    ),
    sampleRate = SAMPLE_RATE,
  )

  private fun startInForeground() {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Listening for “Hey DropIn”", NotificationManager.IMPORTANCE_LOW),
      )
    }
    val openApp = packageManager.getLaunchIntentForPackage(packageName)?.let {
      PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE)
    }
    val stop = PendingIntent.getService(
      this,
      1,
      Intent(this, WakeWordService::class.java).setAction(ACTION_STOP),
      PendingIntent.FLAG_IMMUTABLE,
    )
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL_ID)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this)
    }
    val notification = builder
      .setSmallIcon(applicationInfo.icon)
      .setContentTitle("DropIn")
      .setContentText("Listening for “Hey DropIn”")
      .setOngoing(true)
      .setContentIntent(openApp)
      .addAction(Notification.Action.Builder(null, "Stop", stop).build())
      .build()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
  }

  companion object {
    private const val TAG = "DropInWakeWord"
    private const val CHANNEL_ID = "dropin_listening"
    private const val NOTIFICATION_ID = 4201
    private const val SAMPLE_RATE = 16000
    private const val CHUNK_SAMPLES = SAMPLE_RATE / 10 // 100 ms
    private const val PRE_ROLL_SAMPLES = SAMPLE_RATE * 6 / 10 // 600 ms
    private const val MAX_QUESTION_SECONDS = 10
    /** Give up when nobody speaks after the wake word. */
    private const val MAX_SILENCE_SECONDS = 4
    private const val MODEL_DIR = "kws"
    const val ACTION_STOP = "io.github.fush1ft.dropin.voice.STOP"
  }
}
