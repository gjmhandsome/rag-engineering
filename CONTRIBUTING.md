# Contributing

Please start a GitHub issue with a small, public example, the Node version, expected behavior and observed result. Keep credentials, customer material, private prompts and raw service responses out of issues and fixtures.

1. Use Node 26 and run `npm ci --ignore-scripts`.
2. Add a focused regression test under `tests/` with deterministic inputs. Keep the default path offline.
3. Run `npm run verify`. Check that the example and README still agree.
4. Open a focused pull request with the reason for the change, how you verified it and any new limitations.

Report sensitive problems privately via the contact on [the maintainer’s profile](https://github.com/gjmhandsome). Include no live secrets.
