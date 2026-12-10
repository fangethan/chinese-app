import { useColorScheme } from 'react-native';

/** HoneyTalk colours: cream pages, honey and amber accents, dark-honey brown text. */
const light = { bg: '#FFF9EC', card: '#FFFFFF', text: '#2B1D0E', muted: '#7A6A55', line: '#F0E2C2', accent: '#B45309', onAccent: '#FFFFFF', honey: '#F6B800', good: '#15803D', bad: '#B91C1C', target: '#A8A29E' };
const dark = { bg: '#17130C', card: '#221C12', text: '#F7EFE0', muted: '#A89A82', line: '#3A2F1E', accent: '#FFB627', onAccent: '#2B1D0E', honey: '#F6B800', good: '#4ADE80', bad: '#F87171', target: '#78716C' };
export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}
