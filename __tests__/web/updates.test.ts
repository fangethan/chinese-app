import fs from 'node:fs';

const code = fs.readFileSync('public/updates.js', 'utf8');
const HOME = '/chinese-app/';
type Listeners = Record<string, () => void>;

/** Runs updates.js in a pretend browser. */
async function open({ path = HOME, installed = true } = {}) {
  const on: Listeners = {};
  const page: Listeners = {};
  const found: Listeners = {};
  const progress: Listeners = {};
  const waiting = { postMessage: jest.fn() };
  const app = {
    waiting: null as typeof waiting | null,
    installing: { addEventListener: (e: string, f: () => void) => { progress[e] = f; } },
    addEventListener: (e: string, f: () => void) => { found[e] = f; },
    update: jest.fn(() => Promise.resolve()),
  };
  const register = jest.fn(() => Promise.resolve(app));
  const location = { pathname: path, reload: jest.fn() };
  const navigator = { serviceWorker: { controller: installed ? {} : null, register, addEventListener: (e: string, f: () => void) => { on[e] = f; } } };
  const document = {
    currentScript: { src: `https://example.test${HOME}updates.js` },
    visibilityState: 'visible',
    addEventListener: (e: string, f: () => void) => { page[e] = f; },
  };
  new Function('navigator', 'location', 'document', code)(navigator, location, document);
  await Promise.resolve();
  const downloaded = () => { found.updatefound(); app.waiting = waiting; progress.statechange(); };
  return { app, waiting, location, register, downloaded, takesOver: () => on.controllerchange(), comesBack: () => page.visibilitychange() };
}

test('on the home screen a new version is used as soon as it has downloaded', async () => {
  const t = await open();
  expect(t.register).toHaveBeenCalledWith('/chinese-app/sw.js');
  t.downloaded();
  expect(t.waiting.postMessage).toHaveBeenCalledTimes(1);
  t.takesOver();
  expect(t.location.reload).toHaveBeenCalledTimes(1);
});

test('a lesson is not interrupted; back on the home screen the new version is used', async () => {
  const t = await open({ path: '/chinese-app/unit/m0-u1' });
  t.downloaded();
  expect(t.waiting.postMessage).not.toHaveBeenCalled();
  t.location.pathname = HOME;
  t.comesBack();
  expect(t.waiting.postMessage).toHaveBeenCalledTimes(1);
});

test('coming back to the app looks for a new version', async () => {
  const t = await open();
  t.comesBack();
  expect(t.app.update).toHaveBeenCalledTimes(1);
});

test('the first visit does not reload', async () => {
  const t = await open({ installed: false });
  t.takesOver();
  expect(t.location.reload).not.toHaveBeenCalled();
});

test('a lesson open in another tab is not reloaded when the home screen switches', async () => {
  const t = await open({ path: '/chinese-app/unit/m0-u1' });
  t.takesOver();
  expect(t.location.reload).not.toHaveBeenCalled();
});
