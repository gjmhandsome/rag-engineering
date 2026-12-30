# RAG Engineering System

**What is the default export format?** Both editions of the Leafnote manual mention Markdown and JSON. In [v1](examples/leafnote-v1.md#default-export-format), Markdown is the default. In [v2](examples/leafnote-v2.md#default-export-format), JSON is the default. A search across both editions can return a convincing answer for the wrong release.

This TypeScript project lets you inspect the retrieval and context stages of retrieval-augmented generation (RAG). Choose a version, inspect how passages rank and check an extractive answer against its source lines. The demo runs offline with no model, API key or database. Leafnote is a fictional command-line notebook created for this exercise.

## Would a stricter filter help?

In a [second set of twelve questions](experiments/holdout/README.md), two evidence rules both scored **6/12**. Requiring all terms stopped three unsupported answers and lost three supported ones. Both rankings found all eight target lines at rank one. The trouble started after retrieval.

Use your own Markdown files or try this question on the v2 manual. Node.js 24.12+ is enough.

```sh
node inspect.ts --version v2 --question "Can I include image attachments as thumbnails?" examples/leafnote-v2.md
node inspect.ts --version v2 --question "Can I include image attachments as thumbnails?" --all examples/leafnote-v2.md
```

Four of five terms match. The inspector lists the missing term, **thumbnails**. With the default policy the file-path passage is included. With `--all` it is refused. The inspector reports missing terms even when a passage is accepted.

For your own edition, supply 1–32 UTF-8 text files with unique basenames, up to 2 MiB combined. Use `--ranking cosine` to remove the coverage weight, `--top 5` to inspect more candidates, `--limit 600` to change the context budget, or `--json` for candidates, decisions and citations. Text uses UTF-16 code units for this budget. The JSON output includes source passages. Review it before sharing. Exit 0 includes an honest refusal. Invalid input exits with 2.

## Try both versions

Use Node.js 24.12+ with native TypeScript support. Run the following commands from a terminal.

```sh
git clone https://github.com/gjmhandsome/rag-engineering.git
cd rag-engineering
node examples/demo.ts
```

The demo asks the same question twice, shows a case with missing evidence and evaluates the [labelled questions](examples/cases.ts). To inspect individual scores, pass a version and a question.

```sh
node examples/demo.ts v2 "What is the default export format?"
node examples/demo.ts v1 "How do I include image attachments?"
node examples/demo.ts v2 "How do I include image attachments?"
```

The v1 manual leaves image attachments unspecified. An `insufficient` result means the system found no qualifying passage in that edition. The [v2 manual](examples/leafnote-v2.md#image-attachments) documents the `--images` flag. The Leafnote commands in the manuals are sample text. Only the Node.js commands run here.

These lines from the v2 export example identify the source file, version and inclusive line range.

```text
answered
[examples/leafnote-v2.md@v2:L4-L5]
## Default export format
The default export format is JSON. Use `leafnote export --format markdown` for Markdown.
```

## Follow a citation

```mermaid
flowchart LR
  docs[Versioned manuals] --> split[Passages with line numbers]
  split --> index[TF-IDF index per version]
  query[Version and question] --> search[Cosine search]
  index --> search
  search --> rank[Rerank by term coverage]
  rank --> pack{Enough evidence fits?}
  pack -->|Yes| extract[Quote a passage and cite its lines]
  pack -->|No| stop[Insufficient evidence]
```

1. The [loader](examples/demo.ts) reads two Markdown files and assigns a version to each. Every passage retains its file and inclusive line range.
2. `search()` uses only the requested edition. It combines cosine similarity between term vectors with the share of distinct query terms found in each passage. The final score is `0.7 × cosine + 0.3 × coverage`.
3. `ask()` checks the top three matches by default. A passage must cover more than half the query terms and fit in the context budget, including its citation. The first accepted passage supplies the answer.

The [architecture notes](docs/architecture.md) explain chunk boundaries, term weights and the 1,200-character default budget. To try your own text, supply an array of `{ file, version, text }` records to `RagSystem`. The following example uses the bundled manuals.

```ts
import { RagSystem } from './src/index.ts';
import { loadDocuments } from './examples/demo.ts';

const system = new RagSystem(loadDocuments());
const result = system.ask({ version: 'v2', question: 'What is the default export format?' });
console.log(result.status, result.answer);
console.log(result.citations.map(c => [c.file, c.version, c.startLine, c.endLine]));
```

## Verify locally

```sh
npm ci --ignore-scripts
npm run verify
```

This checks strict TypeScript, runs the [automated tests](tests/) and repeats the offline demo. The development tools are pinned in the lockfile. The retrieval code has no runtime dependencies.

## What the 12 questions revealed

I ran the two bundled manuals through the [evaluation cases](examples/cases.ts) on Node.js 26.15.1 with `topK = 3` and the default context budget. Nine questions point to an expected source line. Three ask for details missing from the selected edition.

| Check | Observed | How to read it |
| --- | ---: | --- |
| Hit@3 | 8/9 | A top-three passage contained the expected line in the requested file and version. |
| Mean reciprocal rank at 3 | 0.889 | Eight target passages ranked first. The remaining question scored zero. |
| Correct abstentions | 2/3 | Two questions with missing evidence returned `insufficient`. |

Only **7 of 9** answerable questions reached the answer stage with a citation covering the expected line. The following cases explain the gap between retrieval and answering.

- **Missed paraphrase.** “Where are results saved?” shares no useful terms with the [v1 output destination](examples/leafnote-v1.md#output-destination).
- **Evidence filtered out.** For “How many tags does the tag filter accept?” the right v1 passage ranks first. Its 40% term coverage falls below the acceptance threshold.
- **Unsupported condition.** “Can I include image attachments as thumbnails?” matches 80% of the terms in v2. The passage describes file paths but leaves thumbnails unspecified. A reader should flag that answer.

Reproduce those cases individually to see their scores and selected context.

```sh
node examples/demo.ts v1 "Where are results saved?"
node examples/demo.ts v1 "How many tags does the tag filter accept?"
node examples/demo.ts v2 "Can I include image attachments as thumbnails?"
```

## Scope and next experiments

The in-memory index scans passages in a single edition. Exact word matching can miss paraphrases, and a passage can share words with a question while leaving a crucial condition unanswered. Read the cited lines before relying on an answer.

The [frozen follow-up](experiments/holdout/README.md) found no difference between the two rankings on this small corpus. The next useful test is an independently labelled corpus that distinguishes a missing requirement from conversational wording.

[AgentLab](https://github.com/gjmhandsome/agentlab) explores orchestration and approval. This project runs independently. A future AgentLab tool could accept a version and question, then return the passages and their source coordinates for review.

[Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)
