import { describe, expect, it } from 'vitest';
import { parseMarkdownToDoc } from '../parse';
import { serializeDocToMarkdown } from '../serialize';

describe('GFM Markdown round-trip', () => {
  it('handles empty input cleanly', () => {
    const doc = parseMarkdownToDoc('');
    expect(doc.type).toBe('doc');
    expect(serializeDocToMarkdown(doc)).toBe('');
  });

  it('round-trips headings, inline formatting, and links', () => {
    const input = [
      '# Title',
      '',
      '## Subtitle',
      '',
      'A paragraph with **bold**, *italic*, ~~strike~~, `inline code`, and a [link](https://example.com).',
      '',
    ].join('\n');

    const doc = parseMarkdownToDoc(input);
    const out = serializeDocToMarkdown(doc);
    expect(out).toBe(input);
  });

  it('round-trips bullet, ordered, nested, and task lists', () => {
    const input = [
      '- First item',
      '- Second item',
      '  - Nested bullet',
      '',
      '1. Step one',
      '2. Step two',
      '',
      '- [ ] Todo item',
      '- [x] Completed item',
      '',
    ].join('\n');

    const doc = parseMarkdownToDoc(input);
    const out = serializeDocToMarkdown(doc);
    expect(out).toBe(input);
  });

  it('round-trips fenced code blocks and Mermaid diagrams', () => {
    const input = [
      '```typescript',
      'const answer: number = 42;',
      '```',
      '',
      '```mermaid',
      'graph TD',
      '  A[Start] --> B[Finish]',
      '```',
      '',
    ].join('\n');

    const doc = parseMarkdownToDoc(input);
    expect(doc.content?.[0].type).toBe('codeBlock');
    expect(doc.content?.[1].type).toBe('mermaid');
    expect(serializeDocToMarkdown(doc)).toBe(input);
  });

  it('round-trips tables with column alignments and escaped pipes', () => {
    const input = [
      '| Name   | Role   | Score |',
      '| :----- | :----: | ----: |',
      '| Alice  | Editor |   100 |',
      '| Bob    | A \\| B |    95 |',
      '',
    ].join('\n');

    const doc = parseMarkdownToDoc(input);
    const table = doc.content?.[0];
    expect(table?.type).toBe('table');
    const headerCells = table?.content?.[0].content ?? [];
    expect(headerCells[0].attrs?.textAlign).toBe('left');
    expect(headerCells[1].attrs?.textAlign).toBe('center');
    expect(headerCells[2].attrs?.textAlign).toBe('right');

    const out = serializeDocToMarkdown(doc);
    // Re-parse serialized output to verify structural equivalence
    const reparsed = parseMarkdownToDoc(out);
    expect(reparsed).toEqual(doc);
  });

  it('round-trips relative and remote images plus blockquotes and horizontal rules', () => {
    const input = [
      '> A thoughtful quote.',
      '',
      '---',
      '',
      '![Diagram](./assets/diagram.png)',
      '',
      '![Remote](https://example.com/pic.png "Caption")',
      '',
    ].join('\n');

    const doc = parseMarkdownToDoc(input);
    const out = serializeDocToMarkdown(doc);
    expect(out).toBe(input);
  });

  it('safely handles inline code containing backticks', () => {
    const input = 'Use ``a `b` c`` in markdown.\n';
    const doc = parseMarkdownToDoc(input);
    const out = serializeDocToMarkdown(doc);
    expect(out).toBe(input);
  });
});
