import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import type { SlashCommandItem } from '../extensions/slashCommand';

export interface SlashMenuPopupRef {
  onKeyDown: (event: KeyboardEvent) => boolean;
}

interface SlashMenuPopupProps {
  items: SlashCommandItem[];
  command: (item: SlashCommandItem) => void;
}

export const SlashMenuPopup = forwardRef<SlashMenuPopupRef, SlashMenuPopupProps>(
  ({ items, command }, ref) => {
    const [selectedIndex, setSelectedIndex] = useState(0);

    useEffect(() => {
      setSelectedIndex(0);
    }, [items]);

    useImperativeHandle(ref, () => ({
      onKeyDown(event: KeyboardEvent) {
        if (items.length === 0) return false;
        if (event.key === 'ArrowUp') {
          setSelectedIndex((prev) => (prev - 1 + items.length) % items.length);
          return true;
        }
        if (event.key === 'ArrowDown') {
          setSelectedIndex((prev) => (prev + 1) % items.length);
          return true;
        }
        if (event.key === 'Enter') {
          const item = items[selectedIndex];
          if (item) {
            command(item);
            return true;
          }
        }
        return false;
      },
    }));

    if (items.length === 0) {
      return (
        <div className="slash-popup">
          <div style={{ padding: '6px 10px', fontSize: 12.5, color: 'var(--text-muted)' }}>
            No matching commands
          </div>
        </div>
      );
    }

    return (
      <div className="slash-popup" role="listbox" aria-label="Insert block menu">
        {items.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={idx === selectedIndex}
            className={`menu-item${idx === selectedIndex ? ' selected' : ''}`}
            onMouseEnter={() => setSelectedIndex(idx)}
            onClick={() => command(item)}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span>{item.title}</span>
              <span className="slash-item-desc">{item.description}</span>
            </div>
          </button>
        ))}
      </div>
    );
  },
);

SlashMenuPopup.displayName = 'SlashMenuPopup';
