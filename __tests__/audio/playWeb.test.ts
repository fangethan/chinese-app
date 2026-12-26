/** Stands in for the browser's player; `fail` is what an iPhone answers when it won't play. */
class FakePlayer {
  src = ''; defaultPlaybackRate = 1; onended: (() => void) | null = null; fail: Error | null = null;
  play = jest.fn(() => (this.fail ? Promise.reject(this.fail) : Promise.resolve()));
  pause = jest.fn();
}
const player = new FakePlayer();
let playUriToEnd: typeof import('../../src/audio/play.web').playUriToEnd;
let stopPlayback: () => void;
let firstTap: () => void;
beforeAll(() => {
  (globalThis as any).Audio = function Audio() { return player; };
  (globalThis as any).document = { addEventListener: (_e: string, f: () => void) => { firstTap = f; } };
  ({ playUriToEnd, stopPlayback } = require('../../src/audio/play.web'));
});
beforeEach(() => { player.fail = null; player.play.mockClear(); });

test('the first tap starts the player, so a sound that follows later is allowed', () => {
  firstTap();
  expect(player.play).toHaveBeenCalledTimes(1);
});

test('plays at the speed asked for, and resolves when the sound ends', async () => {
  const slow = playUriToEnd('blob:a', { rate: 0.6 });
  expect([player.src, player.defaultPlaybackRate]).toEqual(['blob:a', 0.6]);
  player.onended!();
  await slow;
  const normal = playUriToEnd('blob:b');
  expect(player.defaultPlaybackRate).toBe(1);
  player.onended!();
  await normal;
});

test('a sound that will not play is reported, not passed over in silence', async () => {
  player.fail = new Error('NotSupportedError');
  await expect(playUriToEnd('blob:a')).rejects.toThrow('NotSupportedError');
});

test('stopping releases whoever is waiting', async () => {
  const p = playUriToEnd('blob:a');
  stopPlayback();
  await expect(p).resolves.toBeUndefined();
  expect(player.pause).toHaveBeenCalled();
});
