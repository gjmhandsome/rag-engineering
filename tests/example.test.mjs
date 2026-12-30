import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {RagSystem} from '../src/index.ts';
import {cases} from '../examples/cases.ts';

const editions = ['v1', 'v2'].map(version => {
  const file = 'examples/leafnote-' + version + '.md';
  return {file, version, text:readFileSync(new URL('../' + file, import.meta.url), 'utf8')};
});
const rag = new RagSystem(editions);

test('the same query leads to different defaults at the right revision', () => {
  for (const {version,file,text} of editions) {
    const result = rag.ask({version,question:'What is the default export format?'});
    const expected = 'The default export format is ' + (version === 'v1' ? 'Markdown' : 'JSON');
    assert.ok(result.answer.includes(expected));
    assert.ok(result.citations.length > 0);
    for (const chunk of result.citations) {
      assert.equal(chunk.version,version);
      assert.equal(chunk.file,file);
      assert.equal(chunk.text,text.split('\n').slice(chunk.startLine-1,chunk.endLine).join('\n'));
      assert.ok(result.context.includes(chunk.text));
    }
  }
});

test('reference lines exist and independently computed ranks reproduce the evaluation', () => {
  let hits = 0, rr = 0, refused = 0, n = 0;
  for (const item of cases) {
    if (!item.expected) {
      if (rag.ask(item).status === 'insufficient') refused++;
      continue;
    }
    const {file,line} = item.expected;
    const doc = editions.find(source => source.file === file && source.version === item.version);
    assert.ok(doc?.text.split('\n')[line-1]?.trim());
    n++;
    const rank = rag.search({...item,topK:3}).findIndex(x => x.file === file &&
      x.version === item.version && x.startLine <= line && x.endLine >= line) + 1;
    if (rank) { hits++; rr += 1 / rank; }
  }
  assert.ok(n > 0 && n < cases.length);
  const metrics = rag.evaluate(cases, 3);
  assert.equal(metrics.hits, hits);
  assert.ok(Math.abs(metrics.mrr - rr/n) < 1e-8);
  assert.equal(metrics.correctAbstentions, refused);
});

test('documented CLI answers a custom question', () => {
  const output = execFileSync(process.execPath, ['examples/demo.ts','v2','default export format'],
    {cwd:new URL('../',import.meta.url),encoding:'utf8',timeout:4000});
  assert.match(output,/default export format is JSON/);
});
