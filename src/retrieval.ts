import type { Chunk, Hit, Query, SourceDocument } from './types.ts';

const stopWords = new Set(
  'a an the to of for in on at by from with and or i my we you how what where when which why can do does is are be'.split(' '),
);
const heading = /^ {0,3}#{1,6}\s+\S/;
const maxLines = 8;

/** Keep exact line boundaries, including a blank between a heading and its body. */
function* passages({ file, version, text }: SourceDocument): Generator<Chunk> {
  const lines = text.split(/\r\n?|\n/);
  let cursor = 0;
  while (cursor < lines.length) {
    const start = cursor;
    if (!lines[cursor]!.trim()) {
      cursor++;
      continue;
    }
    if (heading.test(lines[cursor]!)) {
      cursor++;
      while (cursor < lines.length && !lines[cursor]!.trim()) cursor++;
      // A heading alone cannot supply an answer.
      if (cursor >= lines.length || cursor - start >= maxLines || heading.test(lines[cursor]!)) continue;
    }
    while (cursor < lines.length && cursor - start < maxLines
        && lines[cursor]!.trim() && !heading.test(lines[cursor]!)) cursor++;
    yield { file, version, startLine: start + 1, endLine: cursor, text: lines.slice(start, cursor).join('\n') };
  }
}

type Vector = Map<string, number>;

function counts(text: string): Vector {
  const vector: Vector = new Map();
  const words = text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  for (const word of words) {
    if (!stopWords.has(word)) vector.set(word, (vector.get(word) ?? 0) + 1);
  }
  return vector;
}

export const terms = (text: string) => [...counts(text).keys()];

/** Apply sublinear TF, smoothed IDF and L2 normalization to a fresh count vector. */
function normalize(vector: Vector, frequencies: Vector, size: number): void {
  let squared = 0;
  for (const [word, count] of vector) {
    const idf = 1 + Math.log((size + 1) / ((frequencies.get(word) ?? 0) + 1));
    const weight = (1 + Math.log(count)) * idf;
    vector.set(word, weight);
    squared += weight * weight;
  }
  const length = Math.sqrt(squared);
  for (const [word, weight] of vector) vector.set(word, weight / length);
}

/** Each version has its own vocabulary, frequencies and normalized passage vectors. */
export class VersionIndex {
  readonly #frequencies: Vector = new Map();
  readonly #rows: { chunk: Chunk; vector: Vector }[] = [];

  constructor(documents: readonly SourceDocument[]) {
    const seen = new Set<string>();
    for (const document of documents) {
      if (seen.has(document.file)) throw new Error('Duplicate source file in this version');
      seen.add(document.file);
      for (const chunk of passages(document)) {
        const vector = counts(chunk.text);
        this.#rows.push({ chunk, vector });
        for (const word of vector.keys()) {
          this.#frequencies.set(word, (this.#frequencies.get(word) ?? 0) + 1);
        }
      }
    }
    for (const row of this.#rows) normalize(row.vector, this.#frequencies, this.#rows.length);
  }

  search(question: string, topK: number, ranking: Query['ranking'] = 'hybrid'): Hit[] {
    const query = counts(question);
    if (!query.size) return [];
    normalize(query, this.#frequencies, this.#rows.length);
    const hits: Hit[] = [];
    for (const { chunk, vector } of this.#rows) {
      let dot = 0;
      let matched = 0;
      for (const [term, weight] of query) {
        const value = vector.get(term);
        if (value === undefined) continue;
        dot += value * weight;
        matched++;
      }
      if (!matched) continue;
      const cosine = Math.min(1, dot);
      const coverage = matched / query.size;
      hits.push({ ...chunk, cosine, coverage, score: ranking === 'cosine' ? cosine : 0.7 * cosine + 0.3 * coverage });
    }
    hits.sort((a, b) => b.score - a.score ||
      (a.file === b.file ? a.startLine - b.startLine : a.file < b.file ? -1 : 1));
    return hits.slice(0, topK);
  }
}
