import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { requestFilePermission, writeFileHandleText } from '../fileSystem';
import type { FsFileHandle, FsPermissionMode, FsPermissionState } from '../types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function createMockFileHandle(options: {
  name: string;
  content: string;
  readPermission: FsPermissionState;
  readWritePermission: FsPermissionState;
  onRequestPermission?: (mode: FsPermissionMode) => Promise<FsPermissionState>;
}) {
  let readPerm = options.readPermission;
  let rwPerm = options.readWritePermission;
  let writtenContent: string | null = null;

  const queryPermission = vi.fn(async (descriptor?: { mode?: FsPermissionMode }) => {
    const mode = descriptor?.mode ?? 'read';
    return mode === 'readwrite' ? rwPerm : readPerm;
  });

  const requestPermission = vi.fn(async (descriptor?: { mode?: FsPermissionMode }) => {
    const mode = descriptor?.mode ?? 'read';
    if (options.onRequestPermission) {
      const result = await options.onRequestPermission(mode);
      if (result === 'granted') {
        if (mode === 'readwrite') {
          rwPerm = 'granted';
          readPerm = 'granted';
        } else {
          readPerm = 'granted';
        }
      } else {
        if (mode === 'readwrite') rwPerm = result;
        else readPerm = result;
      }
      return result;
    }
    return mode === 'readwrite' ? rwPerm : readPerm;
  });

  const handle: FsFileHandle = {
    kind: 'file',
    name: options.name,
    isSameEntry: vi.fn(async () => false),
    queryPermission,
    requestPermission,
    getFile: vi.fn(async () => {
      if (readPerm !== 'granted' && rwPerm !== 'granted') {
        throw new DOMException('Not allowed', 'NotAllowedError');
      }
      return {
        name: options.name,
        text: async () => options.content,
      } as unknown as File;
    }),
    createWritable: vi.fn(async () => ({
      write: async (data: string | Blob | ArrayBuffer | ArrayBufferView) => {
        writtenContent = typeof data === 'string' ? data : '';
      },
      close: async () => {},
    })),
  };

  return {
    handle,
    queryPermission,
    requestPermission,
    getWrittenContent: () => writtenContent,
  };
}

describe('launchQueue and file permission handling', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot> | null = null;
  let launchConsumer: ((params: { files?: FsFileHandle[] }) => void) | null = null;

  beforeEach(() => {
    launchConsumer = null;

    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    Object.defineProperty(window, 'launchQueue', {
      writable: true,
      configurable: true,
      value: {
        setConsumer: (consumer: (params: { files?: FsFileHandle[] }) => void) => {
          launchConsumer = consumer;
        },
      },
    });

    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(async () => {
    if (root) {
      await act(async () => {
        root?.unmount();
      });
      root = null;
    }
    container.remove();
    delete window.launchQueue;
  });

  it('distinguishes SecurityError as requires-gesture in requestFilePermission', async () => {
    const { handle } = createMockFileHandle({
      name: 'note.md',
      content: '# Hi',
      readPermission: 'prompt',
      readWritePermission: 'prompt',
      onRequestPermission: async () => {
        throw new DOMException('User activation is required', 'SecurityError');
      },
    });

    const result = await requestFilePermission(handle, 'readwrite');
    expect(result).toBe('requires-gesture');

    await expect(writeFileHandleText(handle, '# Updated')).rejects.toThrow(
      'Click Save again to grant write permission for this file.',
    );
  });

  it('opens a launchQueue file immediately when read is granted and readwrite is prompt, then requests write permission on Save', async () => {
    const mock = createMockFileHandle({
      name: 'first-time.md',
      content: '# Welcome from Files App\n\nOpened without error.',
      readPermission: 'granted',
      readWritePermission: 'prompt',
      onRequestPermission: async () => 'granted',
    });

    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });

    expect(launchConsumer).not.toBeNull();
    await act(async () => {
      launchConsumer?.({ files: [mock.handle] });
    });

    // Must not call requestPermission without user activation on launch
    expect(mock.requestPermission).not.toHaveBeenCalled();
    // File should be loaded immediately with no permission error toast or dialog
    expect(container.querySelector('.topbar-filename')?.textContent).toBe('first-time.md');
    expect(container.querySelector('.ProseMirror h1')?.textContent).toBe('Welcome from Files App');
    expect(container.querySelector('.toast')).toBeNull();
    expect(container.querySelector('[role="dialog"]')).toBeNull();

    // Clicking Save (a user gesture) should request readwrite permission and save
    const saveBtn = container.querySelector('button[aria-label="Save"]') as HTMLButtonElement | null;
    expect(saveBtn).not.toBeNull();
    await act(async () => {
      saveBtn?.click();
    });

    expect(mock.requestPermission).toHaveBeenCalledWith({ mode: 'readwrite' });
    expect(mock.getWrittenContent()).toContain('# Welcome from Files App');
    expect(container.querySelector('.toast')?.textContent).toBe('Saved first-time.md');
  });

  it('prompts the user to grant permission when launchQueue file needs permission, and opens it once granted', async () => {
    const mock = createMockFileHandle({
      name: 'needs-permission.md',
      content: '# Granted Content',
      readPermission: 'prompt',
      readWritePermission: 'prompt',
      onRequestPermission: async () => 'granted',
    });

    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });

    await act(async () => {
      launchConsumer?.({ files: [mock.handle] });
    });

    // Must NOT call requestPermission automatically and must NOT show "Permission denied"
    expect(mock.requestPermission).not.toHaveBeenCalled();
    expect(container.querySelector('.toast')).toBeNull();

    // Should show the permission dialog asking the user to grant permission
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain('needs-permission.md');

    const grantBtn = Array.from(dialog?.querySelectorAll('button') ?? []).find((btn) =>
      btn.textContent?.includes('Grant Permission'),
    );
    expect(grantBtn).toBeDefined();

    await act(async () => {
      grantBtn?.click();
    });

    expect(mock.requestPermission).toHaveBeenCalledWith({ mode: 'readwrite' });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelector('.topbar-filename')?.textContent).toBe('needs-permission.md');
    expect(container.querySelector('.ProseMirror h1')?.textContent).toBe('Granted Content');
    expect(container.querySelector('.toast')).toBeNull();
  });

  it('shows Permission denied only after the user declines the permission request', async () => {
    const mock = createMockFileHandle({
      name: 'declined.md',
      content: '# Secret',
      readPermission: 'prompt',
      readWritePermission: 'prompt',
      onRequestPermission: async () => 'denied',
    });

    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });

    await act(async () => {
      launchConsumer?.({ files: [mock.handle] });
    });

    // Initially no error toast; permission dialog is shown
    expect(container.querySelector('.toast')).toBeNull();
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();

    const grantBtn = Array.from(dialog?.querySelectorAll('button') ?? []).find((btn) =>
      btn.textContent?.includes('Grant Permission'),
    );

    await act(async () => {
      grantBtn?.click();
    });

    expect(mock.requestPermission).toHaveBeenCalledWith({ mode: 'readwrite' });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelector('.toast')?.textContent).toBe('Permission denied for declined.md');
    expect(container.querySelector('.topbar-filename')?.textContent).toBe('Untitled.md');
  });

  it('dismisses the permission dialog cleanly when the user clicks Cancel', async () => {
    const mock = createMockFileHandle({
      name: 'cancelled.md',
      content: '# Cancelled',
      readPermission: 'prompt',
      readWritePermission: 'prompt',
    });

    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });

    await act(async () => {
      launchConsumer?.({ files: [mock.handle] });
    });

    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();

    const cancelBtn = Array.from(dialog?.querySelectorAll('button') ?? []).find((btn) =>
      btn.textContent?.includes('Cancel'),
    );

    await act(async () => {
      cancelBtn?.click();
    });

    expect(mock.requestPermission).not.toHaveBeenCalled();
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelector('.toast')).toBeNull();
  });
});
