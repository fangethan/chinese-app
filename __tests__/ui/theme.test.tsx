import { Appearance, Platform, Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { setAppearance } from '../../src/state/appearance';
import { useTheme } from '../../src/ui/theme';

const Background = () => <Text>{useTheme().bg}</Text>;

test('on the web, Light and Dark change the colours without the phone’s own switch', async () => {
  const os = jest.replaceProperty(Platform, 'OS', 'web' as typeof Platform.OS);
  const phone = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => { throw new Error('not on the web'); });
  try {
    await render(<Background />);
    await act(() => setAppearance('dark'));
    expect(screen.getByText('#161412')).toBeTruthy();
    await act(() => setAppearance('light'));
    expect(screen.getByText('#FFF9EC')).toBeTruthy();
  } finally {
    phone.mockRestore();
    os.restore();
  }
});
