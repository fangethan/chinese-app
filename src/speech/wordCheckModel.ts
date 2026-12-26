/**
 * The web version's speech recognizer: SenseVoice (Mandarin and Cantonese), run on the phone by sherpa-onnx.
 * scripts/build-web.mjs puts these files in /sensevoice; the phone keeps them after one download.
 */
export const MODEL = {
  /** Changing the version makes phones download the new one. */
  cache: 'sensevoice-2.0.4',
  scripts: ['sherpa-onnx-asr.js', 'sherpa-onnx-wasm-main-vad-asr.js'],
  wasm: 'sherpa-onnx-wasm-main-vad-asr.wasm',
  data: 'sherpa-onnx-wasm-main-vad-asr.data',
  /** The data file is split, so a dropped connection doesn't start the download again from zero. */
  dataSize: 240193589,
  partSize: 50_000_000,
};
export const DATA_PARTS = Array.from({ length: Math.ceil(MODEL.dataSize / MODEL.partSize) }, (_, i) => `${MODEL.data}.${i}`);
export const MODEL_FILES = [...MODEL.scripts, MODEL.wasm, ...DATA_PARTS];
/** The whole download, for the progress and the button. */
export const DOWNLOAD_MB = 255;
