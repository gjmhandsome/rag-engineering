import { open } from 'node:fs/promises';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';
import { RagSystem, type SourceDocument } from './src/index.ts';

const usage = 'Usage: node inspect.ts --version VERSION --question TEXT [--ranking hybrid|cosine] [--all] [--top N] [--limit N] [--json] FILE.md ...';
const maxBytes = 2 * 1024 * 1024;
const controls = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
const printable = (text: string) => text.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu, ' ');

function integer(value: string, max: number) {
  if (!/^[1-9][0-9]*$/.test(value) || Number(value) > max) throw new Error();
  return Number(value);
}

async function readEdition(paths: string[], version: string) {
  const documents: SourceDocument[] = [];
  const names = new Set<string>();
  let remaining = maxBytes;
  for (const path of paths) {
    const file = basename(path);
    if (!file.trim() || names.has(file) || controls.test(file)) throw new Error();
    names.add(file);
    const handle = await open(path, 'r');
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size > remaining) throw new Error();
      const bytes = Buffer.alloc(stat.size + 1);
      let n = 0;
      while (n < bytes.length) {
        const block = await handle.read(bytes, n, bytes.length - n);
        if (!block.bytesRead) break;
        n += block.bytesRead;
      }
      if (n !== stat.size) throw new Error();
      const text = new TextDecoder('utf-8', {fatal:true}).decode(bytes.subarray(0, n));
      if (text.includes('\0')) throw new Error();
      remaining -= n;
      documents.push({file, version, text});
    } finally { await handle.close(); }
  }
  return documents;
}

async function main() {
  const { positionals, values } = parseArgs({ allowPositionals:true, options:{
    version:{type:'string'}, question:{type:'string'}, ranking:{type:'string', default:'hybrid'},
    all:{type:'boolean'}, json:{type:'boolean'}, top:{type:'string',default:'3'},
    limit:{type:'string',default:'1200'}, help:{type:'boolean',short:'h'},
  } });
  if (values.help) return console.log(usage + '\nSupply one edition in 1–32 UTF-8 files with unique basenames, up to 2 MiB total. --all requires every query term in a passage.');
  const { version, question, ranking } = values;
  if (!version?.trim() || controls.test(version) || version.length > 100 || !question?.trim() || question.length > 2000
    || !positionals.length || positionals.length > 32 || (ranking !== 'hybrid' && ranking !== 'cosine')) throw new Error();
  const topK = integer(values.top, 100);
  const maxChars = integer(values.limit, maxBytes);
  const evidence = values.all ? 'all' : 'majority';
  const index = new RagSystem(await readEdition(positionals, version));
  const report = index.inspect({version,question,ranking,evidence,topK,maxChars});
  const { terms, candidates, result } = report;
  if (values.json) {
    console.log(JSON.stringify({version,ranking,evidence,topK,maxChars,...report}));
    return;
  }
  console.log(result.status + ' · ' + version + ' · ' + ranking + ' · ' + evidence
    + ' · ' + result.context.length + '/' + maxChars + ' UTF-16 units');
  if (!candidates.length) console.log(terms.length ? 'No passage shares a search term.' : 'No searchable terms.');
  for (const [i, {hit, matched, missing, decision}] of candidates.entries()) {
    console.log((i + 1) + '. ' + hit.file + ':L' + hit.startLine + '-L' + hit.endLine + ' · score '
      + hit.score.toFixed(3) + ' · ' + matched.length + '/' + terms.length + ' terms · ' + decision);
    if (missing.length) console.log('   Missing · ' + missing.join(', '));
  }
  console.log(printable(result.answer));
}

if (import.meta.main) main().catch(() => {
  console.error('Check flags and UTF-8 inputs. Use unique basenames and a combined size of up to 2 MiB.\n' + usage);
  process.exitCode = 2;
});
