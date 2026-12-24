import { BRAIN_REGIONS } from '../data/brainAtlas';
import { NEURO_CORPUS } from '../data/neuroCorpus';
import type {
  ActivityDomain,
  BrainRegionId,
  RetrievedEvidence,
} from '../types/neuro';

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'into',
  'your',
  'about',
  'are',
  'was',
  'were',
  'have',
  'has',
  'not',
  'but',
  'all',
  'any',
  'can',
  'day',
  'days',
  'hour',
  'hours',
  'min',
  'mins',
  'minutes',
  'playing',
  'doing',
  'very',
  'more',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));
}

// Precompute document token sets and inverse document frequencies across the corpus.
const DOC_INDEX = NEURO_CORPUS.map((chunk) => {
  const combinedText = [
    chunk.title,
    chunk.summary,
    chunk.journal,
    ...chunk.keywords,
    ...chunk.domains,
    ...chunk.regions,
  ].join(' ');
  const tokens = tokenize(combinedText);
  const tf = new Map<string, number>();
  for (const tok of tokens) {
    tf.set(tok, (tf.get(tok) ?? 0) + 1);
  }
  return { chunk, tf, keywordSet: new Set(chunk.keywords.map((k) => k.toLowerCase())) };
});

const DOC_FREQ = new Map<string, number>();
for (const entry of DOC_INDEX) {
  for (const tok of entry.tf.keys()) {
    DOC_FREQ.set(tok, (DOC_FREQ.get(tok) ?? 0) + 1);
  }
}

function idf(token: string): number {
  const df = DOC_FREQ.get(token) ?? 0;
  return Math.log(1 + (DOC_INDEX.length - df + 0.5) / (df + 0.5));
}

export interface RetrieveOptions {
  query?: string;
  regionId?: BrainRegionId | null;
  domain?: ActivityDomain;
  topK?: number;
}

/**
 * Offline client-side hybrid RAG retriever combining BM25/TF-IDF term scoring
 * with anatomical region & cognitive domain boosts.
 */
export function retrieveNeuroEvidence(
  options: RetrieveOptions,
): RetrievedEvidence[] {
  const topK = options.topK ?? 3;
  const queryParts: string[] = [];
  if (options.query) queryParts.push(options.query);
  if (options.regionId) {
    const region = BRAIN_REGIONS[options.regionId];
    if (region) {
      queryParts.push(region.name, region.lobe, region.network, ...region.brodmannAreas);
    }
  }
  if (options.domain) {
    queryParts.push(options.domain);
  }

  const queryLower = queryParts.join(' ').toLowerCase();
  const queryTokens = Array.from(new Set(tokenize(queryLower)));

  const scored: RetrievedEvidence[] = DOC_INDEX.map(({ chunk, tf, keywordSet }) => {
    let score = 0;
    const matchedTerms: string[] = [];

    for (const tok of queryTokens) {
      const freq = tf.get(tok) ?? 0;
      if (freq > 0) {
        score += (1 + Math.log(freq)) * idf(tok);
        matchedTerms.push(tok);
      } else if (
        tok.length >= 4 &&
        Array.from(tf.keys()).some((k) => k.startsWith(tok) || tok.startsWith(k))
      ) {
        score += 0.45 * idf(tok);
      }
    }

    // Exact multi-word keyword phrase boost (e.g., "table tennis", "long-term potentiation").
    for (const kw of keywordSet) {
      if (kw.includes(' ') && queryLower.includes(kw)) {
        score += 3.0;
        if (!matchedTerms.includes(kw)) matchedTerms.push(kw);
      }
    }

    if (options.regionId && chunk.regions.includes(options.regionId)) {
      score += 4.0;
    }
    if (options.domain && chunk.domains.includes(options.domain)) {
      score += 2.25;
    }

    return {
      chunk,
      score: Math.round(score * 100) / 100,
      matchedTerms: matchedTerms.slice(0, 6),
    };
  });

  return scored
    .filter((item) => item.score > 0.25)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

/** Formats retrieved neuroscience passages as grounded context for LLM synthesis. */
export function buildRagGroundedContext(evidence: RetrievedEvidence[]): string {
  if (evidence.length === 0) return '';
  return evidence
    .map(
      (e, idx) =>
        `[${idx + 1}] ${e.chunk.authors} (${e.chunk.year}). "${e.chunk.title}". ${e.chunk.journal}${e.chunk.doi ? ` (DOI: ${e.chunk.doi})` : ''}: ${e.chunk.summary}`,
    )
    .join('\n');
}
