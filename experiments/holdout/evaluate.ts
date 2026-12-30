import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { RagSystem, type Chunk, type EvalCase } from '../../src/index.ts';

function frozen(path: string, expected: string) {
  const text = readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(createHash('sha256').update(text).digest('hex'), expected, 'Fixture changed · ' + path);
  return text;
}
const cases = JSON.parse(frozen('cases.json',
  '89b8c32a3f02b4d59e26a5ca64f175fadc0e5457b5a72358114b023f8c9f0d93')) as (EvalCase & { id: string })[];
const corpus = [
  ['v1', '315f0c8a5df824f9898d9247feb3f0754878b5ada44bd687443db1d69bbaac36'],
  ['v2', '82d053455677608a1828a8d30bfb528e97974365af5f9d71711f58349790878a'],
].map(([version, digest]) => {
  const file = 'examples/leafnote-' + version + '.md';
  return { version: version!, file, text:frozen('../../' + file, digest!) };
});
const index = new RagSystem(corpus);
const key = (version: string, file: string, line: number) => file + '@' + version + ':L' + line;
function run(ranking: 'hybrid' | 'cosine', evidence: 'majority' | 'all') {
  const rows = cases.map(({ id, version, question, expected }) => {
    const { candidates, result } = index.inspect({ question, version, topK:3, maxChars:1200, ranking, evidence });
    const contains = (chunk:Chunk) => !!expected && chunk.version === version && chunk.file === expected.file
      && chunk.startLine <= expected.line && expected.line <= chunk.endLine;
    const rank = candidates.findIndex(row => contains(row.hit)) + 1;
    const first = result.citations[0];
    // These two manuals give every heading exactly one body line. No target label enters retrieval.
    for (const chunk of result.citations) {
      const doc = corpus.find(doc => doc.version === chunk.version && doc.file === chunk.file)!;
      assert.equal(chunk.endLine, chunk.startLine + 1);
      assert.equal(chunk.text, doc.text.split('\n').slice(chunk.startLine - 1, chunk.endLine).join('\n'));
      assert.equal(chunk.version, version);
    }
    const output = first ? key(first.version, first.file, first.endLine) : 'insufficient';
    return {
      id, answerable: !!expected, rank: rank || null, inContext: result.citations.some(contains),
      inFirst: first ? contains(first) : false, abstained: !first, output,
      bestCandidate: candidates[0] ? { decision:candidates[0].decision, missing:candidates[0].missing } : null,
    };
  });
  const targets = rows.filter(row => row.answerable);
  const absent = rows.filter(row => !row.answerable);
  return {
    ranking, evidence, topK:3, maxChars:1200,
    counts:{
      answerable: targets.length, absent: absent.length, hitAt3: targets.filter(r => r.rank).length,
      mrrAt3: targets.reduce((n,r) => n + (r.rank ? 1 / r.rank : 0), 0) / targets.length,
      inContext: targets.filter(r => r.inContext).length, firstCitation: targets.filter(r => r.inFirst).length,
      refusedAnswerable: targets.filter(r => r.abstained).length, refusedAbsent: absent.filter(r => r.abstained).length,
    },
    rows,
  };
}

export function experiment() {
  const cosine = run('cosine', 'majority');
  const baseline = run('hybrid', 'majority');
  const strict = run('hybrid', 'all');
  const labels = cases.map(({id, question, version, expected}) => ({
    id, prompt: version + ' · ' + question,
    expected: expected ? key(version,expected.file,expected.line) : 'insufficient',
  }));
  const outputs = ({rows}:typeof baseline) => rows.map(({id, output}) => ({id, output}));
  return {
    results: {cosine,baseline,strict},
    comparison: {cases:labels,baseline:outputs(baseline),candidate:outputs(strict)},
  };
}

if (import.meta.main) {
  const { results, comparison } = experiment();
  const mode = process.argv[2];
  if (mode === '--json') console.log(JSON.stringify(results,null,2));
  else if (mode === '--comparison') console.log(JSON.stringify(comparison,null,2));
  else if (mode === '--check') {
    for (const [name,value] of [['results',results],['comparison',comparison]] as const) {
      assert.deepEqual(JSON.parse(readFileSync(new URL(name + '.json',import.meta.url),'utf8')),value);
    }
    console.log('Both published artifacts match a fresh evaluation.');
  } else if (!mode) {
    for (const [name,{counts}] of Object.entries(results)) console.log(name,counts);
  } else throw new Error('Use --json, --comparison, --check or no flags.');
}
