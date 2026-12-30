import { VersionIndex } from './retrieval.ts';
import type { Answer, Chunk, EvalCase, Hit, Metrics, Query, SourceDocument } from './types.ts';
export type * from './types.ts';

function label(value: string): void {
  if (typeof value !== 'string' || !value.trim() || /[\r\n]/.test(value)) {
    throw new TypeError('Expected a nonempty, single-line source label');
  }
}

function positive(value: number): void {
  if (!Number.isSafeInteger(value) || value < 1) throw new RangeError('Expected a positive integer');
}

export class RagSystem {
  readonly #versions = new Map<string, VersionIndex>();

  constructor(documents: readonly SourceDocument[]) {
    const groups = new Map<string, SourceDocument[]>();
    for (const doc of documents) {
      label(doc.file);
      label(doc.version);
      if (typeof doc.text !== 'string') throw new TypeError('Expected document text');
      const group = groups.get(doc.version) ?? [];
      group.push(doc);
      groups.set(doc.version, group);
    }
    for (const [version, group] of groups) this.#versions.set(version, new VersionIndex(group));
  }

  search({ question, version, topK = 3, maxChars = 1200 }: Query): readonly Hit[] {
    label(version);
    positive(topK);
    positive(maxChars);
    if (typeof question !== 'string' || !question.trim()) throw new TypeError('Expected a question');
    return this.#versions.get(version)?.search(question, topK) ?? [];
  }

  ask(query: Query): Answer {
    const budget = query.maxChars ?? 1200;
    const citations: Chunk[] = [];
    let context = '';
    for (const { file, version, startLine, endLine, text, coverage } of this.search(query)) {
      if (coverage <= 0.5) continue;
      const block = `[${file}@${version}:L${startLine}-L${endLine}]\n${text}`;
      const separator = context ? '\n\n' : '';
      // Skip a long passage intact. A shorter, lower-ranked one may still fit.
      if (context.length + separator.length + block.length > budget) continue;
      context += separator + block;
      citations.push({ file, version, startLine, endLine, text });
    }
    const best = citations[0];
    if (!best) {
      return { status: 'insufficient', answer: 'Insufficient evidence in the selected version and context budget.',
        citations, context };
    }
    return { status: 'answered', answer: best.text, citations, context };
  }

  evaluate(cases: readonly EvalCase[], k = 3): Metrics {
    positive(k);
    let answerable = 0, hits = 0, reciprocal = 0, correctAbstentions = 0;
    for (const { question, version, expected } of cases) {
      const query = { question, version, topK: k };
      if (expected === null) {
        if (this.ask(query).status === 'insufficient') correctAbstentions++;
        continue;
      }
      label(expected.file);
      positive(expected.line);
      answerable++;
      const index = this.search(query).findIndex(hit =>
        hit.file === expected.file && hit.startLine <= expected.line && expected.line <= hit.endLine);
      if (index >= 0) {
        hits++;
        reciprocal += 1 / (index + 1);
      }
    }
    const unanswerable = cases.length - answerable;
    return {
      k, answerable, unanswerable, hits, correctAbstentions,
      hitAtK: answerable ? hits / answerable : null,
      mrr: answerable ? reciprocal / answerable : null,
      abstentionRate: unanswerable ? correctAbstentions / unanswerable : null,
    };
  }
}
