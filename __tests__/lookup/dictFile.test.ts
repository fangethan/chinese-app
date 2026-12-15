// The real reader (jest.setup.js replaces it with a plain file read for every other test).
jest.unmock('../../src/lookup/dictFile');
const mockLoad = jest.fn();
const mockText = jest.fn();
jest.mock('expo-asset', () => ({ Asset: { loadAsync: (...a: unknown[]) => mockLoad(...a) } }));
jest.mock('expo-file-system', () => ({ File: jest.fn().mockImplementation((uri: string) => ({ uri, text: () => mockText(uri) })) }));

import { readDictFile } from '../../src/lookup/dictFile';

test('a dictionary shipped as a file is read from the phone and parsed', async () => {
  mockLoad.mockResolvedValue([{ localUri: 'file:///app/cedict.dict' }]);
  mockText.mockResolvedValue('[["你","你","ni3","you"]]');
  await expect(readDictFile(42)).resolves.toEqual([['你', '你', 'ni3', 'you']]);
  expect(mockLoad).toHaveBeenCalledWith(42);
  expect(mockText).toHaveBeenCalledWith('file:///app/cedict.dict');
});

test('a dictionary file that isn\'t on the phone is an error (Look it up offers to retry)', async () => {
  mockLoad.mockResolvedValue([{ localUri: null }]);
  await expect(readDictFile(42)).rejects.toThrow();
});
