import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import * as Battery from 'expo-battery';
import { File } from 'expo-file-system';
import { Barometer } from 'expo-sensors';
import { useEventListener } from 'expo';
import * as Speech from 'expo-speech';
import { useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';

import DropinMedia from '../../modules/dropin-media/src/DropinMediaModule';
import type { MediaAction } from '../../modules/dropin-media/src/DropinMedia.types';
import type { WakeWordStatus } from '../../modules/dropin-voice/src/DropinVoice.types';
import DropinVoice from '../../modules/dropin-voice/src/DropinVoiceModule';
import { chat, GroqError, listModels, pickChatModel, toFileUri, transcribe } from '@/groq/api';
import { useSettings } from '@/settings/settings-context';
import { Body, Button, Card } from '@/ui/components';
import { usePalette } from '@/ui/theme';

const RECORD_SECONDS = 4;

type VoiceState =
  | { phase: 'idle' }
  | { phase: 'recording'; secondsLeft: number }
  | { phase: 'working' }
  | { phase: 'done'; heard: string; answer: string; sttMs: number; chatMs: number; model: string }
  | { phase: 'error'; message: string };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export default function LabScreen() {
  const settings = useSettings();
  const { t, language } = settings;
  const palette = usePalette();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [musicActive, setMusicActive] = useState<boolean | null>(null);
  const [voice, setVoice] = useState<VoiceState>({ phase: 'idle' });
  const [pressure, setPressure] = useState<number | null | undefined>(undefined);
  const [battery, setBattery] = useState<number | null>(null);
  const chatModel = useRef<string | null>(null);
  const [wake, setWake] = useState<WakeWordStatus | null>(null);
  const [lastWake, setLastWake] = useState<{ count: number; time: string } | null>(null);
  const [autoAsk, setAutoAsk] = useState(false);
  const [wakeError, setWakeError] = useState<string | null>(null);
  const autoAskRef = useRef(false);
  const busyRef = useRef(false);

  useEffect(() => {
    const poll = () => {
      try {
        setMusicActive(DropinMedia.isMusicActive());
      } catch {
        setMusicActive(null);
      }
      try {
        setWake(DropinVoice.getStatus());
      } catch {
        setWake(null);
      }
    };
    poll();
    const timer = setInterval(poll, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let subscription: { remove: () => void } | null = null;
    let cancelled = false;
    Barometer.isAvailableAsync().then((available) => {
      if (cancelled) return;
      if (!available) {
        setPressure(null);
        return;
      }
      Barometer.setUpdateInterval(1000);
      subscription = Barometer.addListener(({ pressure: hPa }) => setPressure(hPa));
    });
    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, []);

  useEffect(() => {
    const read = () =>
      Battery.getBatteryLevelAsync()
        .then((level) => setBattery(level >= 0 ? Math.round(level * 100) : null))
        .catch(() => setBattery(null));
    read();
    const timer = setInterval(read, 60_000);
    return () => clearInterval(timer);
  }, []);

  const media = (action: MediaAction) => {
    DropinMedia.sendMediaKey(action).catch(() => undefined);
  };

  const describeError = (error: unknown): string => {
    if (error instanceof GroqError) {
      if (error.kind === 'invalid-key') return t('groqInvalidKey');
      if (error.kind === 'http') return t('groqHttp', { status: error.status ?? 0 });
      if (error.kind === 'timeout') return t('groqTimeout');
      return error.message && error.message !== 'Groq network' ? t('groqNetworkDetail', { detail: error.message }) : t('groqNetwork');
    }
    return error instanceof Error ? error.message : String(error);
  };

  const toggleWake = async () => {
    if (wake?.running) {
      await DropinVoice.stopListening();
      return;
    }
    setWakeError(null);
    const mic = await AudioModule.requestRecordingPermissionsAsync();
    if (!mic.granted) {
      setWakeError(t('labVoiceNoMic'));
      return;
    }
    if (Platform.OS === 'android' && Platform.Version >= 33) {
      // Only for the "listening" notification; listening works without it.
      await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS').catch(() => undefined);
    }
    await DropinVoice.startListening().catch((error: unknown) =>
      setWakeError(t('labVoiceFailed', { reason: describeError(error) })),
    );
  };

  const runVoiceTest = async () => {
    busyRef.current = true;
    try {
      await askOnce();
    } finally {
      busyRef.current = false;
    }
  };

  const askOnce = async () => {
    const key = await settings.readGroqKey();
    if (!key) {
      setVoice({ phase: 'error', message: t('labVoiceNoKey') });
      return;
    }
    const permission = await AudioModule.requestRecordingPermissionsAsync();
    if (!permission.granted) {
      setVoice({ phase: 'error', message: t('labVoiceNoMic') });
      return;
    }
    let stage: 'labStageRecording' | 'labStageStt' | 'labStageModels' | 'labStageChat' = 'labStageRecording';
    try {
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      for (let left = RECORD_SECONDS; left > 0; left--) {
        setVoice({ phase: 'recording', secondsLeft: left });
        await wait(1000);
      }
      await recorder.stop();
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
      const uri = recorder.uri;
      if (!uri) throw new Error('No recording');

      setVoice({ phase: 'working' });
      stage = 'labStageStt';
      const sttStart = Date.now();
      const bytes = new Uint8Array(await new File(toFileUri(uri)).arrayBuffer());
      const heard = await transcribe(key, { bytes, name: 'question.m4a', type: 'audio/mp4' }, language);
      const sttMs = Date.now() - sttStart;

      stage = 'labStageModels';
      if (!chatModel.current) chatModel.current = pickChatModel(await listModels(key));
      const model = chatModel.current;
      if (!model) {
        setVoice({ phase: 'error', message: t('labVoiceNoModel') });
        return;
      }
      stage = 'labStageChat';
      const chatStart = Date.now();
      const answer = await chat(key, model, [
        { role: 'system', content: t('assistantSystemPrompt') },
        { role: 'user', content: heard || '…' },
      ]);
      const chatMs = Date.now() - chatStart;

      setVoice({ phase: 'done', heard, answer, sttMs, chatMs, model });
      if (answer) Speech.speak(answer, { language: language === 'cs' ? 'cs-CZ' : 'en-US' });
    } catch (error) {
      setVoice({ phase: 'error', message: t('labVoiceFailedAt', { stage: t(stage), reason: describeError(error) }) });
    }
  };

  useEventListener(DropinVoice, 'onWakeWord', ({ count, timestamp }) => {
    setLastWake({ count, time: new Date(timestamp).toLocaleTimeString() });
    if (autoAskRef.current && !busyRef.current) {
      // Hand the microphone from the wake word listener to the recorder and back.
      DropinVoice.setPaused(true);
      runVoiceTest().finally(() => DropinVoice.setPaused(false));
    }
  });

  const busy = voice.phase === 'recording' || voice.phase === 'working';

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Body muted>{t('labIntro')}</Body>

      <Card title={t('labMusicHeading')}>
        <Body muted>{t('labMusicHint')}</Body>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button label={t('labMusicPrevious')} variant="secondary" onPress={() => media('previous')} />
          </View>
          <View style={styles.flex}>
            <Button label={t('labMusicPlayPause')} variant="secondary" onPress={() => media('playPause')} />
          </View>
        </View>
        <Button label={t('labMusicNext')} onPress={() => media('next')} />
        {musicActive !== null && (
          <Body muted>{t('labMusicPlaying', { state: musicActive ? t('labYes') : t('labNo') })}</Body>
        )}
      </Card>

      <Card title={t('labVoiceHeading')}>
        <Body muted>{t('labVoiceHint', { seconds: RECORD_SECONDS })}</Body>
        <Button
          label={
            voice.phase === 'recording'
              ? t('labVoiceRecording', { seconds: voice.secondsLeft })
              : voice.phase === 'working'
                ? t('labVoiceWorking')
                : t('labVoiceRecord')
          }
          onPress={runVoiceTest}
          disabled={busy}
        />
        {voice.phase === 'done' && (
          <>
            <Body>{t('labVoiceHeard', { text: voice.heard })}</Body>
            <Body>{t('labVoiceAnswer', { text: voice.answer })}</Body>
            <Body muted>
              {t('labVoiceTimings', { stt: voice.sttMs, chat: voice.chatMs, model: voice.model })}
            </Body>
          </>
        )}
        {voice.phase === 'error' && <Body style={{ color: palette.danger }}>{voice.message}</Body>}
      </Card>

      <Card title={t('labSensorsHeading')}>
        <Body>
          {t('labBarometer', {
            value:
              pressure === undefined ? '…' : pressure === null ? t('labBarometerMissing') : `${pressure.toFixed(1)} hPa`,
          })}
        </Body>
        <Body>{t('labBattery', { value: battery ?? '…' })}</Body>
      </Card>

      <Card title={t('labWakeHeading')}>
        <Body muted>{t('labWakeHint')}</Body>
        <Button label={wake?.running ? t('labWakeStop') : t('labWakeStart')} onPress={toggleWake} />
        <Body>{wake?.running ? t('labWakeListening') : t('labWakeStopped')}</Body>
        <Body muted>{lastWake ? t('labWakeCount', lastWake) : t('labWakeNone')}</Body>
        <View style={styles.switchRow}>
          <Body style={styles.flex}>{t('labWakeAutoAsk')}</Body>
          <Switch
            value={autoAsk}
            onValueChange={(value) => {
              autoAskRef.current = value;
              setAutoAsk(value);
            }}
          />
        </View>
        {wakeError && <Body style={{ color: palette.danger }}>{wakeError}</Body>}
        {wake?.error && !wake.running && (
          <Body style={{ color: palette.danger }}>{t('labWakeError', { reason: wake.error })}</Body>
        )}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
});
