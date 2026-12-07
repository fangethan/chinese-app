import { requireNativeModule } from 'expo';

const ShengOcr = requireNativeModule('ShengOcr');

/** Text lines read from the image at `uri` (Chinese and English), top to bottom. */
export function recognizeChinese(uri: string): Promise<string[]> {
  return ShengOcr.recognizeChinese(uri);
}
