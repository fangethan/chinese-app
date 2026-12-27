import fs from 'node:fs';

const code = fs.readFileSync('public/updates.js', 'utf8');
const HOME = '/chinese-app/';
type Listeners = Record<string, () => void>;

/** Runs updates.js in a pretend browser. */
async function open({ path = HOME, installed = true, homeScreen = true } = {}) {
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
  const persist = jest.fn(() => Promise.resolve(true));
  const navigator = { storage: { persist }, serviceWorker: { controller: installed ? {} : null, register, addEventListener: (e: string, f: () => void) => { on[e] = f; } } };
  const document = {
    currentScript: { src: `https://example.test${HOME}updates.js` },
    visibilityState: 'visible',
    addEventListener: (e: string, f: () => void) => { page[e] = f; },
  };
  const moves: Listeners = {};
  const window = {
    navigation: { addEventListener: (e: string, f: () => void) => { moves[e] = f; } },
    matchMedia: (q: string) => ({ matches: q === '(display-mode: standalone)' && homeScreen }),
  };
  new Function('navigator', 'location', 'document', 'window', code)(navigator, location, document, window);
  await Promise.resolve();
  const downloaded = () => { found.updatefound(); app.waiting = waiting; progress.statechange(); };
  const goTo = (to: string) => { location.pathname = to; moves.currententrychange(); };
  return { app, waiting, location, register, persist, downloaded, goTo, takesOver: () => on.controllerchange(), comesBack: () => page.visibilitychange() };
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

test('a new version that arrives on another tab is used on going back to the home screen', async () => {
  const t = await open();
  t.goTo('/chinese-app/lookup');
  t.downloaded();
  expect(t.waiting.postMessage).not.toHaveBeenCalled();
  t.goTo(HOME);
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

test('on the Home Screen it asks the phone to keep the saved progress when space is low; a browser tab does not', async () => {
  expect((await open()).persist).toHaveBeenCalledTimes(1);
  expect((await open({ homeScreen: false })).persist).not.toHaveBeenCalled();
});
