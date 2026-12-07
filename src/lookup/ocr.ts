import * as ImagePicker from 'expo-image-picker';
import { recognizeChinese } from '../../modules/sheng-ocr';

const HAN = /\p{Script=Han}/u;

/** Lines containing Chinese characters, read on the device (Apple Vision). Empty on failure. */
export async function readChineseLines(uri: string): Promise<string[]> {
  try {
    const lines = await recognizeChinese(uri);
    return lines.map((l) => l.trim()).filter((l) => HAN.test(l));
  } catch {
    return [];
  }
}

/** Take a photo or choose one; null if cancelled or the camera isn't allowed. */
export async function pickPhoto(source: 'camera' | 'library'): Promise<string | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9 };
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return null;
  }
  const r = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  return r.canceled || !r.assets?.[0] ? null : r.assets[0].uri;
}
