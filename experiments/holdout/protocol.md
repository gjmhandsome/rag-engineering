# A second set of questions

Freeze the two [v1](../../examples/leafnote-v1.md) and [v2](../../examples/leafnote-v2.md) manuals from `e3290c04e7ba1ce3e42f512dbcfa3dc96097c8c2` and the [twelve labels](cases.json) before running a comparison. Each answerable case has a target body line. A null label means the edition does not document the requested detail. There are eight targets and four missing details.

The same authoring process produced the fixtures and this exercise. These are newly worded questions on a familiar corpus, not an independently collected benchmark. Keep the original teaching cases separate. Do not change the labels or thresholds after seeing the results.

For each question, search just its specified edition. Keep the top three matches and a 1,200-character context budget. Compare cosine alone with the original 70% cosine and 30% term-coverage score. Hold the acceptance rule at more than half the terms. In a second comparison, keep the original ranking and require all distinct content terms in a single accepted passage.

Report top-three hit count, mean reciprocal rank, target inclusion in the packed context, target in the first quoted passage, refusals on answerable cases and correct refusals on missing details. Give the individual case IDs. A line match checks provenance only. It cannot prove that the answer satisfies every condition. Check the experiment against the current implementation before treating any difference as meaningful.
