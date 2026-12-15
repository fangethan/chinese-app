// Phone storage isn't available in tests: use the library's in-memory mock everywhere.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

// Dictionaries ship as asset files the phone reads (src/lookup/dictFile.ts); in tests, read them from disk.
jest.mock('./src/lookup/dictFile', () => ({
  readDictFile: async (file) => JSON.parse(require('fs').readFileSync(file, 'utf8')),
}));
