import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Self-hosted updates over Tailscale (design §7n). The update server's address is this Mac's private
 * Tailscale address, so it comes from the environment at build time (scripts/install-phone.sh) and is
 * never committed. Without it, updates are off and the app runs its built-in code.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const url = process.env.SHENG_UPDATE_URL;
  return {
    ...config,
    name: config.name ?? 'Sheng',
    slug: config.slug ?? 'sheng',
    // Updates only reach an installed app with the same native parts: bump `version` when native code changes.
    runtimeVersion: { policy: 'appVersion' },
    updates: url
      ? { url, enabled: true, checkAutomatically: 'ON_LOAD', fallbackToCacheTimeout: 0 }
      : { enabled: false },
    ios: url
      ? {
        ...config.ios,
        infoPlist: {
          ...config.ios?.infoPlist,
          // iOS only allows plain http to named hosts it's told about: allow it for Tailscale names (*.ts.net),
          // which only devices on your own Tailscale network can reach. Tailscale encrypts the connection itself.
          NSAppTransportSecurity: {
            NSAllowsLocalNetworking: true,
            NSExceptionDomains: { 'ts.net': { NSIncludesSubdomains: true, NSExceptionAllowsInsecureHTTPLoads: true } },
          },
        },
      }
      : config.ios,
  };
};
