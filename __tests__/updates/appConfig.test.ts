import appConfig from '../../app.config';

const base = { name: 'Sheng', slug: 'sheng', ios: { infoPlist: { NSMicrophoneUsageDescription: 'x' } } };
const run = (url?: string) => {
  const old = process.env.SHENG_UPDATE_URL;
  if (url) process.env.SHENG_UPDATE_URL = url; else delete process.env.SHENG_UPDATE_URL;
  try { return appConfig({ config: base } as never); } finally { process.env.SHENG_UPDATE_URL = old; }
};

test('with an update address: updates on, and plain http allowed only for Tailscale names (ts.net)', () => {
  const c = run('http://my-mac.tail1234.ts.net:3100/api/manifest');
  expect(c.updates).toEqual(expect.objectContaining({ enabled: true, url: 'http://my-mac.tail1234.ts.net:3100/api/manifest' }));
  const ats = c.ios?.infoPlist?.NSAppTransportSecurity as Record<string, unknown>;
  expect(ats.NSExceptionDomains).toEqual({ 'ts.net': { NSIncludesSubdomains: true, NSExceptionAllowsInsecureHTTPLoads: true } });
  expect(ats.NSAllowsArbitraryLoads).toBeUndefined();
  expect(c.ios?.infoPlist?.NSMicrophoneUsageDescription).toBe('x'); // other settings kept
});

test('without one: updates off and no http exception', () => {
  const c = run(undefined);
  expect(c.updates).toEqual({ enabled: false });
  expect(c.ios?.infoPlist?.NSAppTransportSecurity).toBeUndefined();
});
