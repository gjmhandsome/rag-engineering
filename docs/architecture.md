# Tracking an answer back to a version

In the Leafnote teaching fixture, the default export format changes from Markdown in [v1, line 5](../examples/leafnote-v1.md#L5) to JSON in [v2, line 5](../examples/leafnote-v2.md#L5). Both passages mention both formats. Choosing the right version matters before a single term is scored.

```mermaid
flowchart TD
  docs[Versioned source text] --> chunks[Passages with file and line ranges]
  chunks --> index[Sparse TF-IDF index for each version]
  question[Question and version] --> select{Version available?}
  index --> select
  select -->|Yes| cosine[Cosine similarity]
  select -->|No| abstain[Insufficient evidence]
  cosine --> rank[Rescore with query coverage]
  rank --> hits[Top k passages]
  hits --> pack[Check coverage and context budget]
  pack -->|No passage fits| abstain
  pack -->|Passages fit| answer[Extract top passage and cite context]
  hits --> metrics[Retrieval evaluation]
  abstain --> metrics
  answer --> metrics
```

## Inspect one question

Run this example in the repository root. The same question uses a separate search space for each release.

```sh
node --input-type=module <<'JS'
import { RagSystem } from './src/index.ts';
import { loadDocuments } from './examples/demo.ts';
const system = new RagSystem(loadDocuments());
for (const version of ['v1', 'v2']) {
  const query = { question: 'What is the default export format?', version, topK: 3 };
  console.table(system.search(query).map(({ file, startLine, cosine, coverage, score }) =>
    ({ file, startLine, cosine, coverage, score })));
  const result = system.ask(query);
  console.log(version, result.status, result.answer);
  console.log(result.citations.map(c => [c.file, c.version, c.startLine, c.endLine]));
}
JS
```

## From source text to a candidate list

The caller supplies [source documents](../src/types.ts) with a file label, a version and plain text. File access stays in the example loader. The [retriever](../src/retrieval.ts) splits text at paragraph breaks and Markdown headings. A heading stays with its first body paragraph when it fits. A lone heading cannot serve as evidence. Long paragraphs split at line boundaries after at most eight lines. Source coordinates start at one and include both endpoints.

Each version has its own vocabulary and term statistics. Adding a newer release leaves the older release's scores unchanged. An unknown version yields no candidates. Ask once per version to compare releases.

The retriever applies Unicode NFKC normalization, lowercases text, extracts sequences of letters and numbers and removes common English question words. Each remaining term occupies one coordinate in a sparse vector. Within one version, let `N` be the number of chunks and `df(t)` the number containing term `t`. For every term present in a passage or query, its weight is

```text
tf(t)     = 1 + ln(count(t))
idf(t)    = 1 + ln((N + 1) / (df(t) + 1))
weight(t) = tf(t) × idf(t)
```

The logarithm limits the effect of repeated words. Smoothing allows the query to contain unknown terms. These terms contribute to the query norm without matching a passage.

| Field on each hit | Calculation | Interpretation |
| --- | --- | --- |
| `cosine` | Vector dot product divided by both vector lengths | Similarity after accounting for term weights and passage length |
| `coverage` | Distinct question terms found in the chunk divided by distinct question terms | How much of the question the passage mentions |
| `score` | `0.7 × cosine + 0.3 × coverage` | Final ordering, with an explicit reward for broader matches |

`search()` returns up to `topK` positive matches, three by default. Equal scores use file label and then starting line. The weights are fixed engineering choices. The index scans in-memory vectors for the selected version, a simple approach for small manuals. Larger collections would benefit from an inverted index.

## From candidates to an answer

The [answering step](../src/index.ts) considers only the top candidates. A chunk must cover **more than half** the distinct query terms. Eligible chunks are packed in rank order, with their file, version and line labels, up to `maxChars` (default 1,200). The limit counts JavaScript string units including separators. A chunk that would overflow the budget is skipped intact, so every quoted range can be checked against its source.

The highest-ranked admitted passage supplies the extractive answer. The `citations` list identifies the passages in `context` in the same order. Without qualifying evidence, `ask()` returns `insufficient`, empty context and no citations. A weak topical match can therefore appear in search while the answer abstains.

The threshold trades recall for fewer unsupported answers. Exact terms can miss synonyms, and a matching passage may discuss an option without answering the question. The caller still needs to read the cited text. A character budget also cannot predict a provider's token count. This implementation runs locally without generation or a model endpoint.

## Evaluating retrieval and abstention

The [case set](../examples/cases.ts) names a requested version and either one expected source line or `null` for missing evidence. Run `system.evaluate(cases, 3)` to assess the first three matches.

- **Hit@k** counts answerable questions whose first k results contain a passage covering the labeled line in the correct file and version. Divide by the number of answerable questions.
- **MRR@k** averages the reciprocal of the first relevant rank over those same questions. A first match at rank two contributes 0.5. A miss contributes zero.
- **Abstention rate** counts `insufficient` results on questions labeled as missing evidence, divided by the number of those questions.

Each rate with a zero denominator is `null`. Retrieval scores tell you whether an expected line was available before context packing. They cannot certify that the answer used that line correctly.

### Three failures worth reproducing

Use `node examples/demo.ts v1 "Where are results saved?"` and repeat with the version and wording shown below. The examples expose different limitations of the same policy.

| Version and question | What happens | What to investigate |
| --- | --- | --- |
| v1 · Where are results saved? | Search misses the section titled “Output destination”. | Evaluate synonyms on additional questions before expanding terms. |
| v1 · How many tags does the tag filter accept? | The correct lines 10–11 rank first. Coverage is 0.4, so the answer abstains. | Measure how often the context gate rejects valid evidence. |
| v2 · Can I include image attachments as thumbnails? | Coverage is 0.8. The selected passage describes file paths and leaves thumbnail support unspecified. | Check whether a missing term changes the question's meaning before accepting an answer. |
