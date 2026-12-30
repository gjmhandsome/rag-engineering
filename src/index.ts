import { terms, VersionIndex } from './retrieval.ts';
import type { Answer, Chunk, Decision, EvalCase, Hit, Inspection, Metrics, Query, SourceDocument } from './types.ts';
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

  search({ question, version, topK = 3, maxChars = 1200, ranking = 'hybrid', evidence = 'majority' }: Query): readonly Hit[] {
    label(version);
    positive(topK);
    positive(maxChars);
    if (typeof question !== 'string' || !question.trim()) throw new TypeError('Expected a question');
    if (ranking !== 'hybrid' && ranking !== 'cosine') throw new TypeError('Unknown ranking');
    if (evidence !== 'majority' && evidence !== 'all') throw new TypeError('Unknown evidence rule');
    return this.#versions.get(version)?.search(question, topK, ranking) ?? [];
  }

  ask(query: Query): Answer {
    return this.inspect(query).result;
  }

  inspect(query: Query): Inspection {
    const hits = this.search(query);
    const requested = terms(query.question);
    const budget = query.maxChars ?? 1200;
    const citations: Chunk[] = [];
    const candidates: Decision[] = [];
    let context = '';
    for (const hit of hits) {
      const { file, version, startLine, endLine, text, coverage } = hit;
      const present = new Set(terms(text));
      const matched = requested.filter(t => present.has(t));
      const missing = requested.filter(t => !present.has(t));
      const enough = query.evidence === 'all' ? coverage === 1 : coverage > 0.5;
      const block = `[${file}@${version}:L${startLine}-L${endLine}]\n${text}`;
      const separator = context ? '\n\n' : '';
      // Skip a long passage intact. A shorter, lower-ranked one may still fit.
      const fits = context.length + separator.length + block.length <= budget;
      const decision = !enough ? 'coverage' : fits ? 'included' : 'budget';
      candidates.push({ hit, matched, missing, decision });
      if (decision !== 'included') continue;
      context += separator + block;
      citations.push({ file, version, startLine, endLine, text });
    }
    const best = citations[0];
    const result: Answer = {
      status: best ? 'answered' : 'insufficient',
      answer: best?.text ?? 'Insufficient evidence in the selected version and context budget.',
      citations, context,
    };
    return { terms: requested, candidates, result };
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
