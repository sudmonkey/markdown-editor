import {
  ChevronDown,
  ChevronRight,
  Clock,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  Pencil,
  RefreshCw,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { FileTreeEntry, FsDirectoryHandle, RecentFileRecord } from '../fs/types';

interface FileTreeProps {
  folderHandle: FsDirectoryHandle | null;
  folderName: string | null;
  folderNeedsReconnect: boolean;
  entries: FileTreeEntry[];
  activeFilePath: string | null;
  recentFiles: RecentFileRecord[];
  onOpenFolder: () => void;
  onReconnectFolder: () => void;
  onCloseFolder: () => void;
  onRefreshFolder: () => void;
  onSelectFile: (entry: FileTreeEntry) => void;
  onCreateFile: (parentDir: FsDirectoryHandle, parentPath: string, name: string) => Promise<void>;
  onRenameFile: (entry: FileTreeEntry, newName: string) => Promise<void>;
  onOpenRecentFile: (record: RecentFileRecord) => void;
}

export function FileTree({
  folderHandle,
  folderName,
  folderNeedsReconnect,
  entries,
  activeFilePath,
  recentFiles,
  onOpenFolder,
  onReconnectFolder,
  onCloseFolder,
  onRefreshFolder,
  onSelectFile,
  onCreateFile,
  onRenameFile,
  onOpenRecentFile,
}: FileTreeProps) {
  const [expandedDirs, setExpandedDirs] = useState<Set<string>>(new Set());
  const [creatingIn, setCreatingIn] = useState<{ dir: FsDirectoryHandle; path: string } | null>(
    null,
  );
  const [newFileName, setNewFileName] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const rootDirHandle = folderHandle;

  const toggleDir = (path: string) => {
    setExpandedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const commitCreate = async () => {
    if (!creatingIn) return;
    const name = newFileName.trim();
    const target = creatingIn;
    setCreatingIn(null);
    setNewFileName('');
    if (!name) return;
    await onCreateFile(target.dir, target.path, name);
  };

  const commitRename = async (entry: FileTreeEntry) => {
    const val = renameValue.trim();
    setRenamingPath(null);
    setRenameValue('');
    if (!val || val === entry.name) return;
    await onRenameFile(entry, val);
  };

  const renderNodes = (nodes: FileTreeEntry[], depth = 0) => {
    return nodes.map((entry) => {
      const paddingLeft = 8 + depth * 14;

      if (entry.kind === 'directory') {
        const isOpen = expandedDirs.has(entry.path);
        const dirHandle = entry.handle as FsDirectoryHandle;
        return (
          <div key={entry.path}>
            <div className="tree-item" style={{ paddingLeft }} onClick={() => toggleDir(entry.path)}>
              {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              <Folder size={14} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
              <span className="tree-item-label">{entry.name}</span>
              <span className="tree-item-actions" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="icon-btn icon-btn-square"
                  style={{ width: 22, height: 22 }}
                  title={`New .md file in ${entry.name}`}
                  onClick={() => {
                    setExpandedDirs((prev) => new Set(prev).add(entry.path));
                    setCreatingIn({ dir: dirHandle, path: entry.path });
                    setNewFileName('');
                  }}
                >
                  <FilePlus size={12} />
                </button>
              </span>
            </div>

            {isOpen && creatingIn?.path === entry.path && (
              <div className="tree-item" style={{ paddingLeft: paddingLeft + 18 }}>
                <FileText size={13} />
                <input
                  type="text"
                  className="inline-input"
                  placeholder="note.md"
                  autoFocus
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  onBlur={() => void commitCreate()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void commitCreate();
                    else if (e.key === 'Escape') setCreatingIn(null);
                  }}
                />
              </div>
            )}

            {isOpen && entry.children && renderNodes(entry.children, depth + 1)}
          </div>
        );
      }

      const isRenaming = renamingPath === entry.path;
      const isActive = activeFilePath === entry.path;

      return (
        <div
          key={entry.path}
          className={`tree-item${isActive ? ' active' : ''}`}
          style={{ paddingLeft: paddingLeft + 14 }}
          onClick={() => {
            if (!isRenaming) onSelectFile(entry);
          }}
        >
          <FileText size={14} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
          {isRenaming ? (
            <input
              type="text"
              className="inline-input"
              autoFocus
              value={renameValue}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setRenameValue(e.target.value)}
              onBlur={() => void commitRename(entry)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void commitRename(entry);
                else if (e.key === 'Escape') setRenamingPath(null);
              }}
            />
          ) : (
            <>
              <span className="tree-item-label" title={entry.path}>
                {entry.name}
              </span>
              <span className="tree-item-actions" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="icon-btn icon-btn-square"
                  style={{ width: 22, height: 22 }}
                  title="Rename file"
                  onClick={() => {
                    setRenamingPath(entry.path);
                    setRenameValue(entry.name);
                  }}
                >
                  <Pencil size={12} />
                </button>
              </span>
            </>
          )}
        </div>
      );
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {folderName ? (
        <div>
          <div className="sidebar-section-header">
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {folderName}
            </span>
            <div style={{ display: 'inline-flex', gap: 2 }}>
              {!folderNeedsReconnect && rootDirHandle && (
                <button
                  type="button"
                  className="icon-btn icon-btn-square"
                  style={{ width: 22, height: 22 }}
                  title="New Markdown file in root"
                  onClick={() => {
                    setCreatingIn({ dir: rootDirHandle, path: '' });
                    setNewFileName('');
                  }}
                >
                  <FilePlus size={13} />
                </button>
              )}
              {!folderNeedsReconnect && (
                <button
                  type="button"
                  className="icon-btn icon-btn-square"
                  style={{ width: 22, height: 22 }}
                  title="Refresh folder"
                  onClick={onRefreshFolder}
                >
                  <RefreshCw size={12} />
                </button>
              )}
              <button
                type="button"
                className="icon-btn icon-btn-square"
                style={{ width: 22, height: 22 }}
                title="Close folder"
                onClick={onCloseFolder}
              >
                <X size={13} />
              </button>
            </div>
          </div>

          {folderNeedsReconnect ? (
            <div style={{ padding: '8px 6px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
              <p style={{ margin: '0 0 8px' }}>
                Click below to restore read/write permission for <strong>{folderName}</strong>.
              </p>
              <button type="button" className="btn-primary" onClick={onReconnectFolder}>
                Reconnect Folder
              </button>
            </div>
          ) : (
            <div>
              {creatingIn?.path === '' && (
                <div className="tree-item" style={{ paddingLeft: 22 }}>
                  <FileText size={13} />
                  <input
                    type="text"
                    className="inline-input"
                    placeholder="note.md"
                    autoFocus
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    onBlur={() => void commitCreate()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void commitCreate();
                      else if (e.key === 'Escape') setCreatingIn(null);
                    }}
                  />
                </div>
              )}

              {entries.length === 0 ? (
                <div style={{ padding: '8px 10px', fontSize: 12.5, color: 'var(--text-muted)' }}>
                  No Markdown files in this folder yet.
                </div>
              ) : (
                renderNodes(entries)
              )}
            </div>
          )}
        </div>
      ) : (
        <div style={{ padding: '6px 4px' }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            onClick={onOpenFolder}
          >
            <FolderOpen size={14} /> Open Local Folder
          </button>
        </div>
      )}

      {recentFiles.length > 0 && (
        <div>
          <div className="sidebar-section-header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Clock size={11} /> Recent Files
            </span>
          </div>
          {recentFiles.map((rec) => (
            <button
              key={rec.id}
              type="button"
              className="tree-item"
              onClick={() => onOpenRecentFile(rec)}
              title={rec.name}
            >
              <FileText size={13} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              <span className="tree-item-label">{rec.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
