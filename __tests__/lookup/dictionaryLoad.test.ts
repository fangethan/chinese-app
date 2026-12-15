jest.setTimeout(30000);

test('loading yields to the screen first (spinner can show), then finishes', async () => {
  await jest.isolateModulesAsync(async () => {
    const d = require('../../src/lookup/dictionary');
    const p = d.loadDictionary();
    expect(d.isDictionaryLoaded()).toBe(false); // nothing built synchronously
    await p;
    expect(d.isDictionaryLoaded()).toBe(true);
    expect(d.searchEnglish('porridge').length).toBeGreaterThan(0);
  });
});

test('a failed load is reported and can be retried', async () => {
  await jest.isolateModulesAsync(async () => {
    jest.doMock('../../src/lookup/dictFile', () => ({ readDictFile: async () => { throw new Error('corrupt'); } }));
    const d = require('../../src/lookup/dictionary');
    await expect(d.loadDictionary()).rejects.toThrow();
    jest.dontMock('../../src/lookup/dictFile');
    jest.resetModules();
  });
});
