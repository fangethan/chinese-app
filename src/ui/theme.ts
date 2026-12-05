import { useColorScheme } from 'react-native';

const light = { bg: '#FAF8F5', card: '#FFFFFF', text: '#1D1B19', muted: '#6E6862', line: '#E6E1DA', accent: '#C2410C', good: '#15803D', bad: '#B91C1C', target: '#A8A29E' };
const dark = { bg: '#161412', card: '#211E1B', text: '#F3EFEA', muted: '#A39C94', line: '#36312C', accent: '#FB923C', good: '#4ADE80', bad: '#F87171', target: '#78716C' };
export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}
