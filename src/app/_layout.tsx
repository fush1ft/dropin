import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { SettingsProvider, useSettings } from '@/settings/settings-context';
import { usePalette } from '@/ui/theme';
import '@/voice/question-task'; // registers the headless task

SplashScreen.preventAutoHideAsync();

function AppStack() {
  const { loaded, t } = useSettings();
  const palette = usePalette();

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);

  if (!loaded) return null;

  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: palette.background },
          headerTintColor: palette.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: palette.background },
        }}>
        <Stack.Screen name="index" options={{ title: t('homeTitle') }} />
        <Stack.Screen name="settings" options={{ title: t('settingsTitle') }} />
        <Stack.Screen name="lab" options={{ title: t('labTitle') }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SettingsProvider>
      <AppStack />
    </SettingsProvider>
  );
}
