export type FsPermissionMode = 'read' | 'readwrite';
export type FsPermissionState = 'granted' | 'prompt' | 'denied';
export type FsPermissionRequestResult = FsPermissionState | 'requires-gesture';

export interface FsHandleWithPermission {
  kind: 'file' | 'directory';
  name: string;
  isSameEntry(other: FsHandleWithPermission): Promise<boolean>;
  queryPermission?(descriptor?: { mode?: FsPermissionMode }): Promise<FsPermissionState>;
  requestPermission?(descriptor?: { mode?: FsPermissionMode }): Promise<FsPermissionState>;
}

export interface FsWritableFileStream {
  write(data: string | Blob | ArrayBuffer | ArrayBufferView): Promise<void>;
  close(): Promise<void>;
}

export interface FsFileHandle extends FsHandleWithPermission {
  kind: 'file';
  getFile(): Promise<File>;
  createWritable(): Promise<FsWritableFileStream>;
  move?(newName: string): Promise<void>;
}

export interface FsDirectoryHandle extends FsHandleWithPermission {
  kind: 'directory';
  entries(): AsyncIterableIterator<[string, FsFileHandle | FsDirectoryHandle]>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FsFileHandle>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<FsDirectoryHandle>;
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>;
}

export interface FileTreeEntry {
  name: string;
  path: string;
  kind: 'file' | 'directory';
  handle: FsFileHandle | FsDirectoryHandle;
  parentHandle: FsDirectoryHandle;
  children?: FileTreeEntry[];
}

export interface RecentFileRecord {
  id: string;
  name: string;
  handle: FsFileHandle;
  lastOpened: number;
}

export interface WorkspaceFolderRecord {
  key: 'lastFolder';
  name: string;
  handle: FsDirectoryHandle;
  savedAt: number;
}

export interface DraftRecord {
  key: 'activeDraft';
  fileName: string;
  filePath: string | null;
  content: string;
  isDirty: boolean;
  savedAt: number;
}

declare global {
  interface Window {
    showOpenFilePicker?: (options?: {
      multiple?: boolean;
      excludeAcceptAllOption?: boolean;
      types?: Array<{ description?: string; accept: Record<string, string[]> }>;
    }) => Promise<FsFileHandle[]>;
    showSaveFilePicker?: (options?: {
      suggestedName?: string;
      excludeAcceptAllOption?: boolean;
      types?: Array<{ description?: string; accept: Record<string, string[]> }>;
    }) => Promise<FsFileHandle>;
    showDirectoryPicker?: (options?: {
      id?: string;
      mode?: 'read' | 'readwrite';
    }) => Promise<FsDirectoryHandle>;
    launchQueue?: {
      setConsumer: (consumer: (launchParams: { files?: FsHandleWithPermission[] }) => void) => void;
    };
  }
}
