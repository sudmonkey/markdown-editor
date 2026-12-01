import type { DraftRecord, FsDirectoryHandle, FsFileHandle, RecentFileRecord, WorkspaceFolderRecord } from './types';

const DB_NAME = 'simple-markdown-editor-db';
const DB_VERSION = 1;
const STORE_RECENT = 'recentFiles';
const STORE_WORKSPACE = 'workspace';
const STORE_DRAFTS = 'drafts';
const MAX_RECENT_FILES = 10;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_RECENT)) {
          db.createObjectStore(STORE_RECENT, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_WORKSPACE)) {
          db.createObjectStore(STORE_WORKSPACE, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
          db.createObjectStore(STORE_DRAFTS, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function runTx<T>(
  db: IDBDatabase,
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const req = fn(store);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getRecentFiles(): Promise<RecentFileRecord[]> {
  const db = await openDb();
  if (!db) return [];
  const all = (await runTx<RecentFileRecord[]>(db, STORE_RECENT, 'readonly', (s) => s.getAll())) ?? [];
  return all.sort((a, b) => b.lastOpened - a.lastOpened);
}

export async function saveRecentFile(handle: FsFileHandle): Promise<RecentFileRecord[]> {
  const db = await openDb();
  if (!db) return [];

  const existing = await getRecentFiles();
  let matchedId: string | null = null;
  for (const item of existing) {
    try {
      if (await item.handle.isSameEntry(handle)) {
        matchedId = item.id;
        break;
      }
    } catch {
      // Ignore stale handles
    }
  }

  const record: RecentFileRecord = {
    id: matchedId ?? `file-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: handle.name,
    handle,
    lastOpened: Date.now(),
  };

  await runTx(db, STORE_RECENT, 'readwrite', (s) => s.put(record));

  const updated = await getRecentFiles();
  if (updated.length > MAX_RECENT_FILES) {
    for (const stale of updated.slice(MAX_RECENT_FILES)) {
      await runTx(db, STORE_RECENT, 'readwrite', (s) => s.delete(stale.id));
    }
    return updated.slice(0, MAX_RECENT_FILES);
  }
  return updated;
}

export async function removeRecentFile(id: string): Promise<RecentFileRecord[]> {
  const db = await openDb();
  if (!db) return [];
  await runTx(db, STORE_RECENT, 'readwrite', (s) => s.delete(id));
  return getRecentFiles();
}

export async function saveLastFolder(handle: FsDirectoryHandle): Promise<void> {
  const db = await openDb();
  if (!db) return;
  const record: WorkspaceFolderRecord = {
    key: 'lastFolder',
    name: handle.name,
    handle,
    savedAt: Date.now(),
  };
  await runTx(db, STORE_WORKSPACE, 'readwrite', (s) => s.put(record));
}

export async function getLastFolder(): Promise<WorkspaceFolderRecord | null> {
  const db = await openDb();
  if (!db) return null;
  return runTx<WorkspaceFolderRecord>(db, STORE_WORKSPACE, 'readonly', (s) => s.get('lastFolder'));
}

export async function clearLastFolder(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await runTx(db, STORE_WORKSPACE, 'readwrite', (s) => s.delete('lastFolder'));
}

export async function saveDraft(draft: Omit<DraftRecord, 'key' | 'savedAt'>): Promise<void> {
  const db = await openDb();
  if (!db) return;
  const record: DraftRecord = {
    key: 'activeDraft',
    ...draft,
    savedAt: Date.now(),
  };
  await runTx(db, STORE_DRAFTS, 'readwrite', (s) => s.put(record));
}

export async function getDraft(): Promise<DraftRecord | null> {
  const db = await openDb();
  if (!db) return null;
  return runTx<DraftRecord>(db, STORE_DRAFTS, 'readonly', (s) => s.get('activeDraft'));
}

export async function clearDraft(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await runTx(db, STORE_DRAFTS, 'readwrite', (s) => s.delete('activeDraft'));
}
