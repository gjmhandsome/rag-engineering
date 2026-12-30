# A stricter filter fixed three answers and broke three others

The two policies both scored **6/12**. The stricter policy refused all four unsupported questions. It also refused six of the eight questions that the manuals actually answer. I would keep the existing default for now and surface the words a passage does not cover.

[Protocol](protocol.md) · [Frozen questions and labels](cases.json) · [Case-level results](results.json) · [Comparison file](comparison.json) · [Evaluator](evaluate.ts)

## What changed

I fixed the [two manuals](https://github.com/gjmhandsome/rag-engineering/tree/e3290c04e7ba1ce3e42f512dbcfa3dc96097c8c2/examples) and committed the [labels and comparison rules](https://github.com/gjmhandsome/rag-engineering/commit/deb5b064a5ee0e2a6ffa9188b77b44b4aa0f8016) before running this comparison. These twelve questions supplement the original cases. They use the same fictional manuals and authoring process. They are not an independent sample of real user questions.

| Ranking | Acceptance per passage | Hit@3 | MRR@3 | Target in context | First citation correct | Refused answerable | Refused missing |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Cosine | More than half | 8/8 | 1.0 | 5/8 | 5/8 | 3/8 | 1/4 |
| Hybrid | More than half | 8/8 | 1.0 | 5/8 | 5/8 | 3/8 | 1/4 |
| Hybrid | All terms | 8/8 | 1.0 | 2/8 | 2/8 | 6/8 | 4/4 |

Hybrid uses 70% cosine and 30% distinct term coverage. Each run searched only the requested edition, kept up to three matches and packed at most 1,200 UTF-16 code units of labelled text. All eight target passages ranked first under both rankings. The difference here came from the acceptance rule. This small comparison gives no reason to prefer one ranking.

## Which answers changed?

| Case | Majority | All terms | Words missing in the best match |
| --- | --- | --- | --- |
| [force-markdown](../../examples/leafnote-v2.md#L5) | Correct line | Refused | instead |
| [local-file](../../examples/leafnote-v1.md#L8) | Correct line | Refused | filename, receives |
| [preview-v1](../../examples/leafnote-v1.md#L14) | Correct line | Refused | command, lets, me, see |
| [encrypt-output](../../examples/leafnote-v2.md#L8) | Unrelated condition | Refused | encrypted |
| [alphabetical](../../examples/leafnote-v1.md#L14) | Unrelated condition | Refused | sorted, alphabetically |
| [embedded](../../examples/leafnote-v2.md#L17) | Unrelated condition | Refused | embedded, binary, data |

Both policies found the target for `repeat-filter` and `image-references`. Both correctly refused `gzip` and incorrectly refused `default-as-text`, `pipe-destination` and `single-label`.

“Instead” and “encrypted” are both absent from the corresponding passage. The first word helps phrase the question. The second adds a requirement. A count of missing words cannot distinguish those roles. If unsupported answers are more costly than a refusal, a stricter rule may still be appropriate. That cost needs to be specified separately.

## Reproduce the decision

From the repository root with Node.js 24.12 or later, run these commands without installing packages.

```sh
node experiments/holdout/evaluate.ts
node experiments/holdout/evaluate.ts --check
node inspect.ts --version v2 --question "How can I export Markdown instead of the default JSON?" --all examples/leafnote-v2.md
node inspect.ts --version v2 --question "How can I write the result to an encrypted output file?" --all examples/leafnote-v2.md
```

Remove `--all` to inspect the default. Use `--json` on the evaluator for all three result sets or `--comparison` to export reference labels and two sets of predictions. With a sibling clone of [LLM Evaluation](https://github.com/gjmhandsome/llm-evaluation), the following command reports three regressions and exits with 1.

```sh
node experiments/holdout/evaluate.ts --comparison | node ../llm-evaluation/compare.ts --check -
```

Each passage in these manuals contains a heading and one body line. The prediction is the **first citation's file, edition and last line**, or `insufficient`. The evaluator checks this structure and the exact passage against its source. A pass is an exact source label match for an answerable question or an abstention for a missing detail. This proxy tests provenance. It cannot establish that a natural-language answer is correct. No model generated these predictions.
