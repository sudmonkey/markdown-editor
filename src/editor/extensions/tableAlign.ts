import { Extension } from '@tiptap/core';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import { CellSelection, TableMap } from '@tiptap/pm/tables';

export type TableColumnAlign = 'left' | 'center' | 'right' | null;

const textAlignAttribute = {
  textAlign: {
    default: null as TableColumnAlign,
    parseHTML: (element: HTMLElement) => {
      const align = element.style.textAlign || element.getAttribute('align');
      if (align === 'left' || align === 'center' || align === 'right') {
        return align;
      }
      return null;
    },
    renderHTML: (attributes: Record<string, unknown>) => {
      const align = attributes.textAlign as TableColumnAlign;
      if (!align) return {};
      return { style: `text-align: ${align}` };
    },
  },
};

export const AlignedTableHeader = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...textAlignAttribute,
    };
  },
});

export const AlignedTableCell = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...textAlignAttribute,
    };
  },
});

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    tableColumnAlignment: {
      setTableColumnAlignment: (align: TableColumnAlign) => ReturnType;
    };
  }
}

export const TableColumnAlignment = Extension.create({
  name: 'tableColumnAlignment',

  addCommands() {
    return {
      setTableColumnAlignment:
        (align: TableColumnAlign) =>
        ({ state, dispatch }) => {
          const { selection, tr } = state;
          const $pos = selection instanceof CellSelection ? selection.$anchorCell : selection.$from;

          // Locate enclosing table and cell
          let tableDepth = -1;
          let cellDepth = -1;
          for (let d = $pos.depth; d > 0; d -= 1) {
            const name = $pos.node(d).type.name;
            if (cellDepth === -1 && (name === 'tableCell' || name === 'tableHeader')) {
              cellDepth = d;
            }
            if (name === 'table') {
              tableDepth = d;
              break;
            }
          }

          if (tableDepth === -1 || cellDepth === -1) {
            return false;
          }

          const tableNode = $pos.node(tableDepth);
          const tableStart = $pos.start(tableDepth);
          const map = TableMap.get(tableNode);
          const cellOffset = $pos.before(cellDepth) - tableStart;
          const rect = map.findCell(cellOffset);
          const colIndex = rect.left;

          for (let row = 0; row < map.height; row += 1) {
            const posInTable = map.map[row * map.width + colIndex];
            const absPos = tableStart + posInTable;
            const cellNode = tr.doc.nodeAt(absPos);
            if (cellNode) {
              tr.setNodeMarkup(absPos, undefined, {
                ...cellNode.attrs,
                textAlign: align,
              });
            }
          }

          if (dispatch) {
            dispatch(tr);
          }
          return true;
        },
    };
  },
});
