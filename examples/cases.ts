import type { EvalCase } from '../src/types.ts';

// Mark the line that answers each question, rather than just the section heading.
const v1 = (line: number) => ({ file: 'examples/leafnote-v1.md', line });
const v2 = (line: number) => ({ file: 'examples/leafnote-v2.md', line });

export const cases: readonly EvalCase[] = [
  { version: 'v1', question: 'What is the default export format?', expected: v1(5) },
  { version: 'v2', question: 'What is the default export format?', expected: v2(5) },
  { version: 'v1', question: 'What is the output destination?', expected: v1(8) },
  { version: 'v2', question: 'What is the output destination?', expected: v2(8) },
  { version: 'v1', question: 'How many tags does the tag filter accept?', expected: v1(11) },
  { version: 'v2', question: 'How do I select notes with both tags?', expected: v2(11) },
  { version: 'v1', question: 'How do I preview matching titles?', expected: v1(14) },
  { version: 'v2', question: 'How do I include image attachments?', expected: v2(17) },
  // The manual explains the destination without using either "results" or "saved".
  { version: 'v1', question: 'Where are results saved?', expected: v1(8) },
  { version: 'v1', question: 'How do I include image attachments?', expected: null },
  { version: 'v2', question: 'How long is the cloud retention period?', expected: null },
  // File paths are documented. Thumbnail generation is unspecified.
  { version: 'v2', question: 'Can I include image attachments as thumbnails?', expected: null },
];
