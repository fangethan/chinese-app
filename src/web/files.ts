/** Address of a file in public/ (the web version lives in a folder of the site, set by WEB_BASE_URL in app.config.ts). */
export const webFile = (name: string) => `${process.env.EXPO_BASE_URL ?? ''}/${name}`;
