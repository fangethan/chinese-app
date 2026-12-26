/** A dictionary shipped as a file (metro.config.js): importing it gives the asset to read, not its contents. */
declare module '*.dict' {
  const asset: number;
  export default asset;
}

/** The web version's voice clips, one after another in one mp3 (src/speech/voice.web.ts). */
declare module '*.voice' {
  const asset: number;
  export default asset;
}
