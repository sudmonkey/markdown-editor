import { FolderTree, ListTree } from 'lucide-react';
import type { OutlineHeading } from '../editor/MarkdownEditor';
import type { FileTreeEntry, FsDirectoryHandle, RecentFileRecord } from '../fs/types';
import { FileTree } from './FileTree';
import { OutlinePanel } from './OutlinePanel';

export type SidebarTab = 'files' | 'outline';

interface SidebarProps {
  tab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  folderHandle: FsDirectoryHandle | null;
  folderName: string | null;
  folderNeedsReconnect: boolean;
  fileTree: FileTreeEntry[];
  activeFilePath: string | null;
  recentFiles: RecentFileRecord[];
  headings: OutlineHeading[];
  onOpenFolder: () => void;
  onReconnectFolder: () => void;
  onCloseFolder: () => void;
  onRefreshFolder: () => void;
  onSelectTreeFile: (entry: FileTreeEntry) => void;
  onCreateFile: (parentDir: FsDirectoryHandle, parentPath: string, name: string) => Promise<void>;
  onRenameFile: (entry: FileTreeEntry, newName: string) => Promise<void>;
  onOpenRecentFile: (record: RecentFileRecord) => void;
  onSelectHeading: (headingIndex: number) => void;
}

export function Sidebar({
  tab,
  onTabChange,
  folderHandle,
  folderName,
  folderNeedsReconnect,
  fileTree,
  activeFilePath,
  recentFiles,
  headings,
  onOpenFolder,
  onReconnectFolder,
  onCloseFolder,
  onRefreshFolder,
  onSelectTreeFile,
  onCreateFile,
  onRenameFile,
  onOpenRecentFile,
  onSelectHeading,
}: SidebarProps) {
  return (
    <aside className="sidebar no-print" aria-label="Workspace sidebar">
      <div className="sidebar-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'files'}
          className={`sidebar-tab${tab === 'files' ? ' active' : ''}`}
          onClick={() => onTabChange('files')}
        >
          <FolderTree size={14} /> Files
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'outline'}
          className={`sidebar-tab${tab === 'outline' ? ' active' : ''}`}
          onClick={() => onTabChange('outline')}
        >
          <ListTree size={14} /> Outline
        </button>
      </div>

      <div className="sidebar-content">
        {tab === 'files' ? (
          <FileTree
            folderHandle={folderHandle}
            folderName={folderName}
            folderNeedsReconnect={folderNeedsReconnect}
            entries={fileTree}
            activeFilePath={activeFilePath}
            recentFiles={recentFiles}
            onOpenFolder={onOpenFolder}
            onReconnectFolder={onReconnectFolder}
            onCloseFolder={onCloseFolder}
            onRefreshFolder={onRefreshFolder}
            onSelectFile={onSelectTreeFile}
            onCreateFile={onCreateFile}
            onRenameFile={onRenameFile}
            onOpenRecentFile={onOpenRecentFile}
          />
        ) : (
          <OutlinePanel headings={headings} onSelectHeading={onSelectHeading} />
        )}
      </div>
    </aside>
  );
}
