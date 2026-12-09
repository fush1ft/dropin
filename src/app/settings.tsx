import Constants from 'expo-constants';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { checkGroqKey, type GroqKeyCheck } from '@/groq/client';
import type { LanguagePreference } from '@/i18n/language';
import { useSettings } from '@/settings/settings-context';
import { Body, Button, Card } from '@/ui/components';
import { usePalette } from '@/ui/theme';

type Feedback = { tone: 'ok' | 'error' | 'info'; text: string } | null;

export default function SettingsScreen() {
  const settings = useSettings();
  const { t } = settings;
  const palette = usePalette();
  const [draftKey, setDraftKey] = useState('');
  const [busy, setBusy] = useState<'save' | 'test' | 'remove' | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const languageName = (language: 'en' | 'cs') =>
    language === 'cs' ? t('languageCzech') : t('languageEnglish');

  const languageOptions: { value: LanguagePreference; label: string }[] = [
    { value: 'system', label: t('languageSystem', { language: languageName(settings.systemLanguage) }) },
    { value: 'en', label: t('languageEnglish') },
    { value: 'cs', label: t('languageCzech') },
  ];

  const describeCheck = (result: GroqKeyCheck): Feedback => {
    if (result.ok) return { tone: 'ok', text: t('groqOk', { count: result.modelCount }) };
    switch (result.reason) {
      case 'invalid-key':
        return { tone: 'error', text: t('groqInvalidKey') };
      case 'http':
        return { tone: 'error', text: t('groqHttp', { status: result.status }) };
      case 'network':
        return { tone: 'error', text: t('groqNetwork') };
    }
  };

  const onSave = async () => {
    const key = draftKey.trim();
    if (!key) {
      setFeedback({ tone: 'error', text: t('groqEmpty') });
      return;
    }
    setBusy('save');
    try {
      await settings.saveGroqKey(key);
      setDraftKey('');
      setFeedback({ tone: 'ok', text: t('groqSaved') });
    } finally {
      setBusy(null);
    }
  };

  const onTest = async () => {
    setBusy('test');
    setFeedback({ tone: 'info', text: t('groqTesting') });
    try {
      const key = await settings.readGroqKey();
      setFeedback(key ? describeCheck(await checkGroqKey(key)) : { tone: 'error', text: t('groqNoKey') });
    } finally {
      setBusy(null);
    }
  };

  const onRemove = async () => {
    setBusy('remove');
    try {
      await settings.deleteGroqKey();
      setFeedback({ tone: 'info', text: t('groqRemoved') });
    } finally {
      setBusy(null);
    }
  };

  const feedbackColor =
    feedback?.tone === 'ok' ? palette.success : feedback?.tone === 'error' ? palette.danger : palette.muted;

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Card title={t('languageHeading')}>
        <Body muted>{t('languageHint')}</Body>
        <View accessibilityRole="radiogroup" style={styles.options}>
          {languageOptions.map((option) => {
            const selected = settings.languagePreference === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => settings.setLanguagePreference(option.value)}
                style={[
                  styles.option,
                  {
                    borderColor: selected ? palette.accent : palette.border,
                    backgroundColor: selected ? palette.background : 'transparent',
                  },
                ]}>
                <View
                  style={[
                    styles.radio,
                    { borderColor: selected ? palette.accent : palette.muted },
                  ]}>
                  {selected && <View style={[styles.radioDot, { backgroundColor: palette.accent }]} />}
                </View>
                <Text style={[styles.optionLabel, { color: palette.text }]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card title={t('groqHeading')}>
        <Body muted>{t('groqHint')}</Body>
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL('https://console.groq.com/keys')}>
          <Body style={{ color: palette.accent, fontWeight: '600' }}>{t('groqGetKey')}</Body>
        </Pressable>
        {settings.hasGroqKey && <Body style={{ color: palette.success }}>✓ {t('setupGroqKeySaved')}</Body>}
        <TextInput
          value={draftKey}
          onChangeText={setDraftKey}
          placeholder={t('groqPlaceholder')}
          placeholderTextColor={palette.muted}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel={t('groqHeading')}
          style={[styles.input, { color: palette.text, borderColor: palette.border }]}
        />
        <Button label={t('groqSave')} onPress={onSave} busy={busy === 'save'} disabled={busy !== null} />
        <Button
          label={t('groqTest')}
          variant="secondary"
          onPress={onTest}
          busy={busy === 'test'}
          disabled={busy !== null || !settings.hasGroqKey}
        />
        {settings.hasGroqKey && (
          <Button
            label={t('groqRemove')}
            variant="danger"
            onPress={onRemove}
            busy={busy === 'remove'}
            disabled={busy !== null}
          />
        )}
        {feedback && (
          <Body style={{ color: feedbackColor }} >
            {feedback.text}
          </Body>
        )}
      </Card>

      <Body muted style={styles.version}>
        {t('appVersion', { version: Constants.expoConfig?.version ?? '?' })}
      </Body>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  options: { gap: 8 },
  option: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  optionLabel: { fontSize: 16, flex: 1 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  version: { textAlign: 'center' },
  input: {
    minHeight: 48,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 16,
  },
});
