import type { OutlineHeading } from '../editor/MarkdownEditor';

interface OutlinePanelProps {
  headings: OutlineHeading[];
  onSelectHeading: (index: number) => void;
}

export function OutlinePanel({ headings, onSelectHeading }: OutlinePanelProps) {
  if (headings.length === 0) {
    return (
      <div style={{ padding: '12px 8px', fontSize: 12.5, color: 'var(--text-muted)' }}>
        Add headings (<code>#</code>, <code>##</code>) to build a live document outline.
      </div>
    );
  }

  const minLevel = Math.min(...headings.map((h) => h.level));

  return (
    <nav aria-label="Document outline">
      {headings.map((heading) => {
        const indent = Math.max(0, heading.level - minLevel) * 14 + 8;
        return (
          <button
            key={`${heading.index}-${heading.text}`}
            type="button"
            className="outline-item"
            style={{ paddingLeft: indent }}
            title={heading.text}
            onClick={() => onSelectHeading(heading.index)}
          >
            {heading.text}
          </button>
        );
      })}
    </nav>
  );
}
