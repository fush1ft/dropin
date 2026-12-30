/**
 * UI strings. English is the source of truth: every key added here must also
 * be added to `cs`, which the type below enforces and a unit test double-checks
 * (non-empty values, matching `{placeholders}`).
 */
export const en = {
  appName: 'DropIn',

  homeTitle: 'DropIn',
  homeTagline: 'Your voice assistant for the slope.',
  setupHeading: 'Setup',
  setupGroqKey: 'Groq API key',
  setupGroqKeyMissing: 'Not set — the assistant needs it to understand you.',
  setupGroqKeySaved: 'Saved on this phone.',
  setupLanguage: 'Language',
  rideHeading: 'Ride mode',
  rideComingSoon:
    'Ride mode is put together in the next milestone. Until then, try each building block — wake word, music control and the Groq voice round trip — in the test lab.',
  openSettings: 'Open settings',

  settingsTitle: 'Settings',
  languageHeading: 'Language',
  languageHint: 'Used for the app and, later, for what the assistant says.',
  languageSystem: 'System default ({language})',
  languageEnglish: 'English',
  languageCzech: 'Čeština',

  groqHeading: 'Groq API key',
  groqHint:
    'DropIn has no server: your phone talks to Groq directly with your own key, which is stored encrypted on this device only.',
  groqGetKey: 'Get a key at console.groq.com',
  groqPlaceholder: 'gsk_…',
  groqSave: 'Save key',
  groqTest: 'Test connection',
  groqRemove: 'Remove key',
  groqSaved: 'Key saved.',
  groqRemoved: 'Key removed.',
  groqEmpty: 'Paste a key first.',
  groqTesting: 'Testing…',
  groqOk: 'Connected — {count} models available.',
  groqInvalidKey: 'Groq rejected this key. Check that it was copied whole.',
  groqNetwork: 'Could not reach Groq. Check your connection.',
  groqHttp: 'Groq answered with an error (HTTP {status}). Try again later.',
  groqNoKey: 'Save a key before testing it.',
  appVersion: 'DropIn version {version}',

  openLab: 'Open test lab',
  labTitle: 'Test lab',
  labIntro:
    'Checks each building block on this phone before the assistant is put together. Try it with music playing in Spotify.',
  labMusicHeading: 'Music control',
  labMusicHint: 'Works offline and with any player, using the phone’s media keys.',
  labMusicPrevious: 'Previous',
  labMusicPlayPause: 'Play / pause',
  labMusicNext: 'Next song',
  labMusicPlaying: 'Music playing: {state}',
  labYes: 'yes',
  labNo: 'no',
  labVoiceHeading: 'Voice round trip (Groq)',
  labVoiceHint:
    'Records {seconds} seconds, sends it to Groq speech-to-text, asks the assistant model and reads the answer aloud.',
  labVoiceRecord: 'Record and ask',
  labVoiceRecording: 'Listening… {seconds} s',
  labVoiceWorking: 'Sending to Groq…',
  labVoiceNoKey: 'Save a Groq key in Settings first.',
  labVoiceNoMic: 'Microphone permission is needed for this test.',
  labVoiceNoModel: 'This key has no chat model available.',
  labVoiceHeard: 'Heard: “{text}”',
  labVoiceAnswer: 'Answer: {text}',
  labVoiceTimings: 'Speech-to-text {stt} ms · answer {chat} ms · model {model}',
  labVoiceFailed: 'Failed: {reason}',
  labVoiceFailedAt: 'Failed at {stage}: {reason}',
  labStageRecording: 'recording',
  labStageStt: 'speech-to-text',
  labStageModels: 'model list',
  labStageChat: 'answer',
  labStageMusic: 'music control',
  voiceNotUnderstood: 'I did not catch that, try again.',
  groqTimeout: 'Groq did not answer in time.',
  groqNetworkDetail: 'Could not reach Groq ({detail}).',
  labSensorsHeading: 'Sensors',
  labBarometer: 'Barometer: {value}',
  labBarometerMissing: 'not available',
  labBattery: 'Battery: {value} %',
  labWakeHeading: 'Wake word “Hey DropIn”',
  labWakeHint:
    'Runs on the phone, no internet needed. Keeps listening with the screen off; you hear a beep when it catches “Hey DropIn”.',
  labWakeStart: 'Start listening',
  labWakeStop: 'Stop listening',
  labWakeListening: 'Listening — say “Hey DropIn”.',
  labWakeStopped: 'Not listening.',
  labWakeCount: 'Detected {count}× · last at {time}',
  labWakeNone: 'Nothing detected yet.',
  labWakeAutoAsk: 'After “Hey DropIn”, record a question or command and send it to Groq',
  labWakeError: 'Wake word stopped: {reason}',
  assistantSystemPrompt:
    'You are DropIn, a voice assistant for skiers and snowboarders. Answer in English, in one or two short spoken sentences. To control the music, call control_music instead of answering.',
} as const;

export type StringKey = keyof typeof en;
export type Strings = Record<StringKey, string>;

export const cs: Strings = {
  appName: 'DropIn',

  homeTitle: 'DropIn',
  homeTagline: 'Tvůj hlasový asistent na svah.',
  setupHeading: 'Nastavení',
  setupGroqKey: 'API klíč ke Groqu',
  setupGroqKeyMissing: 'Chybí — bez něj ti asistent nebude rozumět.',
  setupGroqKeySaved: 'Uložený v tomhle telefonu.',
  setupLanguage: 'Jazyk',
  rideHeading: 'Režim jízdy',
  rideComingSoon:
    'Režim jízdy se složí v dalším kroku. Do té doby si jednotlivé části — probouzení, ovládání hudby a hlas přes Groq — vyzkoušej v testovací laboratoři.',
  openSettings: 'Otevřít nastavení',

  settingsTitle: 'Nastavení',
  languageHeading: 'Jazyk',
  languageHint: 'Platí pro appku a později i pro to, co říká asistent.',
  languageSystem: 'Podle systému ({language})',
  languageEnglish: 'English',
  languageCzech: 'Čeština',

  groqHeading: 'API klíč ke Groqu',
  groqHint:
    'DropIn nemá žádný server: telefon se ke Groqu připojuje přímo s tvým vlastním klíčem, který je uložený zašifrovaně jen v tomhle zařízení.',
  groqGetKey: 'Klíč získáš na console.groq.com',
  groqPlaceholder: 'gsk_…',
  groqSave: 'Uložit klíč',
  groqTest: 'Otestovat připojení',
  groqRemove: 'Smazat klíč',
  groqSaved: 'Klíč uložen.',
  groqRemoved: 'Klíč smazán.',
  groqEmpty: 'Nejdřív vlož klíč.',
  groqTesting: 'Testuji…',
  groqOk: 'Připojeno — dostupných modelů: {count}.',
  groqInvalidKey: 'Groq tenhle klíč odmítl. Zkontroluj, že je zkopírovaný celý.',
  groqNetwork: 'Groq není dostupný. Zkontroluj připojení.',
  groqHttp: 'Groq vrátil chybu (HTTP {status}). Zkus to později.',
  groqNoKey: 'Před testem klíč nejdřív ulož.',
  appVersion: 'DropIn verze {version}',

  openLab: 'Otevřít testovací laboratoř',
  labTitle: 'Testovací laboratoř',
  labIntro:
    'Ověří jednotlivé části v tomhle telefonu, než se z nich složí asistent. Zkoušej to s hudbou puštěnou ve Spotify.',
  labMusicHeading: 'Ovládání hudby',
  labMusicHint: 'Funguje offline a s jakýmkoli přehrávačem, přes mediální tlačítka telefonu.',
  labMusicPrevious: 'Předchozí',
  labMusicPlayPause: 'Přehrát / pauza',
  labMusicNext: 'Další písnička',
  labMusicPlaying: 'Hraje hudba: {state}',
  labYes: 'ano',
  labNo: 'ne',
  labVoiceHeading: 'Hlas tam a zpět (Groq)',
  labVoiceHint:
    'Nahraje {seconds} sekundy, pošle je do Groqu na převod na text, zeptá se modelu asistenta a odpověď přečte nahlas.',
  labVoiceRecord: 'Nahrát a zeptat se',
  labVoiceRecording: 'Poslouchám… {seconds} s',
  labVoiceWorking: 'Posílám do Groqu…',
  labVoiceNoKey: 'Nejdřív ulož klíč ke Groqu v nastavení.',
  labVoiceNoMic: 'Pro tenhle test je potřeba povolit mikrofon.',
  labVoiceNoModel: 'S tímhle klíčem není dostupný žádný chatovací model.',
  labVoiceHeard: 'Slyšel jsem: „{text}“',
  labVoiceAnswer: 'Odpověď: {text}',
  labVoiceTimings: 'Převod řeči {stt} ms · odpověď {chat} ms · model {model}',
  labVoiceFailed: 'Nepovedlo se: {reason}',
  labVoiceFailedAt: 'Selhalo při kroku {stage}: {reason}',
  labStageRecording: 'nahrávání',
  labStageStt: 'převod řeči',
  labStageModels: 'seznam modelů',
  labStageChat: 'odpověď',
  labStageMusic: 'ovládání hudby',
  voiceNotUnderstood: 'Nerozuměl jsem, zkus to znovu.',
  groqTimeout: 'Groq neodpověděl včas.',
  groqNetworkDetail: 'Groq není dostupný ({detail}).',
  labSensorsHeading: 'Senzory',
  labBarometer: 'Barometr: {value}',
  labBarometerMissing: 'není k dispozici',
  labBattery: 'Baterie: {value} %',
  labWakeHeading: 'Probouzení „Hey DropIn“',
  labWakeHint:
    'Běží přímo v telefonu, bez internetu. Poslouchá i se zhasnutým displejem; když zachytí „Hey DropIn“, pípne.',
  labWakeStart: 'Začít poslouchat',
  labWakeStop: 'Přestat poslouchat',
  labWakeListening: 'Poslouchám — řekni „Hey DropIn“.',
  labWakeStopped: 'Neposlouchám.',
  labWakeCount: 'Zachyceno {count}× · naposledy v {time}',
  labWakeNone: 'Zatím nic nezachyceno.',
  labWakeAutoAsk: 'Po „Hey DropIn“ nahrát otázku nebo příkaz a poslat ho do Groqu',
  labWakeError: 'Probouzení se zastavilo: {reason}',
  assistantSystemPrompt:
    'Jsi DropIn, hlasový asistent pro lyžaře a snowboardisty. Odpovídej česky, jednou nebo dvěma krátkými větami k poslechu. Hudbu ovládej voláním control_music, ne odpovědí.',
};

/** Replaces `{name}` placeholders with values from `params`. */
export function format(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}
