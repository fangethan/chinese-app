import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { setAppearance } from '../../src/state/appearance';
import { dark, light } from '../../src/ui/theme';
import { WebBack, webHeader, WebPage } from '../../src/ui/webLook';

const phone = { width: 390 };

test('the back button names the last screen and goes back', async () => {
  const back = jest.spyOn(router, 'back').mockImplementation(() => {});
  await render(<WebBack canGoBack label="HoneyTalk" titleLayout={{ width: 77 }} screenLayout={phone} />);
  expect(screen.getByText('HoneyTalk')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Back to HoneyTalk'));
  expect(back).toHaveBeenCalledTimes(1);
  back.mockRestore();
});

test('beside a long title only the arrow is left', async () => {
  await render(<WebBack canGoBack label="Greetings" titleLayout={{ width: 200 }} screenLayout={phone} />);
  expect(screen.queryByText('Greetings')).toBeNull();
  expect(screen.getByLabelText('Back to Greetings')).toBeTruthy();
});

test('no back button on the first screen', async () => {
  await render(<WebBack canGoBack={false} />);
  expect(screen.queryByRole('button')).toBeNull();
});

test('the iPhone app keeps iOS’s own top bar', () => {
  expect(webHeader(light)).toEqual({});
});

describe('on the web', () => {
  let os: { restore: () => void };
  beforeEach(() => { os = jest.replaceProperty(Platform, 'OS', 'web' as typeof Platform.OS); });
  afterEach(() => { os.restore(); });

  test('the top bar is iOS’s: centred bold title, 44 points, with room below on screens with a back button', () => {
    expect(webHeader(light)).toMatchObject({
      options: { headerTitleAlign: 'center', headerTitleStyle: { fontSize: 17, fontWeight: '600' } },
      bar: { height: 44 },
      backBar: { height: 54 },
    });
  });

  test('its buttons are white, and dark in the dark look', async () => {
    expect(webHeader(light).button).toMatchObject({ backgroundColor: '#FCFCFC' });
    expect(webHeader(dark).button).toMatchObject({ backgroundColor: '#191816' });
    await act(() => setAppearance('dark'));
    await render(<WebBack canGoBack label="HoneyTalk" screenLayout={phone} />);
    expect(StyleSheet.flatten(screen.getByText('HoneyTalk').props.style)).toMatchObject({ color: '#FDFCFA' });
    await act(() => setAppearance('system'));
  });

  test('the page takes the app’s colour, and only the base text styles take iOS’s line height', async () => {
    const rule = (selectorText: string, fontSize: string) => ({ selectorText, style: { fontSize, lineHeight: '' } });
    const [text, size, view] = [rule('.css-text', '14px'), rule('.r-size', '14px'), rule('.css-view', '')];
    const setAttribute = jest.fn();
    const page = {
      documentElement: { style: { backgroundColor: '' } },
      body: { style: { backgroundColor: '' } },
      querySelectorAll: () => [{ setAttribute }],
      getElementById: () => ({ sheet: { cssRules: [text, size, view] } }),
    };
    const g = globalThis as { document?: unknown };
    const before = g.document;
    g.document = page;
    try {
      await render(<WebPage><Text>hi</Text></WebPage>);
      expect(page.body.style.backgroundColor).toBe('#FFF9EC');
      expect(page.documentElement.style.backgroundColor).toBe('#FFF9EC');
      expect(setAttribute).toHaveBeenCalledWith('content', '#FFF9EC');
      expect([text, size, view].map((r) => r.style.lineHeight)).toEqual(['round(1.1934em, 1px)', '', '']);
    } finally {
      g.document = before;
    }
  });
});
