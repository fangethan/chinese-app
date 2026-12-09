import AsyncStorage from '@react-native-async-storage/async-storage';

test('a fatal JS error is saved before the default handler ends the app', async () => {
  let handler: ((e: Error, fatal?: boolean) => void) | undefined;
  let savedWhenPreviousRan: string | null = 'not called';
  const previous = jest.fn(() => { void AsyncStorage.getItem('diagnostics.log').then((v) => { savedWhenPreviousRan = v; }); });
  (globalThis as any).ErrorUtils = { getGlobalHandler: () => previous, setGlobalHandler: (h: typeof handler) => { handler = h; } };
  const { startDiagnostics } = require('../../src/diagnostics/startup');
  startDiagnostics();
  handler!(new Error('boom'), true);
  expect(previous).not.toHaveBeenCalled(); // waits for the write
  await new Promise((r) => setTimeout(r, 50));
  expect(previous).toHaveBeenCalled();
  await new Promise((r) => setTimeout(r, 10));
  expect(savedWhenPreviousRan).toContain('boom');
});
