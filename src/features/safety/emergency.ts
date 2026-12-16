export type EmergencyEntry = { key: 'emergency' | 'police' | 'ambulance' | 'crisis'; number: string };

/** Well-known national numbers only; unknown countries fall back to 112 (works on GSM phones almost everywhere). */
const NUMBERS: Record<string, EmergencyEntry[]> = {
  PK: [{ key: 'police', number: '15' }, { key: 'ambulance', number: '1122' }],
  US: [{ key: 'emergency', number: '911' }, { key: 'crisis', number: '988' }],
  CA: [{ key: 'emergency', number: '911' }, { key: 'crisis', number: '988' }],
  GB: [{ key: 'emergency', number: '999' }, { key: 'crisis', number: '116123' }],
  IN: [{ key: 'emergency', number: '112' }],
  AE: [{ key: 'police', number: '999' }, { key: 'ambulance', number: '998' }],
  AU: [{ key: 'emergency', number: '000' }, { key: 'crisis', number: '131114' }],
};

export const emergencyNumbers = (country: string | null | undefined): EmergencyEntry[] =>
  NUMBERS[country ?? ''] ?? [{ key: 'emergency', number: '112' }];
