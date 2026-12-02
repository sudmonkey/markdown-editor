import type {
  FileTreeEntry,
  FsDirectoryHandle,
  FsFileHandle,
  FsHandleWithPermission,
  FsPermissionMode,
  FsPermissionRequestResult,
  FsPermissionState,
} from './types';

const MARKDOWN_PICKER_TYPES = [
  {
    description: 'Markdown files',
    accept: {
      'text/markdown': ['.md', '.markdown'],
    },
  },
];

const IGNORED_DIRS = new Set(['.git', 'node_modules', '.obsidian', '.vscode', 'dist', '.cache']);

export function supportsFileSystemAccess(): boolean {
  return typeof window !== 'undefined' && typeof window.showOpenFilePicker === 'function';
}

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}

export function isMarkdownFileName(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.endsWith('.md') || lower.endsWith('.markdown');
}

export function ensureMarkdownExtension(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'untitled.md';
  return isMarkdownFileName(trimmed) ? trimmed : `${trimmed}.md`;
}

export async function queryFilePermission(
  handle: FsHandleWithPermission,
  mode: FsPermissionMode = 'readwrite',
): Promise<FsPermissionState> {
  if (!handle.queryPermission) return 'granted';
  try {
    return await handle.queryPermission({ mode });
  } catch {
    return 'prompt';
  }
}

export async function queryReadPermission(
  handle: FsHandleWithPermission,
): Promise<FsPermissionState> {
  return queryFilePermission(handle, 'read');
}

export async function queryReadWritePermission(
  handle: FsHandleWithPermission,
): Promise<FsPermissionState> {
  return queryFilePermission(handle, 'readwrite');
}

export async function requestFilePermission(
  handle: FsHandleWithPermission,
  mode: FsPermissionMode = 'readwrite',
): Promise<FsPermissionRequestResult> {
  if (!handle.requestPermission) return 'granted';
  try {
    return await handle.requestPermission({ mode });
  } catch (err) {
    if ((err as DOMException)?.name === 'SecurityError') {
      return 'requires-gesture';
    }
    return 'denied';
  }
}

export async function requestReadWritePermission(
  handle: FsHandleWithPermission,
): Promise<FsPermissionRequestResult> {
  return requestFilePermission(handle, 'readwrite');
}

export async function readFileHandleText(handle: FsFileHandle): Promise<string> {
  const file = await handle.getFile();
  return file.text();
}

export async function writeFileHandleText(handle: FsFileHandle, content: string): Promise<void> {
  let perm: FsPermissionRequestResult = await queryReadWritePermission(handle);
  if (perm !== 'granted') {
    perm = await requestReadWritePermission(handle);
  }
  if (perm === 'requires-gesture') {
    throw new Error('Click Save again to grant write permission for this file.');
  }
  if (perm !== 'granted') {
    throw new Error('Write permission was denied for this file.');
  }
  const writable = await handle.createWritable();
  await writable.write(content);
  await writable.close();
}

export async function openLocalFile(): Promise<{
  name: string;
  content: string;
  handle: FsFileHandle | null;
} | null> {
  if (supportsFileSystemAccess() && window.showOpenFilePicker) {
    try {
      const [handle] = await window.showOpenFilePicker({
        multiple: false,
        types: MARKDOWN_PICKER_TYPES,
      });
      if (!handle) return null;
      const content = await readFileHandleText(handle);
      return { name: handle.name, content, handle };
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return null;
      throw err;
    }
  }

  // Fallback for browsers without File System Access API
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.md,.markdown,text/markdown,text/plain';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      const content = await file.text();
      resolve({ name: file.name, content, handle: null });
    };
    input.click();
  });
}

export async function saveAsLocalFile(
  suggestedName: string,
  content: string,
): Promise<{ name: string; handle: FsFileHandle | null } | null> {
  const fileName = ensureMarkdownExtension(suggestedName);

  if (typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function') {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: fileName,
        types: MARKDOWN_PICKER_TYPES,
      });
      await writeFileHandleText(handle, content);
      return { name: handle.name, handle };
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return null;
      throw err;
    }
  }

  // Fallback Blob download
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { name: fileName, handle: null };
}

export async function openLocalFolder(): Promise<FsDirectoryHandle | null> {
  if (!window.showDirectoryPicker) {
    throw new Error('Opening local folders requires Chrome / ChromeOS File System Access API.');
  }
  try {
    return await window.showDirectoryPicker({
      id: 'markdown-editor-folder',
      mode: 'readwrite',
    });
  } catch (err) {
    if ((err as DOMException)?.name === 'AbortError') return null;
    throw err;
  }
}

export async function scanMarkdownFolder(
  dirHandle: FsDirectoryHandle,
  basePath = '',
  depth = 0,
): Promise<FileTreeEntry[]> {
  if (depth > 8) return [];
  const entries: FileTreeEntry[] = [];

  for await (const [name, handle] of dirHandle.entries()) {
    if (name.startsWith('.') && name !== '.github') continue;

    const entryPath = basePath ? `${basePath}/${name}` : name;

    if (handle.kind === 'directory') {
      if (IGNORED_DIRS.has(name)) continue;
      const children = await scanMarkdownFolder(handle, entryPath, depth + 1);
      entries.push({
        name,
        path: entryPath,
        kind: 'directory',
        handle,
        parentHandle: dirHandle,
        children,
      });
    } else if (isMarkdownFileName(name)) {
      entries.push({
        name,
        path: entryPath,
        kind: 'file',
        handle,
        parentHandle: dirHandle,
      });
    }
  }

  entries.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'directory' ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
  });

  return entries;
}

export async function createMarkdownFile(
  dirHandle: FsDirectoryHandle,
  rawName: string,
): Promise<{ name: string; handle: FsFileHandle }> {
  const name = ensureMarkdownExtension(rawName);
  let exists = false;
  try {
    await dirHandle.getFileHandle(name, { create: false });
    exists = true;
  } catch {
    exists = false;
  }
  if (exists) {
    throw new Error(`A file named "${name}" already exists in this folder.`);
  }
  const handle = await dirHandle.getFileHandle(name, { create: true });
  await writeFileHandleText(handle, '');
  return { name, handle };
}

export async function renameMarkdownFile(
  parentDirHandle: FsDirectoryHandle,
  fileHandle: FsFileHandle,
  oldName: string,
  rawNewName: string,
): Promise<{ name: string; handle: FsFileHandle }> {
  const newName = ensureMarkdownExtension(rawNewName);
  if (newName === oldName) {
    return { name: oldName, handle: fileHandle };
  }

  // Prevent overwriting an existing file
  let targetExists = false;
  try {
    await parentDirHandle.getFileHandle(newName, { create: false });
    targetExists = true;
  } catch {
    targetExists = false;
  }
  if (targetExists) {
    throw new Error(`Cannot rename: "${newName}" already exists.`);
  }

  if (typeof fileHandle.move === 'function') {
    await fileHandle.move(newName);
    const movedHandle = await parentDirHandle.getFileHandle(newName);
    return { name: newName, handle: movedHandle };
  }

  // Fallback copy + delete
  const content = await readFileHandleText(fileHandle);
  const newHandle = await parentDirHandle.getFileHandle(newName, { create: true });
  await writeFileHandleText(newHandle, content);
  await parentDirHandle.removeEntry(oldName);
  return { name: newName, handle: newHandle };
}
