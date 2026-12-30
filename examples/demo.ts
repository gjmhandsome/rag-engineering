import { readFileSync } from 'node:fs';
import { RagSystem, type Query, type SourceDocument } from '../src/index.ts';
import { cases } from './cases.ts';

export function loadDocuments(): readonly SourceDocument[] {
  return ['v1', 'v2'].map(version => {
    const name = 'leafnote-' + version + '.md';
    return {
      file: 'examples/' + name,
      version,
      text: readFileSync(new URL(name, import.meta.url), 'utf8'),
    };
  });
}

function show(system: RagSystem, query: Query, trace: boolean): void {
  const result = system.ask(query);
  console.log('[' + query.version + '] ' + query.question);
  if (trace) {
    for (const hit of system.search(query)) {
      const range = hit.file + ' L' + hit.startLine + '–' + hit.endLine;
      console.log('  ' + range + '  cosine ' + hit.cosine.toFixed(3)
        + '  coverage ' + hit.coverage.toFixed(3) + '  score ' + hit.score.toFixed(3));
    }
  }
  console.log(result.status);
  console.log(result.context || result.answer);
  console.log();
}

function main(args: readonly string[]): void {
  const system = new RagSystem(loadDocuments());
  if (args.length) {
    const [version, ...words] = args;
    const question = words.join(' ').trim();
    if (!version?.trim() || !question) {
      console.error('Usage: node examples/demo.ts <version> "<question>"');
      process.exitCode = 1;
      return;
    }
    show(system, {version, question}, true);
    return;
  }
  console.log('Leafnote · fictional CLI manuals · offline extraction\n');
  for (const version of ['v1', 'v2']) {
    show(system, {version, question: 'What is the default export format?'}, version === 'v2');
  }
  show(system, {version: 'v1', question: 'How do I include image attachments?'}, false);
  const metrics = system.evaluate(cases, 3);
  console.log('Evaluation · ' + cases.length + ' labelled questions');
  console.log('Hit@' + metrics.k, metrics.hits + '/' + metrics.answerable);
  console.log('MRR@' + metrics.k, metrics.mrr?.toFixed(3) ?? 'n/a');
  console.log('Correct abstentions', metrics.correctAbstentions + '/' + metrics.unanswerable);
}

if (import.meta.main) main(process.argv.slice(2));
