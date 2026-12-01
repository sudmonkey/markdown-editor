import type { FsDirectoryHandle } from './types';

export function isRelativeImagePath(src: string): boolean {
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (/^(https?:|data:|blob:|mailto:|#|\/\/)/i.test(trimmed)) {
    return false;
  }
  return true;
}

export function resolveRelativePath(activeFilePath: string | null, imageSrc: string): string | null {
  const cleaned = imageSrc.trim().split('#')[0].split('?')[0];
  if (!cleaned || !isRelativeImagePath(cleaned)) return null;

  let decoded = cleaned;
  try {
    decoded = decodeURIComponent(cleaned);
  } catch {
    decoded = cleaned;
  }

  const baseSegments = activeFilePath ? activeFilePath.split('/').slice(0, -1).filter(Boolean) : [];
  const srcSegments = decoded.replace(/\\/g, '/').split('/');

  const stack = decoded.startsWith('/') ? [] : [...baseSegments];

  for (const seg of srcSegments) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (stack.length === 0) {
        return null; // Cannot traverse above opened folder root
      }
      stack.pop();
    } else {
      stack.push(seg);
    }
  }

  return stack.length > 0 ? stack.join('/') : null;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/avif': 'avif',
};

export function buildAssetFileName(
  originalName: string | undefined,
  mimeType: string,
  existingNames: Set<string>,
  now = new Date(),
): string {
  const fallbackExt = MIME_TO_EXT[mimeType.toLowerCase()] || 'png';
  let stem = '';
  let ext = fallbackExt;

  if (originalName && originalName.trim().length > 0) {
    const clean = originalName.trim().replace(/^.*[\\/]/, '');
    const dotIdx = clean.lastIndexOf('.');
    if (dotIdx > 0) {
      stem = clean.slice(0, dotIdx);
      const rawExt = clean.slice(dotIdx + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
      if (rawExt) ext = rawExt;
    } else {
      stem = clean;
    }
    stem = stem
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  if (!stem || stem === 'image') {
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    stem = `image-${stamp}`;
  }

  let candidate = `${stem}.${ext}`;
  let counter = 2;
  while (existingNames.has(candidate)) {
    candidate = `${stem}-${counter}.${ext}`;
    counter += 1;
  }
  return candidate;
}

export async function resolveImageBlobUrl(
  rootDirHandle: FsDirectoryHandle,
  activeFilePath: string | null,
  imageSrc: string,
): Promise<string | null> {
  const resolved = resolveRelativePath(activeFilePath, imageSrc);
  if (!resolved) return null;

  const segments = resolved.split('/');
  const fileName = segments.pop();
  if (!fileName) return null;

  try {
    let dir = rootDirHandle;
    for (const seg of segments) {
      dir = await dir.getDirectoryHandle(seg, { create: false });
    }
    const fileHandle = await dir.getFileHandle(fileName, { create: false });
    const file = await fileHandle.getFile();
    return URL.createObjectURL(file);
  } catch {
    return null;
  }
}

export async function saveImageToAssetsFolder(
  rootDirHandle: FsDirectoryHandle,
  activeFilePath: string | null,
  imageFile: File,
): Promise<{ relativeSrc: string; fileName: string }> {
  const baseSegments = activeFilePath ? activeFilePath.split('/').slice(0, -1).filter(Boolean) : [];

  let targetDir = rootDirHandle;
  for (const seg of baseSegments) {
    targetDir = await targetDir.getDirectoryHandle(seg, { create: true });
  }

  const assetsDir = await targetDir.getDirectoryHandle('assets', { create: true });
  const existingNames = new Set<string>();
  for await (const [name] of assetsDir.entries()) {
    existingNames.add(name);
  }

  const fileName = buildAssetFileName(imageFile.name, imageFile.type, existingNames);
  const fileHandle = await assetsDir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(imageFile);
  await writable.close();

  return {
    relativeSrc: `./assets/${fileName}`,
    fileName,
  };
}
