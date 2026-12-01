import type { JSONContent } from '@tiptap/core';

interface SerializeContext {
  inTableCell?: boolean;
}

function wrapInlineCode(text: string): string {
  const matches = text.match(/`+/g);
  const maxRun = matches ? Math.max(...matches.map((m) => m.length)) : 0;
  const fence = '`'.repeat(maxRun + 1);
  const needsPadding = text.startsWith('`') || text.endsWith('`') || (text.startsWith(' ') && text.endsWith(' ') && text.trim().length > 0);
  return needsPadding ? `${fence} ${text} ${fence}` : `${fence}${text}${fence}`;
}

function escapeTableCellText(text: string): string {
  return text.replace(/\|/g, '\\|');
}

function serializeInline(nodes: JSONContent[] | undefined, ctx: SerializeContext = {}): string {
  if (!nodes || nodes.length === 0) {
    return '';
  }

  let output = '';

  for (const node of nodes) {
    if (node.type === 'text') {
      const raw = node.text ?? '';
      const marks = node.marks ?? [];
      const hasCode = marks.some((m) => m.type === 'code');

      let formatted = hasCode ? wrapInlineCode(raw) : raw;
      if (ctx.inTableCell) {
        formatted = escapeTableCellText(formatted);
      }

      // Apply non-code formatting marks in a deterministic order
      const markTypes = new Set(marks.map((m) => m.type));
      if (markTypes.has('bold')) {
        formatted = `**${formatted}**`;
      }
      if (markTypes.has('italic')) {
        formatted = `*${formatted}*`;
      }
      if (markTypes.has('strike')) {
        formatted = `~~${formatted}~~`;
      }

      const linkMark = marks.find((m) => m.type === 'link');
      if (linkMark?.attrs?.href) {
        const href = String(linkMark.attrs.href);
        const title = linkMark.attrs.title ? ` "${String(linkMark.attrs.title).replace(/"/g, '\\"')}"` : '';
        formatted = `[${formatted}](${href}${title})`;
      }

      output += formatted;
    } else if (node.type === 'localImage' || node.type === 'image') {
      const src = String(node.attrs?.src ?? '');
      const alt = String(node.attrs?.alt ?? '');
      const title = node.attrs?.title ? ` "${String(node.attrs.title).replace(/"/g, '\\"')}"` : '';
      const imgMd = `![${alt}](${src}${title})`;
      output += ctx.inTableCell ? escapeTableCellText(imgMd) : imgMd;
    } else if (node.type === 'hardBreak') {
      output += ctx.inTableCell ? '<br>' : '  \n';
    }
  }

  return output;
}

function chooseCodeFence(content: string): string {
  const matches = content.match(/^`+/gm);
  const maxRun = matches ? Math.max(...matches.map((m) => m.length)) : 0;
  return '`'.repeat(Math.max(3, maxRun + 1));
}

function serializeTable(node: JSONContent): string {
  const rows = node.content ?? [];
  if (rows.length === 0) {
    return '';
  }

  const matrix: string[][] = [];
  const alignments: Array<'left' | 'center' | 'right' | null> = [];

  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r];
    const cells = row.content ?? [];
    const serializedRow: string[] = [];

    for (let c = 0; c < cells.length; c += 1) {
      const cell = cells[c];
      const align = cell.attrs?.textAlign as 'left' | 'center' | 'right' | null | undefined;
      if (r === 0) {
        alignments[c] = align ?? null;
      } else if (!alignments[c] && align) {
        alignments[c] = align;
      }

      const paragraphs = (cell.content ?? [])
        .map((child) => serializeInline(child.content, { inTableCell: true }))
        .join('<br>')
        .replace(/\r?\n/g, '<br>')
        .trim();

      serializedRow.push(paragraphs);
    }

    matrix.push(serializedRow);
  }

  const colCount = Math.max(...matrix.map((row) => row.length), 1);
  for (const row of matrix) {
    while (row.length < colCount) {
      row.push('');
    }
  }

  const colWidths = Array.from({ length: colCount }, (_, col) => {
    const align = alignments[col] ?? null;
    const minSep = align === 'center' ? 5 : align ? 4 : 3;
    const maxCell = Math.max(...matrix.map((row) => row[col].length), 0);
    return Math.max(minSep, maxCell);
  });

  const formatRow = (row: string[]) =>
    `| ${row.map((cell, i) => cell.padEnd(colWidths[i], ' ')).join(' | ')} |`;

  const separator = `| ${colWidths
    .map((width, i) => {
      const align = alignments[i] ?? null;
      if (align === 'left') return `:${'-'.repeat(Math.max(2, width - 1))}`;
      if (align === 'right') return `${'-'.repeat(Math.max(2, width - 1))}:`;
      if (align === 'center') return `:${'-'.repeat(Math.max(1, width - 2))}:`;
      return '-'.repeat(Math.max(3, width));
    })
    .join(' | ')} |`;

  const lines = [formatRow(matrix[0]), separator, ...matrix.slice(1).map(formatRow)];
  return lines.join('\n');
}

function indentContinuation(text: string, indent: string): string {
  return text
    .split('\n')
    .map((line, idx) => (idx === 0 ? line : line.length > 0 ? `${indent}${line}` : ''))
    .join('\n');
}

function serializeListItemChildren(children: JSONContent[] | undefined, indent: string): string {
  if (!children || children.length === 0) {
    return '';
  }

  const parts: string[] = [];
  for (let i = 0; i < children.length; i += 1) {
    const child = children[i];
    const serialized = serializeBlock(child);
    if (i === 0) {
      parts.push(indentContinuation(serialized, indent));
    } else {
      const isNestedList =
        child.type === 'bulletList' || child.type === 'orderedList' || child.type === 'taskList';
      const separator = isNestedList ? '\n' : '\n\n';
      const indented = serialized
        .split('\n')
        .map((line) => (line.length > 0 ? `${indent}${line}` : ''))
        .join('\n');
      parts.push(`${separator}${indented}`);
    }
  }

  return parts.join('');
}

function serializeBlock(node: JSONContent): string {
  switch (node.type) {
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
      const text = serializeInline(node.content);
      return `${'#'.repeat(level)} ${text}`.trimEnd();
    }
    case 'paragraph': {
      return serializeInline(node.content);
    }
    case 'blockquote': {
      const inner = serializeBlocks(node.content ?? []);
      return inner
        .split('\n')
        .map((line) => (line.length > 0 ? `> ${line}` : '>'))
        .join('\n');
    }
    case 'bulletList': {
      return (node.content ?? [])
        .map((item) => `- ${serializeListItemChildren(item.content, '  ')}`)
        .join('\n');
    }
    case 'orderedList': {
      const start = Number(node.attrs?.start ?? 1);
      return (node.content ?? [])
        .map((item, idx) => {
          const prefix = `${start + idx}. `;
          return `${prefix}${serializeListItemChildren(item.content, ' '.repeat(prefix.length))}`;
        })
        .join('\n');
    }
    case 'taskList': {
      return (node.content ?? [])
        .map((item) => {
          const check = item.attrs?.checked ? 'x' : ' ';
          return `- [${check}] ${serializeListItemChildren(item.content, '  ')}`;
        })
        .join('\n');
    }
    case 'codeBlock': {
      const lang = node.attrs?.language ? String(node.attrs.language) : '';
      const code = (node.content ?? []).map((n) => n.text ?? '').join('');
      const fence = chooseCodeFence(code);
      return `${fence}${lang}\n${code}\n${fence}`;
    }
    case 'mermaid': {
      const code = String(node.attrs?.code ?? '');
      const fence = chooseCodeFence(code);
      return `${fence}mermaid\n${code}\n${fence}`;
    }
    case 'horizontalRule': {
      return '---';
    }
    case 'table': {
      return serializeTable(node);
    }
    default: {
      if (node.content) {
        return serializeBlocks(node.content);
      }
      return '';
    }
  }
}

function serializeBlocks(nodes: JSONContent[]): string {
  const parts: string[] = [];
  for (const node of nodes) {
    parts.push(serializeBlock(node));
  }
  return parts.join('\n\n');
}

export function serializeDocToMarkdown(doc: JSONContent): string {
  const content = doc.content ?? [];
  if (
    content.length === 1 &&
    content[0].type === 'paragraph' &&
    (!content[0].content || content[0].content.length === 0)
  ) {
    return '';
  }

  const md = serializeBlocks(content);
  return md.endsWith('\n') ? md : `${md}\n`;
}
