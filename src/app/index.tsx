import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useSettings } from '@/settings/settings-context';
import { Body, Button, Card } from '@/ui/components';
import { usePalette } from '@/ui/theme';

export default function HomeScreen() {
  const { t, hasGroqKey, language } = useSettings();
  const palette = usePalette();

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={[styles.tagline, { color: palette.muted }]}>{t('homeTagline')}</Text>

      <Card title={t('setupHeading')}>
        <View style={styles.row}>
          <Text style={[styles.status, { color: hasGroqKey ? palette.success : palette.danger }]}>
            {hasGroqKey ? '✓' : '✕'}
          </Text>
          <View style={styles.rowText}>
            <Body>{t('setupGroqKey')}</Body>
            <Body muted>{hasGroqKey ? t('setupGroqKeySaved') : t('setupGroqKeyMissing')}</Body>
          </View>
        </View>
        <View style={styles.row}>
          <Text style={[styles.status, { color: palette.success }]}>✓</Text>
          <View style={styles.rowText}>
            <Body>{t('setupLanguage')}</Body>
            <Body muted>{language === 'cs' ? t('languageCzech') : t('languageEnglish')}</Body>
          </View>
        </View>
        <Button label={t('openSettings')} onPress={() => router.push('/settings')} />
      </Card>

      <Card title={t('rideHeading')}>
        <Body muted>{t('rideComingSoon')}</Body>
        <Button label={t('openLab')} variant="secondary" onPress={() => router.push('/lab')} />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  tagline: { fontSize: 17 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  rowText: { flex: 1, gap: 2 },
  status: { fontSize: 18, fontWeight: '700', width: 20, textAlign: 'center' },
});
