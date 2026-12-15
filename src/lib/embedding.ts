/**
 * EmbeddingProvider interface (Section 9.7). The real provider is an Edge Function using EMBEDDING_API_KEY; until that
 * is deployed/keyed we use a deterministic mock so matching still works end to end (similar interests → nearby vectors).
 */
export const EMBEDDING_DIM = 1024;

export interface EmbeddingProvider {
  embed(text: string): Promise<number[]>;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Hashed bag-of-words into 1024 dims, L2-normalised. Deterministic and offline. */
export function mockEmbed(text: string): number[] {
  const v = new Array<number>(EMBEDDING_DIM).fill(0);
  const tokens = text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
  for (const tok of tokens) {
    v[hash(tok) % EMBEDDING_DIM] += 1;
    v[hash(tok + '#') % EMBEDDING_DIM] += 0.5;
  }
  const norm = Math.sqrt(v.reduce((a, b) => a + b * b, 0)) || 1;
  return v.map((x) => Math.round((x / norm) * 1e5) / 1e5);
}

export const mockEmbeddingProvider: EmbeddingProvider = { embed: async (text) => mockEmbed(text) };
export const getEmbeddingProvider = (): EmbeddingProvider => mockEmbeddingProvider;
