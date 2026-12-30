# Release check

Run `npm ci --ignore-scripts` and `npm run verify`. With Node 26.15.1 the strict type check, all 15 tests and the CLI walkthrough passed from the lockfile.

The [retriever tests](../tests/rag.test.mjs) use separate, small fixtures. They cover CRLF coordinates, heading boundaries, isolated versions, normalized similarity, a pair whose order changes after reranking, tight context budgets, cutoff ranks and invalid inputs. [Example tests](../tests/example.test.mjs) map retrieved text back to file lines and independently recompute the ranks in the example evaluation.

For the 12 teaching questions, 8 of 9 answerable queries retrieved their evidence in the first three passages. Two of three missing-evidence queries abstained. The thumbnail query returned a passage about file paths that leaves thumbnail support unspecified. The tag-count question retrieved the right passage and then abstained. Both cases illustrate the limits of the fixed lexical baseline. This release includes no learned embeddings, external generation or production-scale benchmarking.
