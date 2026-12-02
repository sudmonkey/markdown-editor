import { useCallback, useEffect, useRef, useState } from 'react';
import { Banners } from './components/Banners';
import { PermissionDialog } from './components/PermissionDialog';
import { Sidebar, type SidebarTab } from './components/Sidebar';
import { TopBar, type ThemePreference } from './components/TopBar';
import { UnsavedDialog } from './components/UnsavedDialog';
import {
  MarkdownEditor,
  type MarkdownEditorHandle,
  type OutlineHeading,
} from './editor/MarkdownEditor';
import {
  createMarkdownFile,
  openLocalFile,
  openLocalFolder,
  queryReadPermission,
  queryReadWritePermission,
  readFileHandleText,
  renameMarkdownFile,
  requestReadWritePermission,
  saveAsLocalFile,
  scanMarkdownFolder,
  writeFileHandleText,
} from './fs/fileSystem';
import { subscribeLaunchQueue } from './fs/launchQueue';
import {
  clearDraft,
  clearLastFolder,
  getDraft,
  getLastFolder,
  getRecentFiles,
  removeRecentFile,
  saveDraft,
  saveLastFolder,
  saveRecentFile,
} from './fs/storage';
import type {
  DraftRecord,
  FileTreeEntry,
  FsDirectoryHandle,
  FsFileHandle,
  RecentFileRecord,
} from './fs/types';

const THEME_STORAGE_KEY = 'md-editor-theme';

function readStoredTheme(): ThemePreference {
  try {
    const val = localStorage.getItem(THEME_STORAGE_KEY);
    if (val === 'light' || val === 'dark' || val === 'system') return val;
  } catch {
    // ignore
  }
  return 'system';
}

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function App() {
  const editorRef = useRef<MarkdownEditorHandle>(null);

  // Theme
  const [themePref, setThemePref] = useState<ThemePreference>(readStoredTheme);
  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(getSystemTheme);
  const resolvedTheme: 'light' | 'dark' = themePref === 'system' ? systemTheme : themePref;

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const cycleTheme = useCallback(() => {
    setThemePref((prev) => {
      const next: ThemePreference =
        prev === 'system' ? 'light' : prev === 'light' ? 'dark' : 'system';
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Document state
  const [fileName, setFileName] = useState('Untitled.md');
  const [fileHandle, setFileHandle] = useState<FsFileHandle | null>(null);
  const [activeFilePath, setActiveFilePath] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [sourceMode, setSourceMode] = useState(false);
  const [headings, setHeadings] = useState<OutlineHeading[]>([]);

  // Sidebar & Workspace state
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('files');
  const [folderHandle, setFolderHandle] = useState<FsDirectoryHandle | null>(null);
  const [pendingFolder, setPendingFolder] = useState<{
    name: string;
    handle: FsDirectoryHandle;
  } | null>(null);
  const [fileTree, setFileTree] = useState<FileTreeEntry[]>([]);
  const [recentFiles, setRecentFiles] = useState<RecentFileRecord[]>([]);

  // Banners, Find/Replace, Modals, Toast
  const [recoveryDraft, setRecoveryDraft] = useState<DraftRecord | null>(null);
  const [showLocalImageHint, setShowLocalImageHint] = useState(false);
  const [localImageHintDismissed, setLocalImageHintDismissed] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [findShowReplace, setFindShowReplace] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const [pendingFilePermission, setPendingFilePermission] = useState<{
    handle: FsFileHandle;
    relPath: string | null;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const draftTimerRef = useRef<number | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Update browser window title
  useEffect(() => {
    document.title = `${isDirty ? '• ' : ''}${fileName} — Simple Markdown Editor`;
  }, [fileName, isDirty]);

  // Warn before closing tab/window with unsaved edits
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const loadDocumentIntoEditor = useCallback(
    (content: string, name: string, handle: FsFileHandle | null, relPath: string | null) => {
      editorRef.current?.loadMarkdown(content);
      setFileName(name);
      setFileHandle(handle);
      setActiveFilePath(relPath);
      setIsDirty(false);
      setShowLocalImageHint(false);
      setLocalImageHintDismissed(false);
      setRecoveryDraft(null);
      void clearDraft();
    },
    [],
  );

  const readAndLoadHandle = useCallback(
    async (handle: FsFileHandle, relPath: string | null) => {
      const text = await readFileHandleText(handle);
      loadDocumentIntoEditor(text, handle.name, handle, relPath);
      const updatedRecent = await saveRecentFile(handle);
      setRecentFiles(updatedRecent);
    },
    [loadDocumentIntoEditor],
  );

  const openHandleDirectly = useCallback(
    async (
      handle: FsFileHandle,
      relPath: string | null = null,
      options?: { allowPrompt?: boolean },
    ) => {
      const allowPrompt = options?.allowPrompt ?? true;
      try {
        const rwPerm = await queryReadWritePermission(handle);
        if (rwPerm === 'granted') {
          await readAndLoadHandle(handle, relPath);
          return;
        }

        if (allowPrompt) {
          const reqPerm = await requestReadWritePermission(handle);
          if (reqPerm === 'granted') {
            await readAndLoadHandle(handle, relPath);
            return;
          }

          const readPerm = await queryReadPermission(handle);
          if (readPerm === 'granted') {
            try {
              await readAndLoadHandle(handle, relPath);
              return;
            } catch (readErr) {
              if ((readErr as DOMException)?.name !== 'NotAllowedError') {
                throw readErr;
              }
            }
          }

          if (reqPerm === 'requires-gesture') {
            setPendingFilePermission({ handle, relPath });
            return;
          }

          notify(`Permission denied for ${handle.name}`);
          return;
        }

        // Launched without user activation (e.g. ChromeOS Files app via launchQueue).
        // Calling requestPermission() directly here would throw SecurityError.
        const readPerm = await queryReadPermission(handle);
        if (readPerm === 'granted') {
          try {
            await readAndLoadHandle(handle, relPath);
            return;
          } catch (readErr) {
            if ((readErr as DOMException)?.name !== 'NotAllowedError') {
              throw readErr;
            }
          }
        }

        if (readPerm === 'denied' && rwPerm === 'denied') {
          notify(`Permission denied for ${handle.name}`);
          return;
        }

        setPendingFilePermission({ handle, relPath });
      } catch (err) {
        if ((err as DOMException)?.name === 'NotAllowedError') {
          if (!allowPrompt) {
            setPendingFilePermission({ handle, relPath });
            return;
          }
          notify(`Permission denied for ${handle.name}`);
          return;
        }
        notify(`Could not open ${handle.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
    [readAndLoadHandle, notify],
  );

  const handleGrantPendingFilePermission = useCallback(async () => {
    if (!pendingFilePermission) return;
    const { handle, relPath } = pendingFilePermission;
    setPendingFilePermission(null);

    try {
      const perm = await requestReadWritePermission(handle);
      if (perm !== 'granted') {
        const readPerm = await queryReadPermission(handle);
        if (readPerm !== 'granted') {
          notify(`Permission denied for ${handle.name}`);
          return;
        }
      }
      await readAndLoadHandle(handle, relPath);
    } catch (err) {
      if ((err as DOMException)?.name === 'NotAllowedError') {
        notify(`Permission denied for ${handle.name}`);
        return;
      }
      notify(`Could not open ${handle.name}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [pendingFilePermission, readAndLoadHandle, notify]);

  // Initial hydration: launchQueue, recent files, last folder, crash-recovery draft
  useEffect(() => {
    let launchedFromFilesApp = false;

    subscribeLaunchQueue((handle) => {
      launchedFromFilesApp = true;
      void openHandleDirectly(handle, null, { allowPrompt: false });
    });

    void (async () => {
      const [recents, lastFolder, draft] = await Promise.all([
        getRecentFiles(),
        getLastFolder(),
        getDraft(),
      ]);

      setRecentFiles(recents);

      if (lastFolder) {
        const perm = await queryReadWritePermission(lastFolder.handle);
        if (perm === 'granted') {
          try {
            const entries = await scanMarkdownFolder(lastFolder.handle);
            setFolderHandle(lastFolder.handle);
            setFileTree(entries);
          } catch {
            setPendingFolder({ name: lastFolder.name, handle: lastFolder.handle });
          }
        } else {
          setPendingFolder({ name: lastFolder.name, handle: lastFolder.handle });
        }
      }

      if (!launchedFromFilesApp && draft && draft.isDirty && draft.content.trim().length > 0) {
        setRecoveryDraft(draft);
      }
    })();
  }, [openHandleDirectly]);

  // Debounced draft persistence for crash recovery
  const handleDirtyChange = useCallback(
    (markdown: string) => {
      setIsDirty(true);
      if (draftTimerRef.current) window.clearTimeout(draftTimerRef.current);
      draftTimerRef.current = window.setTimeout(() => {
        void saveDraft({
          fileName,
          filePath: activeFilePath,
          content: markdown,
          isDirty: true,
        });
      }, 600);
    },
    [fileName, activeFilePath],
  );

  // Save & Save As
  const handleSaveAs = useCallback(async (): Promise<boolean> => {
    try {
      const content = editorRef.current?.getMarkdown() ?? '';
      const result = await saveAsLocalFile(fileName, content);
      if (!result) return false;
      setFileName(result.name);
      if (result.handle) {
        setFileHandle(result.handle);
        const updated = await saveRecentFile(result.handle);
        setRecentFiles(updated);
      }
      setIsDirty(false);
      void clearDraft();
      notify(`Saved ${result.name}`);
      return true;
    } catch (err) {
      notify(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  }, [fileName, notify]);

  const handleSave = useCallback(async (): Promise<boolean> => {
    if (!fileHandle) {
      return handleSaveAs();
    }
    try {
      const content = editorRef.current?.getMarkdown() ?? '';
      await writeFileHandleText(fileHandle, content);
      setIsDirty(false);
      void clearDraft();
      notify(`Saved ${fileName}`);
      return true;
    } catch (err) {
      notify(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  }, [fileHandle, fileName, handleSaveAs, notify]);

  const runWithUnsavedGuard = useCallback(
    (action: () => void) => {
      if (!isDirty) {
        action();
      } else {
        setPendingAction(() => action);
      }
    },
    [isDirty],
  );

  const handleNewFile = useCallback(() => {
    runWithUnsavedGuard(() => {
      loadDocumentIntoEditor('', 'Untitled.md', null, null);
      editorRef.current?.focus();
    });
  }, [runWithUnsavedGuard, loadDocumentIntoEditor]);

  const handleOpenFile = useCallback(() => {
    runWithUnsavedGuard(() => {
      void (async () => {
        try {
          const opened = await openLocalFile();
          if (!opened) return;
          loadDocumentIntoEditor(opened.content, opened.name, opened.handle, null);
          if (opened.handle) {
            const updated = await saveRecentFile(opened.handle);
            setRecentFiles(updated);
          }
        } catch (err) {
          notify(`Open failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      })();
    });
  }, [runWithUnsavedGuard, loadDocumentIntoEditor, notify]);

  const handleOpenFolder = useCallback(async () => {
    try {
      const dir = await openLocalFolder();
      if (!dir) return;
      const entries = await scanMarkdownFolder(dir);
      setFolderHandle(dir);
      setPendingFolder(null);
      setFileTree(entries);
      setSidebarOpen(true);
      setSidebarTab('files');
      setShowLocalImageHint(false);
      await saveLastFolder(dir);
      notify(`Opened folder "${dir.name}"`);
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err));
    }
  }, [notify]);

  const handleReconnectFolder = useCallback(async () => {
    if (!pendingFolder) return;
    const perm = await requestReadWritePermission(pendingFolder.handle);
    if (perm !== 'granted') {
      notify('Folder permission was not granted.');
      return;
    }
    try {
      const entries = await scanMarkdownFolder(pendingFolder.handle);
      setFolderHandle(pendingFolder.handle);
      setPendingFolder(null);
      setFileTree(entries);
      setShowLocalImageHint(false);
      notify(`Reconnected "${pendingFolder.name}"`);
    } catch (err) {
      notify(`Failed to read folder: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [pendingFolder, notify]);

  const handleCloseFolder = useCallback(async () => {
    setFolderHandle(null);
    setPendingFolder(null);
    setFileTree([]);
    setActiveFilePath(null);
    await clearLastFolder();
  }, []);

  const handleRefreshFolder = useCallback(async () => {
    if (!folderHandle) return;
    try {
      const entries = await scanMarkdownFolder(folderHandle);
      setFileTree(entries);
    } catch (err) {
      notify(`Refresh failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [folderHandle, notify]);

  const handleSelectTreeFile = useCallback(
    (entry: FileTreeEntry) => {
      if (entry.kind !== 'file') return;
      runWithUnsavedGuard(() => {
        void openHandleDirectly(entry.handle as FsFileHandle, entry.path);
      });
    },
    [runWithUnsavedGuard, openHandleDirectly],
  );

  const handleCreateTreeFile = useCallback(
    async (parentDir: FsDirectoryHandle, parentPath: string, name: string) => {
      try {
        const created = await createMarkdownFile(parentDir, name);
        const relPath = parentPath ? `${parentPath}/${created.name}` : created.name;
        await handleRefreshFolder();
        runWithUnsavedGuard(() => {
          loadDocumentIntoEditor('', created.name, created.handle, relPath);
          editorRef.current?.focus();
        });
        notify(`Created ${created.name}`);
      } catch (err) {
        notify(err instanceof Error ? err.message : String(err));
      }
    },
    [handleRefreshFolder, runWithUnsavedGuard, loadDocumentIntoEditor, notify],
  );

  const handleRenameTreeFile = useCallback(
    async (entry: FileTreeEntry, newName: string) => {
      if (entry.kind !== 'file') return;
      try {
        const renamed = await renameMarkdownFile(
          entry.parentHandle,
          entry.handle as FsFileHandle,
          entry.name,
          newName,
        );
        const parentPrefix = entry.path.includes('/')
          ? entry.path.slice(0, entry.path.lastIndexOf('/'))
          : '';
        const newPath = parentPrefix ? `${parentPrefix}/${renamed.name}` : renamed.name;

        if (activeFilePath === entry.path) {
          setFileName(renamed.name);
          setFileHandle(renamed.handle);
          setActiveFilePath(newPath);
        }
        await handleRefreshFolder();
        notify(`Renamed to ${renamed.name}`);
      } catch (err) {
        notify(err instanceof Error ? err.message : String(err));
      }
    },
    [activeFilePath, handleRefreshFolder, notify],
  );

  const handleOpenRecentFile = useCallback(
    (record: RecentFileRecord) => {
      runWithUnsavedGuard(() => {
        void (async () => {
          try {
            await openHandleDirectly(record.handle, null);
          } catch {
            const updated = await removeRecentFile(record.id);
            setRecentFiles(updated);
          }
        })();
      });
    },
    [runWithUnsavedGuard, openHandleDirectly],
  );

  const handleUnresolvedLocalImage = useCallback(() => {
    if (!folderHandle && !localImageHintDismissed) {
      setShowLocalImageHint(true);
    }
  }, [folderHandle, localImageHintDismissed]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        if (e.shiftKey) void handleSaveAs();
        else void handleSave();
      } else if (key === 'o') {
        e.preventDefault();
        handleOpenFile();
      } else if (e.key === '/') {
        e.preventDefault();
        setSourceMode((m) => !m);
      } else if (key === 'f') {
        e.preventDefault();
        setFindOpen(true);
        setFindShowReplace(false);
      } else if (key === 'h') {
        e.preventDefault();
        setFindOpen(true);
        setFindShowReplace(true);
      } else if (e.shiftKey && key === 'l') {
        e.preventDefault();
        setSidebarOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave, handleSaveAs, handleOpenFile]);

  const activeFolderName = folderHandle?.name ?? pendingFolder?.name ?? null;

  return (
    <div className="app-shell">
      <TopBar
        fileName={fileName}
        isDirty={isDirty}
        sidebarOpen={sidebarOpen}
        sourceMode={sourceMode}
        themePreference={themePref}
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        onNewFile={handleNewFile}
        onOpenFile={handleOpenFile}
        onOpenFolder={() => void handleOpenFolder()}
        onSave={() => void handleSave()}
        onSaveAs={() => void handleSaveAs()}
        onPrint={() => window.print()}
        onInsertTable={(rows, cols) => editorRef.current?.insertTable(rows, cols)}
        onInsertMermaid={() => editorRef.current?.insertMermaid()}
        onToggleSourceMode={() => setSourceMode((m) => !m)}
        onOpenFind={() => {
          setFindOpen(true);
          setFindShowReplace(false);
        }}
        onCycleTheme={cycleTheme}
      />

      <Banners
        recoveryDraft={recoveryDraft}
        onRecoverDraft={() => {
          if (!recoveryDraft) return;
          editorRef.current?.loadMarkdown(recoveryDraft.content);
          setFileName(recoveryDraft.fileName);
          setActiveFilePath(recoveryDraft.filePath);
          setIsDirty(true);
          setRecoveryDraft(null);
          notify('Restored unsaved draft');
        }}
        onDismissDraft={() => {
          setRecoveryDraft(null);
          void clearDraft();
        }}
        showLocalImageHint={showLocalImageHint && !folderHandle}
        onOpenFolderForImages={() => void handleOpenFolder()}
        onDismissLocalImageHint={() => {
          setShowLocalImageHint(false);
          setLocalImageHintDismissed(true);
        }}
      />

      <div className="workspace-body">
        {sidebarOpen && (
          <Sidebar
            tab={sidebarTab}
            onTabChange={setSidebarTab}
            folderHandle={folderHandle}
            folderName={activeFolderName}
            folderNeedsReconnect={!folderHandle && Boolean(pendingFolder)}
            fileTree={fileTree}
            activeFilePath={activeFilePath}
            recentFiles={recentFiles}
            headings={headings}
            onOpenFolder={() => void handleOpenFolder()}
            onReconnectFolder={() => void handleReconnectFolder()}
            onCloseFolder={() => void handleCloseFolder()}
            onRefreshFolder={() => void handleRefreshFolder()}
            onSelectTreeFile={handleSelectTreeFile}
            onCreateFile={handleCreateTreeFile}
            onRenameFile={handleRenameTreeFile}
            onOpenRecentFile={handleOpenRecentFile}
            onSelectHeading={(idx) => editorRef.current?.scrollToHeading(idx)}
          />
        )}

        <main className="editor-main">
          <MarkdownEditor
            ref={editorRef}
            initialMarkdown=""
            sourceMode={sourceMode}
            resolvedTheme={resolvedTheme}
            folderHandle={folderHandle}
            activeFilePath={activeFilePath}
            findOpen={findOpen}
            findShowReplace={findShowReplace}
            onCloseFind={() => setFindOpen(false)}
            onToggleFindReplace={() => setFindShowReplace((v) => !v)}
            onDirtyChange={handleDirtyChange}
            onOutlineChange={setHeadings}
            onUnresolvedLocalImage={handleUnresolvedLocalImage}
            onNotify={notify}
          />
        </main>
      </div>

      {pendingAction && (
        <UnsavedDialog
          fileName={fileName}
          onCancel={() => setPendingAction(null)}
          onDiscardAndContinue={() => {
            const action = pendingAction;
            setPendingAction(null);
            setIsDirty(false);
            void clearDraft();
            action();
          }}
          onSaveAndContinue={() => {
            const action = pendingAction;
            setPendingAction(null);
            void handleSave().then((saved) => {
              if (saved) action();
            });
          }}
        />
      )}

      {pendingFilePermission && (
        <PermissionDialog
          fileName={pendingFilePermission.handle.name}
          onCancel={() => setPendingFilePermission(null)}
          onGrantPermission={() => void handleGrantPendingFilePermission()}
        />
      )}

      {toast && (
        <div className="toast no-print" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
