import fs from 'fs';
import os from 'os';
import path from 'path';
import appConfig from '../../app.config';

const certFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cert-')), 'certificate.pem');
// A throwaway project folder, so the test never overwrites the real .update-cert copy.
const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'project-'));
fs.writeFileSync(certFile, 'CERT');

const base = { name: 'Sheng', slug: 'sheng', ios: { infoPlist: { NSMicrophoneUsageDescription: 'x' } } };
const URL_ = 'http://my-mac.tail1234.ts.net:3100/api/manifest';
const run = (env: { url?: string; cert?: string }) => {
  const old = { url: process.env.SHENG_UPDATE_URL, cert: process.env.SHENG_UPDATE_CERT };
  const set = (k: string, v?: string) => { if (v) process.env[k] = v; else delete process.env[k]; };
  set('SHENG_UPDATE_URL', env.url); set('SHENG_UPDATE_CERT', env.cert);
  try { return appConfig({ config: base, projectRoot } as never); } finally { set('SHENG_UPDATE_URL', old.url); set('SHENG_UPDATE_CERT', old.cert); }
};

test('updates on: signed updates only, and plain http allowed only for this Mac’s exact name', () => {
  const c = run({ url: URL_, cert: certFile });
  expect(c.updates).toEqual(expect.objectContaining({
    enabled: true, url: URL_,
    codeSigningMetadata: { keyid: 'main', alg: 'rsa-v1_5-sha256' },
  }));
  const ats = c.ios?.infoPlist?.NSAppTransportSecurity as Record<string, unknown>;
  expect(ats.NSExceptionDomains).toEqual({ 'my-mac.tail1234.ts.net': { NSExceptionAllowsInsecureHTTPLoads: true } });
  expect(ats.NSAllowsArbitraryLoads).toBeUndefined();
  expect(c.ios?.infoPlist?.NSMicrophoneUsageDescription).toBe('x');
});

test('the certificate is copied to a fixed place in the project, so every folder builds the same fingerprint', () => {
  const c = run({ url: URL_, cert: certFile });
  // Same relative path whatever folder builds the app (a different path would change the native fingerprint
  // and cut the phone off from updates).
  expect(c.updates!.codeSigningCertificate).toBe('./.update-cert/certificate.pem');
  expect(fs.readFileSync(path.join(projectRoot, '.update-cert/certificate.pem'), 'utf8')).toBe('CERT');
});

test('native changes change the runtime version automatically (fingerprint), so old installs never get code they can’t run', () => {
  expect(run({}).runtimeVersion).toEqual({ policy: 'fingerprint' });
});

test('an update address without a signing certificate is refused (no unsigned updates)', () => {
  expect(() => run({ url: URL_ })).toThrow(/certificate/);
});

test('no update address: updates off, no http exception', () => {
  const c = run({});
  expect(c.updates).toEqual({ enabled: false });
  expect(c.ios?.infoPlist?.NSAppTransportSecurity).toBeUndefined();
});
