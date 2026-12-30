import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RagSystem } from '../src/index.ts';

const doc = (text, file = 'guide.md', version = 'v1') => ({text, file, version});
const query = (question, extra) => ({question, version:'v1', ...extra});
const source = 'Index commands\r\n\r\nExport format\r\nUse CSV for reports.\r\n\r\nLogging\r\nSet verbose mode.';
const docs = [doc(source), doc('Export format\nUse JSON.', 'guide.md', 'v2')];
const corpus = new RagSystem(docs);

test('ingestion retains 1-based source lines even with blank lines and CRLF', () => {
  const [hit] = corpus.search(query('Export format'));
  assert.equal(hit.startLine, 3);
  assert.equal(hit.endLine, 4);
  assert.equal(hit.text, source.split(/\r?\n/).slice(2,4).join('\n'));
  assert.equal(hit.file, 'guide.md');
});

test('all retrieval and context are scoped to the exact requested version', () => {
  const q = query('export format');
  const v1 = corpus.ask(q);
  const v2 = corpus.ask({...q, version:'v2'});
  assert.equal(v1.status, 'answered');
  assert.match(v1.answer, /CSV/);
  assert.match(v2.answer, /JSON/);
  assert.doesNotMatch(v2.context, /CSV/);
  assert.ok(v2.citations.length && v2.citations.every(c => c.version === 'v2'));
  assert.deepEqual(corpus.search(q), new RagSystem([docs[0]]).search(q));
  assert.equal(corpus.ask({...q, version:'v3'}).status, 'insufficient');
});

test('cosine similarity and distinct-query-term coverage contribute to the score', () => {
  const system = new RagSystem([doc('Orchid tulip\n\nOrchid')]);
  const [full, partial] = system.search(query('ORCHID tulip'));
  assert.ok(Math.abs(full.cosine - 1) < 1e-8);
  assert.equal(full.coverage, 1);
  assert.equal(partial.coverage, .5);
  assert.ok(partial.cosine > 0 && partial.cosine < 1);
  assert.ok(Math.abs(partial.score - (.7 * partial.cosine + .3 * partial.coverage)) < 1e-8);
  assert.deepEqual(system.search(query('orchid tulip', {topK:1})), [full]);
});

test('token matching uses whole terms and case folding', () => {
  const system = new RagSystem([doc('Résultat\n\nrestarting')]);
  assert.equal(system.search(query('RÉSULTAT')).length, 1);
  assert.deepEqual(system.search(query('start')), []);
});

test('context budget counts citations and cannot cause an uncited partial answer', () => {
  const q = query('verbose logging');
  const a = corpus.ask(q);
  assert.equal(a.citations.length, 1);
  assert.ok(a.context.includes('guide.md') && a.context.includes('v1'));
  const budget = a.context.length;
  assert.deepEqual(corpus.ask({...q,maxChars:budget}), a);
  const tooSmall = corpus.ask({...q,maxChars:budget-1});
  assert.equal(tooSmall.status, 'insufficient');
  assert.equal(tooSmall.context,'');
  assert.deepEqual(tooSmall.citations,[]);
});

test('unknown words, weak overlap and an empty corpus do not imply an answer', () => {
  for (const a of [corpus.ask(query('absentterm')), corpus.ask(query('logging satellite map')),
    new RagSystem([]).ask(query('logging'))]) {
    assert.equal(a.status, 'insufficient');
    assert.deepEqual(a.citations, []);
  }
});

test('invalid search options, duplicate identities and malformed cases fail fast', () => {
  assert.throws(() => new RagSystem([doc('one'), doc('two')]));
  for (const patch of [{topK:0}, {topK:1.5}, {version:' '}, {question:' '}, {maxChars:-1}]) {
    assert.throws(() => corpus.ask(query('read', patch)));
  }
  assert.throws(() => corpus.evaluate([{...query('read'),expected:{file:'guide.md',line:0}}]));
  assert.throws(() => corpus.evaluate([{...query('read'),expected:null}],0));
});

test('hit rate and reciprocal rank use the evidence line, denominator and k cutoff', () => {
  const system = new RagSystem([doc('export\n\nexport archive')]);
  const cases = [
    {...query('export'),expected:{file:'guide.md',line:3}},
    {...query('export archive'),expected:{file:'guide.md',line:3}},
    {...query('lighthouse'),expected:null},
    {...query('export'),expected:null},
  ];
  const all = system.evaluate(cases,2);
  assert.deepEqual(all, {k:2,answerable:2,unanswerable:2,hits:2,hitAtK:1,mrr:.75,
    correctAbstentions:1,abstentionRate:.5});
  assert.equal(system.evaluate(cases,1).mrr,.5);
  assert.equal(system.evaluate(cases,1).hitAtK,.5);
  assert.equal(system.evaluate(cases.slice(0,2)).abstentionRate,null);
  assert.equal(system.evaluate(cases.slice(2)).mrr,null);
});

test('retrieved text and citation coordinates are stable across repeated queries', () => {
  const q = query('export format');
  const baseline = corpus.ask(q);
  const first = corpus.search(q);
  try { first[0].text = 'edited'; } catch { /* frozen results are also fine */ }
  assert.deepEqual(corpus.ask(q), baseline);
});

test('reranking changes the winner before applying the top-k cutoff', () => {
  const system = new RagSystem([doc('alpha beta\n\nalpha beta gamma word0 word1')]);
  const q = query('alpha beta gamma');
  const [winner, other] = system.search(q);
  assert.ok(winner.cosine < other.cosine && winner.score > other.score);
  assert.equal(system.search({...q,topK:1})[0].startLine, 3);
});

test('headings, the eight-line limit and empty vocabulary preserve citation boundaries', () => {
  const text = '# orphan\n# Setup\n\nMonday\nTuesday\nWednesday\nThursday\nFriday\nSaturday\nSunday';
  const rag = new RagSystem([doc(text)]);
  assert.deepEqual(rag.search(query('orphan')), []);
  const [first] = rag.search(query('Monday'));
  assert.equal(first.startLine, 2);
  assert.equal(first.endLine, 9);
  assert.equal(rag.search(query('Sunday'))[0].startLine, 10);
  assert.deepEqual(rag.search(query('is the')), []);
  assert.equal(rag.ask(query('Monday Sunday')).status,'insufficient');
});

test('a large hit cannot crowd out a shorter eligible passage that fits', () => {
  const system = new RagSystem([doc('violet '.repeat(100)),doc('violet blue','other.md')]);
  const a = system.ask(query('violet',{maxChars:45}));
  assert.equal(a.answer,'violet blue');
  assert.equal(a.citations[0].file,'other.md');
  assert.ok(a.context.length<=45);
});
