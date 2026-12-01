import type { Editor } from '@tiptap/react';
import { Bold, Check, Code, Italic, Link2, Strikethrough, Unlink } from 'lucide-react';
import { useEffect, useState } from 'react';

interface SelectionBubbleMenuProps {
  editor: Editor;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
}

interface MenuCoords {
  top: number;
  left: number;
}

export function SelectionBubbleMenu({ editor, scrollContainerRef }: SelectionBubbleMenuProps) {
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const [editingLink, setEditingLink] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');

  useEffect(() => {
    const updateMenu = () => {
      const { selection } = editor.state;
      if (selection.empty || editor.isActive('codeBlock') || editor.isActive('mermaid')) {
        setCoords(null);
        setEditingLink(false);
        return;
      }

      try {
        const start = editor.view.coordsAtPos(selection.from);
        const end = editor.view.coordsAtPos(selection.to);
        const centerX = (start.left + end.right) / 2;
        const top = Math.max(52, Math.min(start.top, end.top) - 44);
        const left = Math.max(12, Math.min(centerX - 105, window.innerWidth - 260));
        setCoords({ top, left });
      } catch {
        setCoords(null);
      }
    };

    const handleBlur = () => {
      // Allow clicks inside the link input without dismissing
      window.setTimeout(() => {
        if (!editingLink && !editor.isFocused) {
          setCoords(null);
        }
      }, 120);
    };

    editor.on('selectionUpdate', updateMenu);
    editor.on('transaction', updateMenu);
    editor.on('blur', handleBlur);

    const scrollEl = scrollContainerRef.current;
    scrollEl?.addEventListener('scroll', updateMenu, { passive: true });
    window.addEventListener('resize', updateMenu);

    return () => {
      editor.off('selectionUpdate', updateMenu);
      editor.off('transaction', updateMenu);
      editor.off('blur', handleBlur);
      scrollEl?.removeEventListener('scroll', updateMenu);
      window.removeEventListener('resize', updateMenu);
    };
  }, [editor, scrollContainerRef, editingLink]);

  if (!coords) return null;

  const startLinkEdit = () => {
    const existing = editor.getAttributes('link').href ?? '';
    setLinkUrl(String(existing));
    setEditingLink(true);
  };

  const applyLink = () => {
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
    } else {
      editor.chain().focus().extendMarkRange('link').setLink({ href: trimmed }).run();
    }
    setEditingLink(false);
  };

  return (
    <div
      className="floating-toolbar no-print"
      role="toolbar"
      aria-label="Text formatting toolbar"
      style={{
        position: 'fixed',
        top: coords.top,
        left: coords.left,
      }}
      onMouseDown={(e) => {
        if (!editingLink) e.preventDefault();
      }}
    >
      {editingLink ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '0 2px' }}>
          <input
            type="url"
            className="find-input"
            style={{ width: 210, height: 26 }}
            placeholder="https://example.com"
            value={linkUrl}
            autoFocus
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setEditingLink(false);
              }
            }}
          />
          <button
            type="button"
            className="icon-btn icon-btn-square"
            onClick={applyLink}
            title="Apply link"
          >
            <Check size={14} />
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            className={`icon-btn icon-btn-square${editor.isActive('bold') ? ' active' : ''}`}
            title="Bold (Ctrl+B)"
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <Bold size={14} />
          </button>
          <button
            type="button"
            className={`icon-btn icon-btn-square${editor.isActive('italic') ? ' active' : ''}`}
            title="Italic (Ctrl+I)"
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <Italic size={14} />
          </button>
          <button
            type="button"
            className={`icon-btn icon-btn-square${editor.isActive('strike') ? ' active' : ''}`}
            title="Strikethrough"
            onClick={() => editor.chain().focus().toggleStrike().run()}
          >
            <Strikethrough size={14} />
          </button>
          <button
            type="button"
            className={`icon-btn icon-btn-square${editor.isActive('code') ? ' active' : ''}`}
            title="Inline code"
            onClick={() => editor.chain().focus().toggleCode().run()}
          >
            <Code size={14} />
          </button>
          <button
            type="button"
            className={`icon-btn icon-btn-square${editor.isActive('link') ? ' active' : ''}`}
            title="Edit link"
            onClick={startLinkEdit}
          >
            <Link2 size={14} />
          </button>
          {editor.isActive('link') && (
            <button
              type="button"
              className="icon-btn icon-btn-square"
              title="Remove link"
              onClick={() => editor.chain().focus().unsetLink().run()}
            >
              <Unlink size={14} />
            </button>
          )}
        </>
      )}
    </div>
  );
}
