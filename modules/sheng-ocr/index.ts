import { requireNativeModule } from 'expo';

const ShengOcr = requireNativeModule('ShengOcr');

/** Text lines read from the image at `uri` (Chinese and English), top to bottom. */
export function recognizeChinese(uri: string): Promise<string[]> {
  return ShengOcr.recognizeChinese(uri);
}

/**
 * Whether Apple can recognize this language on the phone (offline). null on builds from before this check
 * existed (they need a reinstall to answer).
 */
export function speechWorksOffline(locale: string): boolean | null {
  return typeof ShengOcr.speechWorksOffline === 'function' ? !!ShengOcr.speechWorksOffline(locale) : null;
}

/** Keeps a file that can be downloaded again out of the iCloud backup. */
export function keepOutOfBackup(uri: string): void {
  ShengOcr.keepOutOfBackup(uri);
}
