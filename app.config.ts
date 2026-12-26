import fs from 'fs';
import path from 'path';
import type { ConfigContext, ExpoConfig } from 'expo/config';

/** The (public) certificate is part of the native fingerprint by path. A fixed in-project path keeps the
 * fingerprint the same in every folder (main checkout, clean copies), so builds and updates always agree. */
const PROJECT_CERT = './.update-cert/certificate.pem';
function projectCertificate(cert: string, projectRoot: string): string {
  const dest = path.join(projectRoot, PROJECT_CERT);
  // Always (re)write it: no check-then-write gap for the file to change in between.
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(path.resolve(cert), dest);
  return PROJECT_CERT;
}

/**
 * Self-hosted updates over Tailscale (design §7n). The update server's address (this Mac's private Tailscale
 * name) and its signing certificate come from the environment at build time (scripts/sheng-env.sh), never
 * from the repo. Without them, updates are off and the app runs its built-in code.
 */
export default ({ config, projectRoot }: ConfigContext): ExpoConfig => {
  const url = process.env.SHENG_UPDATE_URL;
  const cert = process.env.SHENG_UPDATE_CERT;
  if (url && !cert) {
    throw new Error('SHENG_UPDATE_URL is set without a signing certificate (SHENG_UPDATE_CERT): updates must be signed. Use scripts/install-phone.sh.');
  }
  const host = url ? new URL(url).hostname : null;
  return {
    ...config,
    name: config.name ?? 'Sheng',
    slug: config.slug ?? 'sheng',
    // The web version only (scripts/build-web.mjs): the folder it is served from. Unset for the iPhone app.
    ...(process.env.WEB_BASE_URL && { experiments: { baseUrl: process.env.WEB_BASE_URL } }),
    // Changes whenever native code or config changes, so an update only reaches builds that can run it.
    runtimeVersion: { policy: 'fingerprint' },
    updates: url
      ? {
        url,
        enabled: true,
        checkAutomatically: 'ON_LOAD',
        fallbackToCacheTimeout: 0,
        // Only updates signed with the Mac's private key are accepted, whatever network the phone is on.
        codeSigningCertificate: projectCertificate(cert as string, projectRoot ?? process.cwd()),
        codeSigningMetadata: { keyid: 'main', alg: 'rsa-v1_5-sha256' },
      }
      : { enabled: false },
    ios: host
      ? {
        ...config.ios,
        infoPlist: {
          ...config.ios?.infoPlist,
          // iOS blocks plain http to named hosts unless told otherwise: allow it for this Mac's Tailscale name only.
          NSAppTransportSecurity: {
            NSAllowsLocalNetworking: true,
            NSExceptionDomains: { [host]: { NSExceptionAllowsInsecureHTTPLoads: true } },
          },
        },
      }
      : config.ios,
  };
};
