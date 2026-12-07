jest.mock('expo-file-system', () => {
  const files = new Map<string, string | Uint8Array>();
  const join = (parts: any[]) => parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
  class File {
    uri: string;
    constructor(...parts: any[]) { this.uri = join(parts); }
    get exists() { return files.has(this.uri); }
    async text() { return String(files.get(this.uri)); }
    async write(c: string | Uint8Array) { files.set(this.uri, c); }
    async copy(dest: File) { files.set(dest.uri, files.get(this.uri)!); }
  }
  class Directory {
    uri: string;
    constructor(...parts: any[]) { this.uri = join(parts); }
    create() {}
  }
  return { File, Directory, Paths: { document: { uri: 'file:///doc' } }, __files: files };
});

import { saveStrictnessSample } from '../../src/dev/strictnessCapture';

const fs = jest.requireMock('expo-file-system');

beforeEach(() => {
  fs.__files.clear();
  fs.__files.set('file:///rec1.wav', new Uint8Array([1]));
  fs.__files.set('file:///rec2.wav', new Uint8Array([2]));
});

test('copies the recording and appends to the manifest without overwriting', async () => {
  await saveStrictnessSample('file:///rec1.wav', 'm-ma1', 'pass', 'careful');
  await saveStrictnessSample('file:///rec2.wav', 'm-ma1', 'fail', 'said ma3');
  const manifest = JSON.parse(fs.__files.get('file:///doc/strictness/manifest.json'));
  expect(manifest).toHaveLength(2);
  expect(manifest[0]).toMatchObject({ itemId: 'm-ma1', expect: 'pass', note: 'careful' });
  expect(manifest[1]).toMatchObject({ itemId: 'm-ma1', expect: 'fail', note: 'said ma3' });
  expect(manifest[0].file).toMatch(/^m-ma1-pass-\d+\.wav$/);
  expect(fs.__files.get(`file:///doc/strictness/${manifest[1].file}`)).toEqual(new Uint8Array([2]));
});
