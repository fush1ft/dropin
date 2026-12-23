import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import * as Battery from 'expo-battery';
import { File } from 'expo-file-system';
import { Barometer } from 'expo-sensors';
import { useEventListener } from 'expo';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { PermissionsAndroid, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';

import DropinMedia from '../../modules/dropin-media/src/DropinMediaModule';
import type { MediaAction } from '../../modules/dropin-media/src/DropinMedia.types';
import type { WakeWordStatus } from '../../modules/dropin-voice/src/DropinVoice.types';
import DropinVoice from '../../modules/dropin-voice/src/DropinVoiceModule';
import { toFileUri } from '@/groq/api';
import { useSettings } from '@/settings/settings-context';
import { Body, Button, Card } from '@/ui/components';
import { usePalette } from '@/ui/theme';
import { askGroq, describeError, getVoiceState, isVoiceBusy, setVoiceState, subscribeVoiceState } from '@/voice/ask';

const RECORD_SECONDS = 4;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export default function LabScreen() {
  const settings = useSettings();
  const { t, language } = settings;
  const palette = usePalette();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [musicActive, setMusicActive] = useState<boolean | null>(null);
  const voice = useSyncExternalStore(subscribeVoiceState, getVoiceState);
  const [pressure, setPressure] = useState<number | null | undefined>(undefined);
  const [battery, setBattery] = useState<number | null>(null);
  const [wake, setWake] = useState<WakeWordStatus | null>(null);
  const [lastWake, setLastWake] = useState<{ count: number; time: string } | null>(null);
  const [wakeError, setWakeError] = useState<string | null>(null);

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
      setWakeError(t('labVoiceFailed', { reason: describeError(error, language) })),
    );
  };

  const runVoiceTest = async () => {
    if (isVoiceBusy()) return;
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setVoiceState({ phase: 'error', message: t('labVoiceNoMic') });
        return;
      }
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      for (let left = RECORD_SECONDS; left > 0; left--) {
        setVoiceState({ phase: 'recording', secondsLeft: left });
        await wait(1000);
      }
      await recorder.stop();
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
    } catch (error) {
      setVoiceState({
        phase: 'error',
        message: t('labVoiceFailedAt', { stage: t('labStageRecording'), reason: describeError(error, language) }),
      });
      return;
    }
    await askGroq(async () => {
      if (!recorder.uri) throw new Error('No recording');
      const bytes = new Uint8Array(await new File(toFileUri(recorder.uri)).arrayBuffer());
      return { bytes, name: 'question.m4a', type: 'audio/mp4' };
    }, language);
  };

  useEventListener(DropinVoice, 'onWakeWord', ({ count, timestamp }) =>
    setLastWake({ count, time: new Date(timestamp).toLocaleTimeString() }),
  );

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
            value={wake?.askAfterWake ?? false}
            onValueChange={(value) => {
              DropinVoice.setAskAfterWake(value);
              setWake(DropinVoice.getStatus());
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
