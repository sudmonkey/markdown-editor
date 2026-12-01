import { Extension, type Editor, type Range } from '@tiptap/core';
import Suggestion, { type SuggestionOptions, type SuggestionProps } from '@tiptap/suggestion';
import { ReactRenderer } from '@tiptap/react';
import { SlashMenuPopup, type SlashMenuPopupRef } from '../components/SlashMenuPopup';

export interface SlashCommandItem {
  id: string;
  title: string;
  description: string;
  keywords: string[];
  action: (params: { editor: Editor; range: Range; openTablePicker: () => void }) => void;
}

export const SLASH_COMMAND_ITEMS: SlashCommandItem[] = [
  {
    id: 'h1',
    title: 'Heading 1',
    description: 'Large section heading',
    keywords: ['h1', 'heading', 'title'],
    action: ({ editor, range }) => editor.chain().focus().deleteRange(range).setHeading({ level: 1 }).run(),
  },
  {
    id: 'h2',
    title: 'Heading 2',
    description: 'Medium section heading',
    keywords: ['h2', 'heading', 'subtitle'],
    action: ({ editor, range }) => editor.chain().focus().deleteRange(range).setHeading({ level: 2 }).run(),
  },
  {
    id: 'h3',
    title: 'Heading 3',
    description: 'Small section heading',
    keywords: ['h3', 'heading'],
    action: ({ editor, range }) => editor.chain().focus().deleteRange(range).setHeading({ level: 3 }).run(),
  },
  {
    id: 'bullet',
    title: 'Bullet List',
    description: 'Unordered list',
    keywords: ['ul', 'bullet', 'list'],
    action: ({ editor, range }) => editor.chain().focus().deleteRange(range).toggleBulletList().run(),
  },
  {
    id: 'ordered',
    title: 'Numbered List',
    description: 'Ordered list',
    keywords: ['ol', 'number', 'ordered', 'list'],
    action: ({ editor, range }) => editor.chain().focus().deleteRange(range).toggleOrderedList().run(),
  },
  {
    id: 'task',
    title: 'Task List',
    description: 'Checklist with checkboxes',
    keywords: ['todo', 'task', 'check', 'checkbox'],
    action: ({ editor, range }) => editor.chain().focus().deleteRange(range).toggleTaskList().run(),
  },
  {
    id: 'table',
    title: 'Table',
    description: 'Insert a table by rows & columns',
    keywords: ['table', 'grid', 'rows', 'columns'],
    action: ({ editor, range, openTablePicker }) => {
      editor.chain().focus().deleteRange(range).run();
      openTablePicker();
    },
  },
  {
    id: 'mermaid',
    title: 'Mermaid Diagram',
    description: 'Flowchart, sequence, or state diagram',
    keywords: ['mermaid', 'diagram', 'chart', 'graph'],
    action: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).insertMermaid().run();
    },
  },
  {
    id: 'code',
    title: 'Code Block',
    description: 'Syntax-highlighted fenced code',
    keywords: ['code', 'fence', 'pre', 'snippet'],
    action: ({ editor, range }) => editor.chain().focus().deleteRange(range).toggleCodeBlock().run(),
  },
  {
    id: 'quote',
    title: 'Blockquote',
    description: 'Quoted text block',
    keywords: ['quote', 'blockquote'],
    action: ({ editor, range }) => editor.chain().focus().deleteRange(range).toggleBlockquote().run(),
  },
  {
    id: 'hr',
    title: 'Divider',
    description: 'Horizontal rule',
    keywords: ['hr', 'divider', 'line', 'rule'],
    action: ({ editor, range }) => editor.chain().focus().deleteRange(range).setHorizontalRule().run(),
  },
];

export interface SlashCommandOptions {
  openTablePicker: () => void;
  suggestion: Partial<SuggestionOptions<SlashCommandItem>>;
}

export const SlashCommandExtension = Extension.create<SlashCommandOptions>({
  name: 'slashCommand',

  addOptions() {
    return {
      openTablePicker: () => {},
      suggestion: {
        char: '/',
        startOfLine: false,
        items: ({ query }: { query: string }) => {
          const q = query.trim().toLowerCase();
          if (!q) return SLASH_COMMAND_ITEMS;
          return SLASH_COMMAND_ITEMS.filter(
            (item) =>
              item.title.toLowerCase().includes(q) ||
              item.description.toLowerCase().includes(q) ||
              item.keywords.some((k) => k.includes(q)),
          );
        },
        command: ({ editor, range, props }: { editor: Editor; range: Range; props: SlashCommandItem }) => {
          props.action({
            editor,
            range,
            openTablePicker: () => {},
          });
        },
        render: () => {
          let component: ReactRenderer<SlashMenuPopupRef> | null = null;
          let container: HTMLDivElement | null = null;

          const positionPopup = (props: SuggestionProps<SlashCommandItem>) => {
            if (!container || !props.clientRect) return;
            const rect = props.clientRect();
            if (!rect) return;
            const top = Math.min(rect.bottom + 6, window.innerHeight - 310);
            const left = Math.min(rect.left, window.innerWidth - 250);
            container.style.position = 'fixed';
            container.style.top = `${Math.max(8, top)}px`;
            container.style.left = `${Math.max(8, left)}px`;
            container.style.zIndex = '60';
          };

          return {
            onStart: (props: SuggestionProps<SlashCommandItem>) => {
              container = document.createElement('div');
              document.body.appendChild(container);
              component = new ReactRenderer(SlashMenuPopup, {
                props,
                editor: props.editor,
              });
              container.appendChild(component.element);
              positionPopup(props);
            },
            onUpdate: (props: SuggestionProps<SlashCommandItem>) => {
              component?.updateProps(props);
              positionPopup(props);
            },
            onKeyDown: (props: { event: KeyboardEvent }) => {
              if (props.event.key === 'Escape') {
                container?.remove();
                container = null;
                component?.destroy();
                component = null;
                return true;
              }
              return component?.ref?.onKeyDown(props.event) ?? false;
            },
            onExit: () => {
              container?.remove();
              container = null;
              component?.destroy();
              component = null;
            },
          };
        },
      },
    };
  },

  addProseMirrorPlugins() {
    const openTablePicker = this.options.openTablePicker;
    return [
      Suggestion({
        editor: this.editor,
        ...this.options.suggestion,
        command: ({ editor, range, props }: { editor: Editor; range: Range; props: SlashCommandItem }) => {
          props.action({
            editor,
            range,
            openTablePicker,
          });
        },
      }),
    ];
  },
});
