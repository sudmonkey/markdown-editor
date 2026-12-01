import { useState } from 'react';

interface TableGridPickerProps {
  onSelect: (rows: number, cols: number) => void;
  onClose: () => void;
}

const MAX_GRID = 8;

export function TableGridPicker({ onSelect, onClose }: TableGridPickerProps) {
  const [hoverRow, setHoverRow] = useState(3);
  const [hoverCol, setHoverCol] = useState(3);
  const [customRows, setCustomRows] = useState(3);
  const [customCols, setCustomCols] = useState(3);

  const commit = (rows: number, cols: number) => {
    const safeRows = Math.max(2, Math.min(30, rows));
    const safeCols = Math.max(1, Math.min(15, cols));
    onSelect(safeRows, safeCols);
    onClose();
  };

  return (
    <div
      className="table-grid-picker"
      onMouseDown={(e) => e.stopPropagation()}
      role="dialog"
      aria-label="Insert table"
    >
      <div className="table-grid-label">
        Insert Table ({hoverRow} × {hoverCol})
      </div>

      <div className="table-grid-cells">
        {Array.from({ length: MAX_GRID * MAX_GRID }, (_, idx) => {
          const r = Math.floor(idx / MAX_GRID) + 1;
          const c = (idx % MAX_GRID) + 1;
          const highlighted = r <= hoverRow && c <= hoverCol;
          return (
            <button
              key={`${r}-${c}`}
              type="button"
              className={`table-grid-cell${highlighted ? ' highlighted' : ''}`}
              aria-label={`Insert ${r} by ${c} table`}
              onMouseEnter={() => {
                setHoverRow(Math.max(2, r));
                setHoverCol(c);
                setCustomRows(Math.max(2, r));
                setCustomCols(c);
              }}
              onClick={() => commit(Math.max(2, r), c)}
            />
          );
        })}
      </div>

      <div className="table-grid-custom">
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span>Rows</span>
          <input
            type="number"
            min={2}
            max={30}
            value={customRows}
            onChange={(e) => setCustomRows(Number(e.target.value) || 2)}
          />
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span>Cols</span>
          <input
            type="number"
            min={1}
            max={15}
            value={customCols}
            onChange={(e) => setCustomCols(Number(e.target.value) || 1)}
          />
        </label>
        <button
          type="button"
          className="btn-primary"
          style={{ marginLeft: 'auto', padding: '4px 8px' }}
          onClick={() => commit(customRows, customCols)}
        >
          Insert
        </button>
      </div>
    </div>
  );
}
