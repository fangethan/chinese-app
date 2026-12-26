import { useColorScheme } from 'react-native';
import { useAppearance } from '../state/appearance';

/** HoneyTalk colours: cream pages, honey and amber accents, dark-honey brown text. `pill…`: iOS's top bar buttons (webLook.tsx). */
export const light = { bg: '#FFF9EC', card: '#FFFFFF', text: '#2B1D0E', muted: '#7A6A55', line: '#F0E2C2', accent: '#B45309', onAccent: '#FFFFFF', honey: '#F6B800', good: '#15803D', bad: '#B91C1C', target: '#A8A29E', pill: '#FCFCFC', pillEdge: '#FCFCFC', pillText: '#000000' };
/** Dark mode keeps the original warm greys with an orange accent (the honey yellow was too much in the dark);
 * dark text on the orange buttons for contrast. */
export const dark = { bg: '#161412', card: '#211E1B', text: '#F3EFEA', muted: '#A39C94', line: '#36312C', accent: '#FB923C', onAccent: '#1D1B19', honey: '#F6B800', good: '#4ADE80', bad: '#F87171', target: '#78716C', pill: '#191816', pillEdge: '#36312C', pillText: '#FDFCFA' };
export type Theme = typeof light;

export function useTheme(): Theme {
  const phone = useColorScheme();
  const choice = useAppearance(); // for the web: on iPhone the phone's scheme already follows the choice
  return (choice === 'system' ? phone : choice) === 'dark' ? dark : light;
}
