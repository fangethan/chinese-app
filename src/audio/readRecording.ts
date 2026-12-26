import { File } from 'expo-file-system';

/** The bytes of a recording made by useRecorder. */
export const readRecording = (uri: string): Promise<Uint8Array> => new File(uri).bytes();
