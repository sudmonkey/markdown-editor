import { describe, expect, it } from 'vitest';
import { buildAssetFileName, isRelativeImagePath, resolveRelativePath } from '../imageAssets';

describe('imageAssets helpers', () => {
  it('classifies relative vs non-relative image paths', () => {
    expect(isRelativeImagePath('./assets/pic.png')).toBe(true);
    expect(isRelativeImagePath('images/photo.jpg')).toBe(true);
    expect(isRelativeImagePath('../shared/logo.svg')).toBe(true);
    expect(isRelativeImagePath('https://example.com/a.png')).toBe(false);
    expect(isRelativeImagePath('http://example.com/a.png')).toBe(false);
    expect(isRelativeImagePath('data:image/png;base64,abc')).toBe(false);
    expect(isRelativeImagePath('blob:http://localhost/123')).toBe(false);
  });

  it('resolves relative paths from nested active files', () => {
    expect(resolveRelativePath('docs/guide/intro.md', './assets/chart.png')).toBe(
      'docs/guide/assets/chart.png',
    );
    expect(resolveRelativePath('docs/guide/intro.md', '../shared/logo.png')).toBe(
      'docs/shared/logo.png',
    );
    expect(resolveRelativePath('README.md', 'assets/my%20diagram.png')).toBe(
      'assets/my diagram.png',
    );
    expect(resolveRelativePath('README.md', '../../outside.png')).toBeNull();
  });

  it('generates sanitized collision-free asset filenames', () => {
    const fixedDate = new Date(2026, 11, 1, 14, 30, 5);
    const existing = new Set<string>(['screenshot.png', 'image-20261201-143005.png']);

    expect(buildAssetFileName('Screenshot.png', 'image/png', existing, fixedDate)).toBe(
      'screenshot-2.png',
    );
    expect(buildAssetFileName('image.png', 'image/png', existing, fixedDate)).toBe(
      'image-20261201-143005-2.png',
    );
    expect(buildAssetFileName('My Architecture Diagram!.JPG', 'image/jpeg', new Set(), fixedDate)).toBe(
      'my-architecture-diagram.jpg',
    );
  });
});
