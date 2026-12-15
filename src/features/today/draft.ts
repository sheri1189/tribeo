import AsyncStorage from '@react-native-async-storage/async-storage';

const key = (promptId: string) => `draft:answer:${promptId}`;
export const loadDraft = async (promptId: string): Promise<string> => (await AsyncStorage.getItem(key(promptId))) ?? '';
export const saveDraft = (promptId: string, text: string) => (text ? AsyncStorage.setItem(key(promptId), text) : AsyncStorage.removeItem(key(promptId)));
export const clearDraft = (promptId: string) => AsyncStorage.removeItem(key(promptId));
