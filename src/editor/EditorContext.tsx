import { createContext, useContext } from 'react';
import type { FsDirectoryHandle } from '../fs/types';

export interface EditorContextValue {
  resolvedTheme: 'light' | 'dark';
  folderHandle: FsDirectoryHandle | null;
  activeFilePath: string | null;
  reportUnresolvedLocalImage: (src: string) => void;
  openTablePicker: () => void;
}

export const EditorContext = createContext<EditorContextValue>({
  resolvedTheme: 'light',
  folderHandle: null,
  activeFilePath: null,
  reportUnresolvedLocalImage: () => {},
  openTablePicker: () => {},
});

export function useEditorContext(): EditorContextValue {
  return useContext(EditorContext);
}
