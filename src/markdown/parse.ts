import type { JSONContent } from '@tiptap/core';
import type {
  AlignType,
  Blockquote,
  Code,
  Heading,
  List,
  ListItem,
  Paragraph,
  PhrasingContent,
  Root,
  RootContent,
  Table,
  TableCell,
} from 'mdast';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';

type Mark = {
  type: string;
  attrs?: Record<string, unknown>;
};

const parser = unified().use(remarkParse).use(remarkGfm);

function convertInline(nodes: PhrasingContent[], activeMarks: Mark[] = []): JSONContent[] {
  const result: JSONContent[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case 'text': {
        if (node.value.length > 0) {
          const item: JSONContent = { type: 'text', text: node.value };
          if (activeMarks.length > 0) {
            item.marks = activeMarks.map((m) => (m.attrs ? { ...m, attrs: { ...m.attrs } } : { type: m.type }));
          }
          result.push(item);
        }
        break;
      }
      case 'strong': {
        result.push(...convertInline(node.children, [...activeMarks, { type: 'bold' }]));
        break;
      }
      case 'emphasis': {
        result.push(...convertInline(node.children, [...activeMarks, { type: 'italic' }]));
        break;
      }
      case 'delete': {
        result.push(...convertInline(node.children, [...activeMarks, { type: 'strike' }]));
        break;
      }
      case 'inlineCode': {
        if (node.value.length > 0) {
          result.push({
            type: 'text',
            text: node.value,
            marks: [...activeMarks, { type: 'code' }],
          });
        }
        break;
      }
      case 'link': {
        const linkMark: Mark = {
          type: 'link',
          attrs: {
            href: node.url,
            target: '_blank',
            rel: 'noopener noreferrer nofollow',
            ...(node.title ? { title: node.title } : {}),
          },
        };
        result.push(...convertInline(node.children, [...activeMarks, linkMark]));
        break;
      }
      case 'image': {
        result.push({
          type: 'localImage',
          attrs: {
            src: node.url,
            alt: node.alt ?? '',
            title: node.title ?? null,
          },
        });
        break;
      }
      case 'break': {
        result.push({ type: 'hardBreak' });
        break;
      }
      case 'html': {
        if (/^<br\s*\/?>$/i.test(node.value.trim())) {
          result.push({ type: 'hardBreak' });
        } else if (node.value.length > 0) {
          result.push({
            type: 'text',
            text: node.value,
            ...(activeMarks.length > 0 ? { marks: activeMarks } : {}),
          });
        }
        break;
      }
      default: {
        // Fallback for any other phrasing node with children or value
        const anyNode = node as { children?: PhrasingContent[]; value?: string };
        if (Array.isArray(anyNode.children)) {
          result.push(...convertInline(anyNode.children, activeMarks));
        } else if (typeof anyNode.value === 'string' && anyNode.value.length > 0) {
          result.push({
            type: 'text',
            text: anyNode.value,
            ...(activeMarks.length > 0 ? { marks: activeMarks } : {}),
          });
        }
        break;
      }
    }
  }

  return result;
}

function convertParagraph(node: Paragraph): JSONContent {
  const content = convertInline(node.children);
  return content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' };
}

function convertHeading(node: Heading): JSONContent {
  const content = convertInline(node.children);
  return {
    type: 'heading',
    attrs: { level: node.depth },
    ...(content.length > 0 ? { content } : {}),
  };
}

function convertCode(node: Code): JSONContent {
  const lang = (node.lang ?? '').trim();
  if (lang.toLowerCase() === 'mermaid') {
    return {
      type: 'mermaid',
      attrs: {
        code: node.value,
      },
    };
  }

  return {
    type: 'codeBlock',
    attrs: {
      language: lang || null,
    },
    ...(node.value.length > 0 ? { content: [{ type: 'text', text: node.value }] } : {}),
  };
}

function convertBlockquote(node: Blockquote): JSONContent {
  const content = convertBlocks(node.children);
  return {
    type: 'blockquote',
    content: content.length > 0 ? content : [{ type: 'paragraph' }],
  };
}

function convertListItem(node: ListItem, isTask: boolean): JSONContent {
  const content = convertBlocks(node.children);
  const safeContent = content.length > 0 ? content : [{ type: 'paragraph' }];

  if (isTask) {
    return {
      type: 'taskItem',
      attrs: { checked: Boolean(node.checked) },
      content: safeContent,
    };
  }

  return {
    type: 'listItem',
    content: safeContent,
  };
}

function convertList(node: List): JSONContent {
  const isTaskList = node.children.some((item) => typeof item.checked === 'boolean');

  if (isTaskList) {
    return {
      type: 'taskList',
      content: node.children.map((item) => convertListItem(item, true)),
    };
  }

  if (node.ordered) {
    return {
      type: 'orderedList',
      attrs: { start: node.start ?? 1 },
      content: node.children.map((item) => convertListItem(item, false)),
    };
  }

  return {
    type: 'bulletList',
    content: node.children.map((item) => convertListItem(item, false)),
  };
}

function convertTableCell(cell: TableCell | undefined, isHeader: boolean, align: AlignType): JSONContent {
  const inline = cell ? convertInline(cell.children) : [];
  return {
    type: isHeader ? 'tableHeader' : 'tableCell',
    attrs: {
      colspan: 1,
      rowspan: 1,
      colwidth: null,
      textAlign: align ?? null,
    },
    content: [inline.length > 0 ? { type: 'paragraph', content: inline } : { type: 'paragraph' }],
  };
}

function convertTable(node: Table): JSONContent {
  const alignments = node.align ?? [];
  const colCount = Math.max(
    alignments.length,
    ...node.children.map((row) => row.children.length),
    1,
  );

  const rows: JSONContent[] = node.children.map((row, rowIndex) => {
    const isHeader = rowIndex === 0;
    const cells: JSONContent[] = [];
    for (let col = 0; col < colCount; col += 1) {
      cells.push(convertTableCell(row.children[col], isHeader, alignments[col] ?? null));
    }
    return {
      type: 'tableRow',
      content: cells,
    };
  });

  return {
    type: 'table',
    content: rows,
  };
}

function convertBlocks(nodes: RootContent[]): JSONContent[] {
  const result: JSONContent[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case 'heading':
        result.push(convertHeading(node));
        break;
      case 'paragraph':
        result.push(convertParagraph(node));
        break;
      case 'code':
        result.push(convertCode(node));
        break;
      case 'blockquote':
        result.push(convertBlockquote(node));
        break;
      case 'list':
        result.push(convertList(node));
        break;
      case 'thematicBreak':
        result.push({ type: 'horizontalRule' });
        break;
      case 'table':
        result.push(convertTable(node));
        break;
      case 'html':
        if (node.value.trim().length > 0) {
          result.push({
            type: 'paragraph',
            content: [{ type: 'text', text: node.value }],
          });
        }
        break;
      default:
        break;
    }
  }

  return result;
}

export function parseMarkdownToDoc(markdown: string): JSONContent {
  if (!markdown || markdown.trim().length === 0) {
    return {
      type: 'doc',
      content: [{ type: 'paragraph' }],
    };
  }

  const tree = parser.parse(markdown) as Root;
  const content = convertBlocks(tree.children);

  return {
    type: 'doc',
    content: content.length > 0 ? content : [{ type: 'paragraph' }],
  };
}
