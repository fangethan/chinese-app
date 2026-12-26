// Saves HoneyTalk for offline use (sw.js) and switches to a new version by itself, a few seconds after it is opened.
// Only on the home screen: a lesson in progress is never interrupted, and gets the new version the next time.
(() => {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  const home = new URL('./', document.currentScript.src).pathname;
  let updating = !!sw.controller; // the very first visit has nothing to replace
  sw.addEventListener('controllerchange', () => {
    if (updating) location.reload();
    updating = true;
  });
  sw.register(`${home}sw.js`).then((app) => {
    const useNew = () => { if (app.waiting && location.pathname === home) app.waiting.postMessage('use now'); };
    app.addEventListener('updatefound', () => app.installing.addEventListener('statechange', useNew));
    // iOS can keep the app open in the background for days, so look again each time it comes back.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      useNew();
      app.update().catch(() => {}); // offline: next time
    });
    useNew();
  }).catch(console.error);
})();
