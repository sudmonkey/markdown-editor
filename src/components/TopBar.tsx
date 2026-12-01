import {
  Code,
  FilePlus,
  FolderOpen,
  Monitor,
  Moon,
  PanelLeft,
  Plus,
  Printer,
  Save,
  Search,
  Sun,
  Table2,
  Workflow,
  FileText,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { TableGridPicker } from '../editor/components/TableGridPicker';

export type ThemePreference = 'system' | 'light' | 'dark';

interface TopBarProps {
  fileName: string;
  isDirty: boolean;
  sidebarOpen: boolean;
  sourceMode: boolean;
  themePreference: ThemePreference;
  onToggleSidebar: () => void;
  onNewFile: () => void;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onPrint: () => void;
  onInsertTable: (rows: number, cols: number) => void;
  onInsertMermaid: () => void;
  onToggleSourceMode: () => void;
  onOpenFind: () => void;
  onCycleTheme: () => void;
}

export function TopBar({
  fileName,
  isDirty,
  sidebarOpen,
  sourceMode,
  themePreference,
  onToggleSidebar,
  onNewFile,
  onOpenFile,
  onOpenFolder,
  onSave,
  onSaveAs,
  onPrint,
  onInsertTable,
  onInsertMermaid,
  onToggleSourceMode,
  onOpenFind,
  onCycleTheme,
}: TopBarProps) {
  const [openMenu, setOpenMenu] = useState<'file' | 'insert' | 'table' | null>(null);
  const menuHostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuHostRef.current && !menuHostRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openMenu]);

  const ThemeIcon =
    themePreference === 'dark' ? Moon : themePreference === 'light' ? Sun : Monitor;
  const themeLabel =
    themePreference === 'dark'
      ? 'Theme: Dark (click to switch)'
      : themePreference === 'light'
        ? 'Theme: Light (click to switch)'
        : 'Theme: System (click to switch)';

  return (
    <header className="topbar no-print" ref={menuHostRef}>
      <div className="topbar-group">
        <button
          type="button"
          className={`icon-btn icon-btn-square${sidebarOpen ? ' active' : ''}`}
          title="Toggle Sidebar (Ctrl+Shift+L)"
          aria-label="Toggle Sidebar"
          onClick={onToggleSidebar}
        >
          <PanelLeft size={16} />
        </button>

        {/* File Menu */}
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className={`icon-btn${openMenu === 'file' ? ' active' : ''}`}
            onClick={() => setOpenMenu((m) => (m === 'file' ? null : 'file'))}
          >
            File
          </button>
          {openMenu === 'file' && (
            <div className="popover-menu" role="menu">
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  setOpenMenu(null);
                  onNewFile();
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <FilePlus size={14} /> New Document
                </span>
              </button>
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  setOpenMenu(null);
                  onOpenFile();
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <FileText size={14} /> Open File…
                </span>
                <span className="menu-shortcut">Ctrl+O</span>
              </button>
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  setOpenMenu(null);
                  onOpenFolder();
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <FolderOpen size={14} /> Open Folder…
                </span>
              </button>
              <div style={{ height: 1, background: 'var(--border-subtle)', margin: '4px 0' }} />
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  setOpenMenu(null);
                  onSave();
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Save size={14} /> Save
                </span>
                <span className="menu-shortcut">Ctrl+S</span>
              </button>
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  setOpenMenu(null);
                  onSaveAs();
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Save size={14} /> Save As…
                </span>
                <span className="menu-shortcut">Ctrl+Shift+S</span>
              </button>
              <div style={{ height: 1, background: 'var(--border-subtle)', margin: '4px 0' }} />
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  setOpenMenu(null);
                  onPrint();
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Printer size={14} /> Print / Save as PDF
                </span>
                <span className="menu-shortcut">Ctrl+P</span>
              </button>
            </div>
          )}
        </div>

        {/* Insert Menu (Table Grid Picker + Mermaid) */}
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className={`icon-btn${openMenu === 'insert' || openMenu === 'table' ? ' active' : ''}`}
            onClick={() => setOpenMenu((m) => (m === 'insert' || m === 'table' ? null : 'insert'))}
          >
            <Plus size={14} /> Insert
          </button>
          {openMenu === 'insert' && (
            <div className="popover-menu" role="menu">
              <button
                type="button"
                className="menu-item"
                onClick={() => setOpenMenu('table')}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Table2 size={14} /> Table…
                </span>
                <span className="menu-shortcut">/table</span>
              </button>
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  setOpenMenu(null);
                  onInsertMermaid();
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Workflow size={14} /> Mermaid Diagram
                </span>
                <span className="menu-shortcut">/mermaid</span>
              </button>
            </div>
          )}
          {openMenu === 'table' && (
            <div className="popover-menu" style={{ padding: 0 }}>
              <TableGridPicker
                onSelect={(rows, cols) => onInsertTable(rows, cols)}
                onClose={() => setOpenMenu(null)}
              />
            </div>
          )}
        </div>

        <div className="topbar-divider" />

        <div className="topbar-title-wrap" title={fileName}>
          <span className="topbar-filename">{fileName}</span>
          {isDirty && <span className="dirty-dot" title="Unsaved changes" aria-label="Unsaved changes" />}
        </div>
      </div>

      <div className="topbar-group">
        <button
          type="button"
          className="icon-btn icon-btn-square"
          title="Save (Ctrl+S)"
          aria-label="Save"
          onClick={onSave}
        >
          <Save size={15} />
        </button>
        <button
          type="button"
          className="icon-btn icon-btn-square"
          title="Find & Replace (Ctrl+F)"
          aria-label="Find and Replace"
          onClick={onOpenFind}
        >
          <Search size={15} />
        </button>
        <button
          type="button"
          className={`icon-btn${sourceMode ? ' active' : ''}`}
          title="Toggle Raw Markdown Source (Ctrl+/)"
          aria-label="Toggle Source Mode"
          aria-pressed={sourceMode}
          onClick={onToggleSourceMode}
        >
          <Code size={15} />
          <span>{sourceMode ? 'Source' : 'WYSIWYG'}</span>
        </button>
        <button
          type="button"
          className="icon-btn icon-btn-square"
          title={themeLabel}
          aria-label={themeLabel}
          onClick={onCycleTheme}
        >
          <ThemeIcon size={15} />
        </button>
      </div>
    </header>
  );
}
