import { useColorScheme } from 'react-native';

const light = {
  background: '#F4F7FB',
  card: '#FFFFFF',
  text: '#0B1B2B',
  muted: '#5A6B7D',
  border: '#D9E2EC',
  accent: '#0A6CFF',
  onAccent: '#FFFFFF',
  success: '#1B8A4B',
  danger: '#C62828',
};

const dark: typeof light = {
  background: '#07111C',
  card: '#102030',
  text: '#EAF2FA',
  muted: '#9AACBF',
  border: '#1F3347',
  accent: '#4C95FF',
  onAccent: '#04101C',
  success: '#4CC98A',
  danger: '#FF6B6B',
};

export type Palette = typeof light;

export function usePalette(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}
