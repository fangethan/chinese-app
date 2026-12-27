// Saves HoneyTalk for offline use (sw.js) and switches to a new version by itself, a few seconds after it is opened.
// Only on the home screen: a lesson in progress is never interrupted, and gets the new version the next time.
(() => {
  // When space is low, a phone can clear a web app's saved data, progress included, unless the app asks it not to.
  // Asked at every opening: at the very first, iPhone says yes but has nowhere to note it yet.
  // In a browser tab only the big download asks (src/offline/wordCheck.web.ts): some browsers put the question to the person.
  if (window.matchMedia('(display-mode: standalone)').matches) navigator.storage?.persist?.().catch(() => {});
  const sw = navigator.serviceWorker;
  if (!sw) return;
  const home = new URL('./', document.currentScript.src).pathname;
  const onHome = () => location.pathname === home;
  let updating = !!sw.controller; // the very first visit has nothing to replace
  sw.addEventListener('controllerchange', () => {
    if (updating && onHome()) location.reload();
    updating = true;
  });
  sw.register(`${home}sw.js`).then((app) => {
    const useNew = () => { if (app.waiting && onHome()) app.waiting.postMessage('use now'); };
    app.addEventListener('updatefound', () => app.installing.addEventListener('statechange', useNew));
    window.navigation?.addEventListener('currententrychange', useNew); // back on the home screen
    // iOS can keep the app open in the background for days, so look again each time it comes back.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      useNew();
      app.update().catch(() => {}); // offline: next time
    });
    useNew();
  }).catch(console.error);
})();
