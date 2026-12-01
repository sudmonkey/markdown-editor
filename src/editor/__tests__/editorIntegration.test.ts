import { Editor } from '@tiptap/core';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import Link from '@tiptap/extension-link';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import StarterKit from '@tiptap/starter-kit';
import { common, createLowlight } from 'lowlight';
import { describe, expect, it } from 'vitest';
import { parseMarkdownToDoc } from '../../markdown/parse';
import { serializeDocToMarkdown } from '../../markdown/serialize';
import { FindReplaceExtension, findReplacePluginKey } from '../extensions/findReplace';
import { LocalImageNode } from '../extensions/localImage';
import { MermaidNode } from '../extensions/mermaid';
import { AlignedTableCell, AlignedTableHeader, TableColumnAlignment } from '../extensions/tableAlign';

const lowlight = createLowlight(common);

function createTestEditor(initialMarkdown = '') {
  return new Editor({
    extensions: [
      StarterKit.configure({ codeBlock: false }),
      CodeBlockLowlight.configure({ lowlight }),
      Link,
      TaskList,
      TaskItem.configure({ nested: true }),
      Table,
      TableRow,
      AlignedTableHeader,
      AlignedTableCell,
      TableColumnAlignment,
      MermaidNode,
      LocalImageNode,
      FindReplaceExtension,
    ],
    content: parseMarkdownToDoc(initialMarkdown),
  });
}

describe('TipTap Editor integration', () => {
  it('supports full table lifecycle: insert, add/remove rows & cols, align, delete table', () => {
    const editor = createTestEditor();

    // Insert 2x2 table (header + 1 body row)
    editor.commands.insertTable({ rows: 2, cols: 2, withHeaderRow: true });
    expect(editor.isActive('table')).toBe(true);

    // Add a row below and a column right -> 3x3
    editor.commands.addRowAfter();
    editor.commands.addColumnAfter();
    let tableNode = editor.getJSON().content?.find((n) => n.type === 'table');
    expect(tableNode?.content?.length).toBe(3);
    expect(tableNode?.content?.[0].content?.length).toBe(3);

    // Align active column center
    editor.commands.setTableColumnAlignment('center');
    const mdAfterAlign = serializeDocToMarkdown(editor.getJSON());
    expect(mdAfterAlign).toContain(':---:');

    // Delete a row and a column -> 2x2
    editor.commands.deleteRow();
    editor.commands.deleteColumn();
    tableNode = editor.getJSON().content?.find((n) => n.type === 'table');
    expect(tableNode?.content?.length).toBe(2);
    expect(tableNode?.content?.[0].content?.length).toBe(2);

    // Delete whole table
    editor.commands.deleteTable();
    expect(editor.isActive('table')).toBe(false);
    tableNode = editor.getJSON().content?.find((n) => n.type === 'table');
    expect(tableNode).toBeUndefined();

    editor.destroy();
  });

  it('inserts and serializes Mermaid diagrams cleanly', () => {
    const editor = createTestEditor('# Architecture\n');
    editor.commands.focus('end');
    editor.commands.insertMermaid('sequenceDiagram\n  Alice->>Bob: Hello');

    const md = serializeDocToMarkdown(editor.getJSON());
    expect(md).toContain('# Architecture');
    expect(md).toContain('```mermaid\nsequenceDiagram\n  Alice->>Bob: Hello\n```');
    editor.destroy();
  });

  it('finds, navigates, replaces, and replaces all matches in WYSIWYG mode', () => {
    const editor = createTestEditor('Alpha beta alpha BETA Alpha.\n');

    // Case-insensitive search
    editor.commands.setSearchTerm('alpha', false);
    let state = findReplacePluginKey.getState(editor.state);
    expect(state?.matches.length).toBe(3);
    expect(state?.activeIndex).toBe(0);

    // Next / prev navigation
    editor.commands.nextSearchMatch();
    state = findReplacePluginKey.getState(editor.state);
    expect(state?.activeIndex).toBe(1);

    editor.commands.prevSearchMatch();
    state = findReplacePluginKey.getState(editor.state);
    expect(state?.activeIndex).toBe(0);

    // Replace current match
    editor.commands.replaceCurrentMatch('Omega');
    expect(serializeDocToMarkdown(editor.getJSON())).toBe('Omega beta alpha BETA Alpha.\n');

    // Replace all remaining matches (case-insensitive)
    editor.commands.replaceAllMatches('Gamma');
    expect(serializeDocToMarkdown(editor.getJSON())).toBe('Omega beta Gamma BETA Gamma.\n');

    // Case-sensitive search
    editor.commands.setSearchTerm('BETA', true);
    state = findReplacePluginKey.getState(editor.state);
    expect(state?.matches.length).toBe(1);

    editor.commands.clearSearch();
    state = findReplacePluginKey.getState(editor.state);
    expect(state?.matches.length).toBe(0);

    editor.destroy();
  });

  it('loads and preserves a complex GFM document with tasks, tables, code, images, and Mermaid', () => {
    const sample = [
      '# Project Notes',
      '',
      '- [x] Set up PWA',
      '- [ ] Add screenshots',
      '',
      '| Feature | Status |',
      '| :------ | :----: |',
      '| Tables  | Ready  |',
      '',
      '![Preview](./assets/preview.png)',
      '',
      '```mermaid',
      'graph LR',
      '  Edit --> Save',
      '```',
      '',
    ].join('\n');

    const editor = createTestEditor(sample);
    const serialized = serializeDocToMarkdown(editor.getJSON());
    expect(parseMarkdownToDoc(serialized)).toEqual(parseMarkdownToDoc(sample));
    editor.destroy();
  });
});
