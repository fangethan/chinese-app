import * as SecureStore from 'expo-secure-store';

export interface AzureConfig { speechKey: string; region: string }

const KEY = 'azure.speechKey';
const REGION = 'azure.region';

export async function getAzureConfig(): Promise<AzureConfig | null> {
  const [speechKey, region] = await Promise.all([SecureStore.getItemAsync(KEY), SecureStore.getItemAsync(REGION)]);
  return speechKey && region ? { speechKey, region } : null;
}

export async function saveAzureConfig(c: AzureConfig): Promise<void> {
  await SecureStore.setItemAsync(KEY, c.speechKey.trim());
  await SecureStore.setItemAsync(REGION, c.region.trim().toLowerCase());
}
