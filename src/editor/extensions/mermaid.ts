import { InputRule, Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { MermaidNodeView } from '../components/MermaidNodeView';

export const DEFAULT_MERMAID_CODE = `graph TD
  A[Start] --> B{Decision}
  B -->|Yes| C[Done]
  B -->|No| D[Iterate]`;

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    mermaid: {
      insertMermaid: (code?: string) => ReturnType;
    };
  }
}

export const MermaidNode = Node.create({
  name: 'mermaid',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      code: {
        default: DEFAULT_MERMAID_CODE,
      },
      autoEdit: {
        default: false,
        rendered: false,
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="mermaid"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'mermaid' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MermaidNodeView);
  },

  addCommands() {
    return {
      insertMermaid:
        (code = DEFAULT_MERMAID_CODE) =>
        ({ commands }) => {
          return commands.insertContent([
            {
              type: this.name,
              attrs: { code, autoEdit: true },
            },
            {
              type: 'paragraph',
            },
          ]);
        },
    };
  },

  addInputRules() {
    return [
      new InputRule({
        find: /^```mermaid\s$/,
        handler: ({ state, range }) => {
          const { tr } = state;
          const start = range.from;
          const end = range.to;
          const node = this.type.create({ code: DEFAULT_MERMAID_CODE, autoEdit: true });
          tr.replaceWith(start - 1, end, node);
        },
      }),
    ];
  },

  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { selection } = editor.state;
        if (!selection.empty) return false;
        const { $from } = selection;
        if ($from.parent.type.name !== 'paragraph') return false;
        const text = $from.parent.textContent.trim();
        if (text !== '```mermaid') return false;

        const blockStart = $from.before();
        const blockEnd = $from.after();
        editor
          .chain()
          .focus()
          .deleteRange({ from: blockStart, to: blockEnd })
          .insertMermaid(DEFAULT_MERMAID_CODE)
          .run();
        return true;
      },
    };
  },
});
