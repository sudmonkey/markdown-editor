import type { FsFileHandle } from './types';

export function subscribeLaunchQueue(onOpenFileHandle: (handle: FsFileHandle) => void): void {
  if (typeof window === 'undefined' || !window.launchQueue) {
    return;
  }

  window.launchQueue.setConsumer((launchParams) => {
    const first = launchParams.files?.[0];
    if (first && first.kind === 'file') {
      onOpenFileHandle(first as FsFileHandle);
    }
  });
}
