/** The second translator is only in the iPhone app: it needs more memory than a web page gets. */
export const secondTranslatorReady = () => false;
export const closeSecondTranslator = async () => {};
export const deleteSecondTranslator = () => {};
const unavailable = async (): Promise<never> => { throw new Error('Only in the iPhone app'); };
export const downloadSecondTranslator = unavailable;
export const secondTranslation = unavailable;
