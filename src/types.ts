/** The file label and exact version together identify a source snapshot. */
export interface SourceDocument {
  readonly file: string;
  readonly version: string;
  readonly text: string;
}

/** A complete passage with one-based inclusive coordinates in its source. */
export interface Chunk extends SourceDocument {
  readonly startLine: number;
  readonly endLine: number;
}

export interface Query {
  readonly question: string;
  readonly version: string;
  readonly topK?: number;
  readonly ranking?: 'hybrid' | 'cosine';
  readonly evidence?: 'majority' | 'all';
  /** Total length of the serialized context, including labels and separators. */
  readonly maxChars?: number;
}

export interface Hit extends Chunk {
  readonly cosine: number;
  readonly coverage: number;
  readonly score: number;
}

export interface Answer {
  readonly status: 'answered' | 'insufficient';
  readonly answer: string;
  readonly citations: readonly Chunk[];
  readonly context: string;
}

export interface Decision {
  readonly hit: Hit;
  readonly matched: readonly string[];
  readonly missing: readonly string[];
  readonly decision: 'included' | 'coverage' | 'budget';
}

export interface Inspection {
  readonly terms: readonly string[];
  readonly candidates: readonly Decision[];
  readonly result: Answer;
}

export interface EvalCase {
  readonly question: string;
  readonly version: string;
  /** A target source line, or null when the requested evidence is absent. */
  readonly expected: { readonly file: string; readonly line: number } | null;
}

/** Rates are fractions. A missing denominator produces null. */
export interface Metrics {
  readonly k: number;
  readonly answerable: number;
  readonly unanswerable: number;
  readonly hits: number;
  readonly hitAtK: number | null;
  readonly mrr: number | null;
  readonly correctAbstentions: number;
  readonly abstentionRate: number | null;
}
