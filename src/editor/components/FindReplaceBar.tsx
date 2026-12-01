import { CaseSensitive, ChevronDown, ChevronUp, Replace, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

interface FindReplaceBarProps {
  query: string;
  replacement: string;
  caseSensitive: boolean;
  showReplace: boolean;
  matchCount: number;
  activeMatchIndex: number;
  onQueryChange: (q: string) => void;
  onReplacementChange: (r: string) => void;
  onToggleCaseSensitive: () => void;
  onToggleReplace: () => void;
  onNext: () => void;
  onPrev: () => void;
  onReplaceOne: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
}

export function FindReplaceBar({
  query,
  replacement,
  caseSensitive,
  showReplace,
  matchCount,
  activeMatchIndex,
  onQueryChange,
  onReplacementChange,
  onToggleCaseSensitive,
  onToggleReplace,
  onNext,
  onPrev,
  onReplaceOne,
  onReplaceAll,
  onClose,
}: FindReplaceBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  return (
    <div className="find-bar no-print" role="search" aria-label="Find and Replace">
      <div className="find-row">
        <button
          type="button"
          className={`icon-btn icon-btn-square${showReplace ? ' active' : ''}`}
          title="Toggle Replace (Ctrl+H)"
          onClick={onToggleReplace}
        >
          <Replace size={14} />
        </button>
        <input
          ref={inputRef}
          type="text"
          className="find-input"
          placeholder="Find..."
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (e.shiftKey) onPrev();
              else onNext();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
            }
          }}
        />
        <span className="find-count">
          {query ? (matchCount > 0 ? `${activeMatchIndex + 1}/${matchCount}` : '0/0') : ''}
        </span>
        <button
          type="button"
          className={`icon-btn icon-btn-square${caseSensitive ? ' active' : ''}`}
          title="Match case"
          aria-pressed={caseSensitive}
          onClick={onToggleCaseSensitive}
        >
          <CaseSensitive size={15} />
        </button>
        <button
          type="button"
          className="icon-btn icon-btn-square"
          title="Previous match (Shift+Enter)"
          disabled={matchCount === 0}
          onClick={onPrev}
        >
          <ChevronUp size={15} />
        </button>
        <button
          type="button"
          className="icon-btn icon-btn-square"
          title="Next match (Enter)"
          disabled={matchCount === 0}
          onClick={onNext}
        >
          <ChevronDown size={15} />
        </button>
        <button
          type="button"
          className="icon-btn icon-btn-square"
          title="Close (Esc)"
          onClick={onClose}
        >
          <X size={15} />
        </button>
      </div>

      {showReplace && (
        <div className="find-row">
          <div style={{ width: 30, flexShrink: 0 }} />
          <input
            type="text"
            className="find-input"
            placeholder="Replace with..."
            value={replacement}
            onChange={(e) => onReplacementChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onReplaceOne();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
          />
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: '4px 8px', fontSize: 12 }}
            disabled={matchCount === 0}
            onClick={onReplaceOne}
          >
            Replace
          </button>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: '4px 8px', fontSize: 12 }}
            disabled={matchCount === 0}
            onClick={onReplaceAll}
          >
            All
          </button>
        </div>
      )}
    </div>
  );
}
