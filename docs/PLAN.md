# DropIn — Plan

## Decisions

| Topic | Decision |
|---|---|
| Purpose | Voice assistant for skiing / snowboarding |
| Platform | React Native (Expo, TypeScript). Android first (reference phone: Pixel 10a), iOS later from the same code |
| Language | English is the primary language; Czech is a built-in option (app setting, or follow the phone) |
| Activation | Own wake word, **“Hey DropIn”**, always listening during a ride |
| AI provider | **Groq for everything AI**: speech-to-text (Whisper), the assistant model with tool calls, English TTS (Orpheus) |
| Backend | **None.** The phone calls Groq directly with the user's own key (stored in Keystore/Keychain via `expo-secure-store`) |
| Offline fallback | “next song” / “další písnička” and “speed” / “rychlost” work without signal |
| Music | Spotify, via the Spotify App Remote SDK |
| Jump timing | Automatic estimate of the next strong beat; spoken countdown in the headphones |
| Telemetry | Speed, altitude and vertical, jump airtime, runs and distance |
| Search | Resort info, weather and avalanche conditions, navigation in the resort |

## What runs where

| Part | Where |
|---|---|
| Wake word, end-of-speech detection, offline Whisper | On device — sherpa-onnx in a native module (Kotlin; Swift later). Never the cloud: streaming the mic would drain battery and data |
| Speech-to-text | Groq `whisper-large-v3-turbo`, language set from the app language |
| Assistant | A Groq chat model with tool calling (model picked from Groq's current list) |
| Voice (English) | Groq Orpheus TTS |
| Voice (Czech, and everything offline) | Platform TTS (`expo-speech`) — Groq has no Czech voice |
| Music control (Android) | System media keys from a native module (`modules/dropin-media`) — works with Spotify and any player, offline, no Spotify SDK or developer registration |
| Jump countdown audio, Spotify playback position | Native module — timing needs millisecond precision and must survive the JS thread being paused |
| Weather | Open-Meteo |
| Pistes and lifts | OpenStreetMap |

Voice command flow: wake word → duck music → record until silence → Groq
speech-to-text → Groq model picks a tool → tool runs → spoken answer → music
back to full volume. If Groq is unreachable or slow (~2 s), the offline path
handles “next song” and “speed”.

## Reuse from Summarised

Summarised (`fush1ft/summarised`) is native Kotlin, so it shares no code with
the React Native layer. What carries over:

- **sherpa-onnx** usage (planned there for diarization and Whisper) — the
  Android side of DropIn's audio module uses the same library for keyword
  spotting (“Hey DropIn”, no training needed), voice-activity detection and
  Whisper tiny.
- The consented, checksum-verified **model download** design.
- The **bring-your-own-key** pattern (encrypted storage, no backend).
- The **CI / release** workflow shape (APK built from a commit, published
  under Releases).

## Milestones

| # | Milestone | Target date |
|---|---|---|
| 1 | **Technology spike** — test lab in the app: wake word in the background with the screen off, music control, Groq voice round trip, barometer, battery. Voice confirmed on the Pixel 10a with the screen off; battery in the cold still to measure | 6 Dec 2026 |
| 2 | **Foundation** — Expo project, English + Czech, Groq key storage and test, CI APK. Done in v0.1.0 | 13 Dec 2026 |
| 3 | Voice core: wake word, Groq speech-to-text and assistant, TTS, Spotify control, offline fallback. In progress: all but the offline fallback is built (0.3.1) | 23 Dec 2026 |
| 4 | Telemetry: speed, altitude, airtime, runs, day summary | 6 Jan 2027 |
| 5 | “Preparing for jump”: beat estimate and spoken countdown | 17 Jan 2027 |
| 6 | Search: resort info, weather, avalanche, nearest lift / hut | 24 Jan 2027 |
| 7 | Testing on the slope, fixes | 31 Jan 2027 |
| 8 | Final build and presentation | 7 Feb 2027 |

## Wake word (“Hey DropIn”)

- Model: sherpa-onnx `kws-zipformer-gigaspeech-3.3M` (English, int8, ~5 MB),
  fetched and checksum-verified by `scripts/fetch-voice-deps.sh`.
- Keyword tokens in `modules/dropin-voice/android/src/main/assets/kws/keywords.txt`
  were produced with the model's own `bpe.model` (sentencepiece):
  `HEY DROP IN → ▁HE Y ▁DR O P ▁IN`, plus the `DROPIN` variant.
- Desk check with synthetic speech (espeak-ng, two voices) through the same
  model and settings: 6/6 “Hey DropIn” phrases detected, 0/10 unrelated
  phrases. The one false hit was the near-identical “hey, drop it in the box”;
  raising the threshold to 0.3–0.4 did not remove it and started missing real
  ones, so the default (score 1.5, threshold 0.25) stays until real-voice tests.
- Runs in a microphone foreground service (`WakeWordService`), so it keeps
  listening with the screen off and beeps natively on a hit.

## End of the question

- Silero VAD (~640 KB, through sherpa-onnx) stops the recording after 0.8 s of
  silence, or after 10 s. If nobody speaks within 4 s, nothing is sent to Groq.
- The wake word is recognised 0.2–0.5 s after it was said, so the question
  starts with the last 0.6 s of audio. That makes “Hey DropIn, next song” work in
  one breath: with synthetic speech (3 voices, 6 commands, pauses of 0–2.5 s)
  4 of 396 variants failed instead of 142, all of them a very short “pause”
  said right after the wake word.
- Desk check on the wake word model's sample recordings, in the same loop as
  `WakeWordService`: recording stopped about 0.5–1.5 s after the last word, also
  with synthetic wind noise 10 dB below the speech. Noise alone never counted as
  speech. With white noise as loud as the voice it cut off early or missed the
  speech, so a mic inside the helmet matters.
- The music is turned down with "may duck" audio focus from the wake word until
  the headless task ends, i.e. until the answer has been spoken.

## Risks

- **Beat timing accuracy.** Spotify no longer gives new apps beat data and its
  audio cannot be captured by other apps, so the beat position is estimated
  (tempo from public databases by ISRC + structure heuristics + Spotify's
  playback position). Expect it to be the least precise feature; jump feedback
  after landing is used to correct the estimate per track.
- **Wind noise / mic in a pocket** — recommend a headset with a mic in the helmet.
- **No signal on the mountain** — only the offline commands and telemetry work.
- **Battery in the cold** — measure in milestone 1.
- **Spotify Free** limits skips per hour.
- **API key on the phone** — fine for personal use; each user brings their own key.
