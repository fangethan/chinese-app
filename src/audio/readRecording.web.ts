/** The bytes of a recording made by useRecorder (a blob: address on the web). */
export const readRecording = async (uri: string): Promise<Uint8Array> => new Uint8Array(await (await fetch(uri)).arrayBuffer());
