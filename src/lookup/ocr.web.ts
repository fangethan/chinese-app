/** Reading text in photos uses Apple's iPhone-app-only feature, so the web version doesn't offer it. */
export const canReadPhotos = false;
export const readChineseLines = async (): Promise<string[]> => [];
export const pickPhoto = async (): Promise<null> => null;
