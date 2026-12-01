import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { Check, Code2, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useEditorContext } from '../EditorContext';

// Lazily load mermaid on first diagram render (still precached offline by Service Worker)
let mermaidPromise: Promise<typeof import('mermaid').default> | null = null;
function loadMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then((m) => m.default);
  }
  return mermaidPromise;
}

// Serialize mermaid renders so concurrent diagrams do not clobber global theme config
let renderQueue: Promise<void> = Promise.resolve();
let renderSeq = 0;

function enqueueMermaidRender(
  code: string,
  theme: 'light' | 'dark',
  baseId: string,
): Promise<{ svg: string; error: string | null }> {
  return new Promise((resolve) => {
    renderQueue = renderQueue.then(async () => {
      const trimmed = code.trim();
      if (!trimmed) {
        resolve({ svg: '', error: null });
        return;
      }

      renderSeq += 1;
      const renderId = `mmd-${baseId.replace(/[^a-zA-Z0-9]/g, '')}-${renderSeq}`;

      try {
        const mermaid = await loadMermaid();
        mermaid.initialize({
          startOnLoad: false,
          theme: theme === 'dark' ? 'dark' : 'default',
          securityLevel: 'strict',
          suppressErrorRendering: true,
        });
        const result = await mermaid.render(renderId, trimmed);
        resolve({ svg: result.svg, error: null });
      } catch (err) {
        // Remove any orphaned error element Mermaid may have injected
        const orphan = document.getElementById(renderId);
        orphan?.remove();
        const message = err instanceof Error ? err.message : String(err);
        resolve({ svg: '', error: message });
      }
    });
  });
}

export function MermaidNodeView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const { resolvedTheme } = useEditorContext();
  const code = String(node.attrs.code ?? '');
  const autoEdit = Boolean(node.attrs.autoEdit);

  const [isEditing, setIsEditing] = useState(autoEdit);
  const [svg, setSvg] = useState('');
  const [error, setError] = useState<string | null>(null);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const uid = useId();

  // Clear one-shot autoEdit flag once opened
  useEffect(() => {
    if (autoEdit) {
      setIsEditing(true);
      updateAttributes({ autoEdit: false });
    }
  }, [autoEdit, updateAttributes]);

  // Focus textarea when entering edit mode
  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [isEditing]);

  // Debounced live Mermaid rendering
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void enqueueMermaidRender(code, resolvedTheme, uid).then((res) => {
        if (cancelled) return;
        if (res.error) {
          setError(res.error);
        } else {
          setError(null);
          setSvg(res.svg);
        }
      });
    }, isEditing ? 180 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [code, resolvedTheme, uid, isEditing]);

  // Collapse back to rendered SVG when clicking outside
  useEffect(() => {
    if (!isEditing) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as globalThis.Node)) {
        setIsEditing(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isEditing]);

  return (
    <NodeViewWrapper
      ref={wrapperRef}
      className={`mermaid-block${isEditing || selected ? ' editing' : ''}`}
      data-type="mermaid"
      contentEditable={false}
    >
      {isEditing && (
        <div className="mermaid-toolbar">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 500 }}>
            <Code2 size={14} /> Mermaid Diagram
          </span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setIsEditing(false)}
              title="Done editing (Esc)"
            >
              <Check size={14} /> Done
            </button>
            <button
              type="button"
              className="icon-btn danger"
              onClick={() => deleteNode()}
              title="Delete diagram"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      )}

      <div
        className="mermaid-preview"
        onClick={() => setIsEditing(true)}
        title={isEditing ? undefined : 'Click to edit Mermaid diagram'}
      >
        {svg ? (
          <div dangerouslySetInnerHTML={{ __html: svg }} />
        ) : (
          <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            {error ? 'Fix syntax below to render diagram' : 'Click to edit Mermaid diagram…'}
          </span>
        )}
      </div>

      {isEditing && (
        <div className="mermaid-editor-area">
          <textarea
            ref={textareaRef}
            className="mermaid-textarea"
            value={code}
            spellCheck={false}
            placeholder="graph TD&#10;  A[Start] --> B[End]"
            onChange={(e) => updateAttributes({ code: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                setIsEditing(false);
              }
              // Keep Backspace/Enter inside textarea rather than letting ProseMirror swallow them
              e.stopPropagation();
            }}
          />
          {error && <div className="mermaid-error">{error}</div>}
        </div>
      )}
    </NodeViewWrapper>
  );
}
