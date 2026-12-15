/** A dictionary shipped as a file (metro.config.js): importing it gives the asset to read, not its contents. */
declare module '*.dict' {
  const asset: number;
  export default asset;
}
