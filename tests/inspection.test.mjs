import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { RagSystem } from '../src/index.ts';
import { experiment } from '../experiments/holdout/evaluate.ts';

const root = new URL('../',import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const cli = args => spawnSync(process.execPath,['inspect.ts',...args],{ cwd:root,encoding:'utf8',timeout:5000 });
const system = text => new RagSystem([{version:'v',file:'manual.md',text}]);

test('the term inspector distinguishes ranking, coverage and context limits', () => {
  const rag = system('alpha beta\n\nalpha beta gamma word0 word1');
  const query = {version:'v',question:'alpha alpha beta gamma'};
  const first = rag.inspect(query);
  assert.deepEqual(first.terms,['alpha','beta','gamma']);
  assert.deepEqual(first.result, rag.ask(query));
  assert.deepEqual(rag.inspect({...query,maxChars:1}).candidates.map(c => c.decision), ['budget','budget']);
  const strict = rag.inspect({...query,evidence:'all'});
  const partial = strict.candidates.find(c => c.decision === 'coverage');
  assert.deepEqual(partial.missing, ['gamma']);
  assert.deepEqual(partial.matched, ['alpha','beta']);
  assert.equal(strict.result.citations.length,1);
  assert.deepEqual(rag.inspect({...query,question:'the a'}).terms,[]);
  for (const options of [{ranking:'unexpected'}, {evidence:'other'}]) assert.throws(() => rag.inspect({...query,...options}));
});

test('cosine-only ablation can change the first match before truncation', () => {
  const rag = system('alpha beta\n\nalpha beta gamma word0 word1');
  const query = {version:'v',question:'alpha beta gamma',topK:1};
  const [base] = rag.search(query);
  const [ablated] = rag.search({...query,ranking:'cosine'});
  assert.equal(ablated.score,ablated.cosine);
  assert.equal(base.startLine,3);
  assert.equal(ablated.startLine,1);
});

test('a condition missing from the source is visible in both modes', () => {
  const args = ['--version','v2','--question','Can I include image attachments as thumbnails?', 'examples/leafnote-v2.md'];
  const baseline = cli(args);
  assert.equal(baseline.status,0,baseline.stderr);
  assert.match(baseline.stdout,/answered.*majority/);
  assert.match(baseline.stdout,/Missing · thumbnails/);
  const strict = JSON.parse(cli([...args,'--json','--all']).stdout);
  assert.equal(strict.result.status,'insufficient');
  assert.equal(strict.candidates[0].hit.file, 'leafnote-v2.md');
  assert.equal(strict.candidates[0].decision,'coverage');
  assert.deepEqual(strict.candidates[0].missing,['thumbnails']);
  assert.equal(strict.candidates[0].hit.coverage,0.8);
});

test('the CLI accepts multiple files from one edition and fails cleanly on bad inputs', () => {
  const args = ['--version','sample','--question','export','examples/leafnote-v1.md'];
  assert.equal(cli([...args, 'README.md', '--ranking','cosine','--limit','1200','--top','1']).status,0);
  for (const extra of [['--limit','0'], ['--top','3.2'],['--ranking','invalid'],['examples/leafnote-v1.md'],
    ['not-a-valid-file.md'],['examples'],['--all-terms']]) {
    const run = cli([...args,...extra]);
    assert.equal(run.status,2);
    assert.equal(run.stdout,'');
    assert.doesNotMatch(run.stderr,/at file:|not-a-valid-file/);
  }
});

test('new questions are scored by edition, first citation and refusal separately', () => {
  const { results, comparison } = experiment();
  for (const [name,value] of Object.entries({results,comparison})) {
    assert.deepEqual(value,JSON.parse(read('experiments/holdout/' + name + '.json')));
  }
  const { baseline, strict, cosine } = results;
  assert.equal(baseline.counts.answerable,8);
  assert.equal(baseline.counts.absent,4);
  assert.equal(baseline.counts.hitAt3,8);
  assert.deepEqual(cosine.counts,baseline.counts);
  assert.deepEqual([baseline.counts.firstCitation,baseline.counts.refusedAbsent],[5,1]);
  assert.deepEqual([strict.counts.firstCitation,strict.counts.refusedAbsent],[2,4]);
  for (const mode of [comparison.baseline,comparison.candidate]) {
    assert.equal(mode.filter((row,i)=> row.output === comparison.cases[i].expected).length,6);
  }
  assert.equal(comparison.cases.filter(c=>c.expected==='insufficient').length,4);
});
