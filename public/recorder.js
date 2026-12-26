// Passes the microphone's raw samples to the page (src/audio/useRecorder.web.ts).
registerProcessor('recorder', class extends AudioWorkletProcessor {
  process([input]) {
    if (input[0]) this.port.postMessage(input[0].slice());
    return true;
  }
});
