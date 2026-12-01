import type { Editor } from '@tiptap/react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  Columns2,
  Rows2,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { TableColumnAlign } from '../extensions/tableAlign';

interface TableFloatingToolbarProps {
  editor: Editor;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
}

interface ToolbarPos {
  top: number;
  left: number;
}

export function TableFloatingToolbar({ editor, scrollContainerRef }: TableFloatingToolbarProps) {
  const [pos, setPos] = useState<ToolbarPos | null>(null);
  const [currentAlign, setCurrentAlign] = useState<TableColumnAlign>(null);

  useEffect(() => {
    const updatePosition = () => {
      if (!editor.isActive('table')) {
        setPos(null);
        return;
      }

      const cellAttrs = editor.getAttributes('tableCell');
      const headerAttrs = editor.getAttributes('tableHeader');
      setCurrentAlign((headerAttrs?.textAlign ?? cellAttrs?.textAlign ?? null) as TableColumnAlign);

      const { from } = editor.state.selection;
      const domAt = editor.view.domAtPos(from).node;
      const el = domAt instanceof HTMLElement ? domAt : domAt.parentElement;
      const tableEl = el?.closest('table');
      if (!tableEl) {
        setPos(null);
        return;
      }

      const rect = tableEl.getBoundingClientRect();
      const top = Math.max(54, rect.top - 42);
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - 420));
      setPos({ top, left });
    };

    updatePosition();
    editor.on('selectionUpdate', updatePosition);
    editor.on('transaction', updatePosition);

    const scrollEl = scrollContainerRef.current;
    scrollEl?.addEventListener('scroll', updatePosition, { passive: true });
    window.addEventListener('resize', updatePosition);

    return () => {
      editor.off('selectionUpdate', updatePosition);
      editor.off('transaction', updatePosition);
      scrollEl?.removeEventListener('scroll', updatePosition);
      window.removeEventListener('resize', updatePosition);
    };
  }, [editor, scrollContainerRef]);

  if (!pos) return null;

  return (
    <div
      className="floating-toolbar no-print"
      role="toolbar"
      aria-label="Table editing toolbar"
      style={{
        position: 'fixed',
        top: pos.top,
        left: pos.left,
      }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <button
        type="button"
        className="icon-btn icon-btn-square"
        title="Add row above"
        aria-label="Add row above"
        onClick={() => editor.chain().focus().addRowBefore().run()}
      >
        <ArrowUpToLine size={15} />
      </button>
      <button
        type="button"
        className="icon-btn icon-btn-square"
        title="Add row below"
        aria-label="Add row below"
        onClick={() => editor.chain().focus().addRowAfter().run()}
      >
        <ArrowDownToLine size={15} />
      </button>
      <button
        type="button"
        className="icon-btn icon-btn-square"
        title="Delete row"
        aria-label="Delete row"
        onClick={() => editor.chain().focus().deleteRow().run()}
      >
        <Rows2 size={15} />
      </button>

      <div className="topbar-divider" />

      <button
        type="button"
        className="icon-btn icon-btn-square"
        title="Add column left"
        aria-label="Add column left"
        onClick={() => editor.chain().focus().addColumnBefore().run()}
      >
        <ArrowLeftToLine size={15} />
      </button>
      <button
        type="button"
        className="icon-btn icon-btn-square"
        title="Add column right"
        aria-label="Add column right"
        onClick={() => editor.chain().focus().addColumnAfter().run()}
      >
        <ArrowRightToLine size={15} />
      </button>
      <button
        type="button"
        className="icon-btn icon-btn-square"
        title="Delete column"
        aria-label="Delete column"
        onClick={() => editor.chain().focus().deleteColumn().run()}
      >
        <Columns2 size={15} />
      </button>

      <div className="topbar-divider" />

      <button
        type="button"
        className={`icon-btn icon-btn-square${currentAlign === 'left' ? ' active' : ''}`}
        title="Align column left"
        aria-label="Align column left"
        onClick={() =>
          editor
            .chain()
            .focus()
            .setTableColumnAlignment(currentAlign === 'left' ? null : 'left')
            .run()
        }
      >
        <AlignLeft size={15} />
      </button>
      <button
        type="button"
        className={`icon-btn icon-btn-square${currentAlign === 'center' ? ' active' : ''}`}
        title="Align column center"
        aria-label="Align column center"
        onClick={() =>
          editor
            .chain()
            .focus()
            .setTableColumnAlignment(currentAlign === 'center' ? null : 'center')
            .run()
        }
      >
        <AlignCenter size={15} />
      </button>
      <button
        type="button"
        className={`icon-btn icon-btn-square${currentAlign === 'right' ? ' active' : ''}`}
        title="Align column right"
        aria-label="Align column right"
        onClick={() =>
          editor
            .chain()
            .focus()
            .setTableColumnAlignment(currentAlign === 'right' ? null : 'right')
            .run()
        }
      >
        <AlignRight size={15} />
      </button>

      <div className="topbar-divider" />

      <button
        type="button"
        className="icon-btn icon-btn-square danger"
        title="Delete whole table"
        aria-label="Delete whole table"
        onClick={() => editor.chain().focus().deleteTable().run()}
      >
        <Trash2 size={15} />
      </button>
    </div>
  );
}
