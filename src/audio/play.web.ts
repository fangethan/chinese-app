/** One shared player: iPhone lets a player start by itself only after it has been started once by a tap. */
const player = new Audio();
/** Releases whoever is waiting on playUriToEnd when playback is stopped early. */
let stopWaiting: (() => void) | null = null;

// The first tap anywhere starts the player silently, so later ones (a spoken correction,
// your recording after the native voice) aren't blocked for not following a tap directly.
const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AAACABAAZGF0YQIAAAAAAA==';
document.addEventListener('click', () => {
  if (!player.src) { player.src = SILENCE; player.play().catch(() => {}); }
}, { once: true, capture: true });

/** Stop any playback, e.g. before recording so the app doesn't record itself. */
export function stopPlayback(): void {
  player.pause();
  stopWaiting?.();
}

/** Play a sound and resolve when it has finished (or after `maxMs`, or when playback is stopped). Rejects if it can't play. */
export function playUriToEnd(uri: string, { maxMs = 30000, rate = 1 } = {}): Promise<void> {
  stopWaiting?.();
  return new Promise<void>((resolve, reject) => {
    const done = () => { clearTimeout(timer); player.onended = null; stopWaiting = null; resolve(); };
    const timer = setTimeout(done, maxMs);
    stopWaiting = done;
    player.onended = done;
    player.defaultPlaybackRate = rate; // a new sound starts at the default rate
    player.src = uri;
    player.play().catch((e) => { reject(e); done(); });
  });
}
