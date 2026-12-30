# DropIn

A voice assistant for skiing and snowboarding. Say **“Hey DropIn”** on the
slope to control Spotify, hear your speed and stats, get a spoken countdown to
the next beat drop for your jump, and ask about the resort, weather and
avalanche conditions.

- **English first, Czech built in** — switch in Settings, or follow the phone.
- **No backend.** Everything runs on the phone; AI requests go straight from
  the phone to [Groq](https://groq.com) with your own API key, stored encrypted
  on the device.
- **Offline fallback** for the two things you need without signal:
  “next song” and “speed”.
- React Native (Expo), Android first; iOS later from the same code.

> **Status: 0.3 — test lab.** Say “Hey DropIn, next song” and the music skips,
> or ask a question and hear the answer, with the screen off too. The app also
> has a test lab for each building block. Offline commands and ride mode come
> next — see [`docs/PLAN.md`](docs/PLAN.md).

## Install on Android

Every push to `main` or `dev` builds an APK in
[Actions → CI](../../actions/workflows/ci.yml) (artifact `dropin-apk`), and
tagged versions are published under [Releases](../../releases). The APK is for
arm64 phones and is signed with a debug key for now.

## Develop

```bash
npm install
npm run fetch-voice-deps   # sherpa-onnx + wake word model (checksum-verified, not committed)
npm run typecheck && npm run lint && npm test
npm run android   # builds a development build and runs it on a connected phone
```

Native folders (`android/`, `ios/`) are generated from `app.json` with
`npx expo prebuild` and are not committed.

## Getting a Groq key

Create one at [console.groq.com/keys](https://console.groq.com/keys) and paste
it into **Settings → Groq API key** in the app. Use **Test connection** to
check it.
