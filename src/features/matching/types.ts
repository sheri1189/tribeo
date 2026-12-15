export type Traits = { O: number; C: number; E: number; A: number; N: number };
export type Values5 = { family: number; ambition: number; faith: number; adventure: number; social: number };

export type Candidate = {
  id: string;
  firstName: string;
  gender: 'woman' | 'man' | 'non_binary' | 'prefer_not' | null;
  age: number;
  circlePref: 'mixed' | 'women_only' | 'men_only';
  /** Half-width of the acceptable age band in years (5, 8) or 60 for "any". */
  agePrefRange: number;
  languages: string[];
  interests: string[];
  goals: string[];
  traits: Traits;
  values: Values5;
  /** Slots like "weekday:evening", "weekend:morning". */
  slots: string[];
  embedding: number[] | null;
  waitingDays: number;
  pastMates: string[];
  blocked: string[];
  priority: number;
  neighborhood?: string | null;
};

export type GroupResult = {
  memberIds: string[];
  score: number;
  minPair: number;
  meanPair: number;
  type: 'mixed' | 'women_only' | 'men_only';
  sharedSlots: string[];
};

export type MatchingResult = { groups: GroupResult[]; unmatched: string[] };

export type MatchingOptions = {
  seed?: number;
  groupSize?: number;
  minGroupSize?: number;
  swapIterations?: number;
};
