// Runs SenseVoice (sherpa-onnx, WebAssembly) off the main thread, for one language. Used by src/speech/recognize.web.ts.
// First message: which files and language. Every later one: 16 kHz samples, answered on the port sent with them.
let ready;

async function load({ cache, folder, scripts, parts, dataSize, partSize, language }) {
  // The model is 240 MB, so it is read once into one block and dropped as soon as the recognizer has it.
  const saved = await caches.open(cache);
  let data = new Uint8Array(dataSize);
  for (const [i, part] of parts.entries()) {
    data.set(new Uint8Array(await (await saved.match(folder + part)).arrayBuffer()), i * partSize);
  }
  await new Promise((resolve, reject) => {
    self.Module = {
      locateFile: (p) => folder + p,
      getPreloadedPackage: () => data.buffer,
      onAbort: (e) => reject(new Error(String(e))),
      onRuntimeInitialized: resolve,
    };
    importScripts(...scripts.map((s) => folder + s));
  });
  const recognizer = new globalThis[Symbol.for('sherpaOnnx.OfflineRecognizer')]({
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: {
      tokens: './tokens.txt', numThreads: 1, debug: 0,
      senseVoice: { model: './sense-voice.onnx', language, useInverseTextNormalization: 0 },
    },
  }, self.Module);
  self.Module.FS_unlink('/sense-voice.onnx');
  data = null;
  return recognizer;
}

function hear(recognizer, samples) {
  const stream = recognizer.createStream();
  stream.acceptWaveform(16000, samples);
  recognizer.decode(stream);
  const { text } = recognizer.getResult(stream);
  stream.free();
  return text;
}

onmessage = async ({ data, ports: [port] }) => {
  if (!ready) {
    ready = load(data);
    ready.catch(() => {}); // reported to whoever asks for a word
    return;
  }
  try { port.postMessage({ text: hear(await ready, data) }); }
  catch (e) { port.postMessage({ error: String(e?.message ?? e) }); }
};
