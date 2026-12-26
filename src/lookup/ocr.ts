import * as ImagePicker from 'expo-image-picker';
import { recognizeChinese } from '../../modules/sheng-ocr';
import { logEvent } from '../diagnostics/log';

/** Whether this version of the app can read text in photos. */
export const canReadPhotos = true;

const HAN = /\p{Script=Han}/u;

/** Lines containing Chinese characters, read on the device (Apple Vision). Empty on failure. */
export async function readChineseLines(uri: string): Promise<string[]> {
  try {
    const lines = await recognizeChinese(uri);
    return lines.map((l) => l.trim()).filter((l) => HAN.test(l));
  } catch (e) {
    logEvent('error', { where: 'photo-text', message: e instanceof Error ? e.message : String(e) });
    return [];
  }
}

/** Take a photo or choose one: its uri, null if cancelled or unavailable, 'denied' if the camera isn't allowed. */
export async function pickPhoto(source: 'camera' | 'library'): Promise<string | null | 'denied'> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9 };
  try {
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return 'denied';
    }
    const r = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    return r.canceled || !r.assets?.[0] ? null : r.assets[0].uri;
  } catch {
    return null; // e.g. no camera (simulator)
  }
}
